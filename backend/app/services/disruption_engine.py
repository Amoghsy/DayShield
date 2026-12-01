"""Real-time context and disruption detection engine (Live Mode + Controlled Simulation Mode)."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any, Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel, Field

from app.config import get_settings
from app.integrations.gmail_client import GmailDraftClient
from app.integrations.google_calendar import GoogleCalendarClient
from app.integrations.routes_client import RoutesClient
from app.integrations.weather_client import WeatherClient, assess_weather_risk
from app.services.preferences_service import get_preferences


class SimulationInjection(BaseModel):
    """Controlled simulation parameters layered on top of real time, origin, and destination."""

    enabled: bool = False
    traffic_delay_minutes: int = Field(default=0, ge=0, le=240)
    weather_condition: str | None = None
    weather_penalty_minutes: int = Field(default=0, ge=0, le=180)
    make_unreachable: bool = False


class RealtimeContextRequest(BaseModel):
    """Input payload for live or controlled-simulation disruption evaluation."""

    date: str | None = None
    origin_latitude: float | None = Field(default=None, ge=-90, le=90)
    origin_longitude: float | None = Field(default=None, ge=-180, le=180)
    origin_label: str = ""
    location_permission_status: Literal["granted", "denied", "manual", "unset"] = "unset"
    location_source: Literal["device_gps", "manual", "unset"] = "unset"
    location_timestamp: str | None = None
    destination_latitude: float | None = Field(default=None, ge=-90, le=90)
    destination_longitude: float | None = Field(default=None, ge=-180, le=180)
    destination_label: str = ""
    required_buffer_minutes: int | None = Field(default=None, ge=0, le=120)
    simulation: SimulationInjection = Field(default_factory=SimulationInjection)


def _parse_event_dt(raw: str, target_date: str, tz: ZoneInfo) -> datetime | None:
    if not raw:
        return None
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            return dt.replace(tzinfo=tz)
        return dt.astimezone(tz)
    except ValueError:
        pass
    # Handle HH:MM sample format
    if len(raw) == 5 and ":" in raw:
        try:
            hh, mm = map(int, raw.split(":"))
            d = datetime.fromisoformat(target_date).date()
            return datetime(d.year, d.month, d.day, hh, mm, tzinfo=tz)
        except ValueError:
            return None
    return None


async def evaluate_realtime_context(req: RealtimeContextRequest) -> dict[str, Any]:
    """Evaluate real-time location, calendar, weather, and routing/traffic evidence."""
    settings = get_settings()
    tz = ZoneInfo(settings.user_timezone)
    now_ist = datetime.now(tz)
    target_date = req.date or now_ist.date().isoformat()
    prefs = get_preferences()
    buffer_mins = (
        req.required_buffer_minutes
        if req.required_buffer_minutes is not None
        else prefs.normal_travel_buffer_minutes
    )

    evidence_sources: list[dict[str, Any]] = []
    limitation_notes: list[str] = []

    # 1. Location check (never silently substitute hardcoded location if denied & no manual coords)
    if req.origin_latitude is None or req.origin_longitude is None:
        if req.location_permission_status == "denied":
            limitation_notes.append(
                "Browser location permission was denied and no manual starting location was entered."
            )
        else:
            limitation_notes.append(
                "Current origin location is not set yet. Grant browser geolocation or enter a manual starting location."
            )

    has_origin = req.origin_latitude is not None and req.origin_longitude is not None
    evidence_sources.append(
        {
            "source": "location",
            "mode": req.location_source if has_origin else "unavailable",
            "permission": req.location_permission_status,
            "timestamp": req.location_timestamp or now_ist.isoformat(),
            "detail": (
                f"{req.origin_label or 'Origin'} ({req.origin_latitude:.4f}, {req.origin_longitude:.4f})"
                if has_origin
                else "Origin location not provided"
            ),
        }
    )

    # 2. Calendar context (today + next day so late-night runs see tomorrow's morning events)
    cal_res = GoogleCalendarClient().get_today_events(target_date=target_date, days=2)
    events = cal_res.get("events", [])
    cal_source = cal_res.get("data_source", "sample")
    evidence_sources.append(
        {
            "source": "google_calendar",
            "mode": cal_source,
            "timestamp": now_ist.isoformat(),
            "detail": f"{len(events)} event(s) for {target_date} ({'Google Calendar API' if cal_source == 'live' else 'Demo Calendar Fallback'})",
        }
    )
    if cal_source != "live":
        limitation_notes.append("Google Calendar OAuth not connected; using clearly labeled demo fallback events.")

    # Identify overlapping events and next actionable future event
    parsed_events: list[tuple[dict[str, Any], datetime | None, datetime | None]] = []
    for ev in events:
        st = _parse_event_dt(ev.get("start_time", ""), target_date, tz)
        et = _parse_event_dt(ev.get("end_time", ""), target_date, tz)
        parsed_events.append((ev, st, et))

    overlapping_events: list[dict[str, Any]] = []
    for i in range(1, len(parsed_events)):
        prev_ev, _, prev_end = parsed_events[i - 1]
        cur_ev, cur_start, _ = parsed_events[i]
        if prev_end and cur_start:
            gap = int((cur_start - prev_end).total_seconds() // 60)
            if gap < 0:
                overlapping_events.append(
                    {
                        "event_a": prev_ev.get("title"),
                        "event_b": cur_ev.get("title"),
                        "overlap_minutes": abs(gap),
                    }
                )

    future_events = [
        (ev, st, et)
        for ev, st, et in parsed_events
        if st is not None and st > now_ist
    ]
    future_events.sort(key=lambda item: item[1])  # earliest upcoming first

    next_event_info: dict[str, Any] | None = None
    if future_events:
        ev, st, et = future_events[0]
        assert st is not None
        mins_until = max(0, int((st - now_ist).total_seconds() // 60))
        next_event_info = {
            "event_id": ev.get("event_id"),
            "title": ev.get("title"),
            "start_time": st.isoformat(),
            "start_hhmm": st.strftime("%H:%M"),
            "end_time": et.isoformat() if et else "",
            "location": ev.get("location") or "",
            "is_online": bool(ev.get("is_online")),
            "can_join_online": bool(ev.get("can_join_online")),
            "event_category": ev.get("event_category", "other"),
            "attendees": ev.get("attendees", []),
            "minutes_until_event": mins_until,
            "is_future": True,
            "actionable": True,
        }
    elif events:
        limitation_notes.append(
            f"All {len(events)} event(s) on {target_date} are in the past relative to {now_ist.strftime('%H:%M')} IST."
        )

    # Destination resolution: explicit user destination > physical event location (if coords) > none
    has_dest = req.destination_latitude is not None and req.destination_longitude is not None
    dest_label = req.destination_label or (next_event_info["location"] if next_event_info else "")
    if next_event_info and not next_event_info["location"] and not has_dest:
        limitation_notes.append("Next event has no physical location; schedule-only checks apply unless a destination is set.")

    # 3. Weather retrieval (live or controlled simulation)
    weather_res: dict[str, Any]
    if req.simulation.enabled and req.simulation.weather_condition:
        risk, w_ev = assess_weather_risk(req.simulation.weather_condition, precipitation_mm=8.0)
        weather_res = {
            "ok": True,
            "provider": "controlled_simulation",
            "data_source": "simulated",
            "fetched_at": now_ist.isoformat(),
            "condition": req.simulation.weather_condition,
            "weather_risk": risk,
            "weather_evidence": f"[SIMULATED] {w_ev}",
            "summary": f"{req.simulation.weather_condition} (SIMULATED)",
        }
    elif has_origin:
        weather_res = await WeatherClient().get_current_weather(
            req.origin_latitude, req.origin_longitude  # type: ignore[arg-type]
        )
    else:
        weather_res = {
            "ok": False,
            "provider": "unavailable",
            "data_source": "unavailable",
            "fetched_at": now_ist.isoformat(),
            "condition": "Unknown",
            "weather_risk": "unknown",
            "weather_evidence": "Weather not fetched because origin location is unavailable.",
            "summary": "Origin location required for live weather",
        }

    evidence_sources.append(
        {
            "source": "weather",
            "mode": weather_res.get("data_source", "unavailable"),
            "provider": weather_res.get("provider"),
            "timestamp": weather_res.get("fetched_at", now_ist.isoformat()),
            "detail": weather_res.get("weather_evidence") or weather_res.get("summary"),
        }
    )

    # 4. Routing & Traffic retrieval (live or controlled simulation)
    baseline_travel_minutes: int | None = None
    current_estimated_travel_minutes: int | None = None
    traffic_delay_minutes: int | None = None
    alternative_routes: list[dict[str, Any]] = []
    routing_provider = "unavailable"
    routing_mode = "unavailable"

    if has_origin and has_dest:
        route_res = await RoutesClient().get_routes(
            req.origin_latitude,  # type: ignore[arg-type]
            req.origin_longitude,  # type: ignore[arg-type]
            req.destination_latitude,  # type: ignore[arg-type]
            req.destination_longitude,  # type: ignore[arg-type]
            alternatives=True,
        )
        routing_provider = route_res.get("provider", "osrm")
        routing_mode = route_res.get("data_source", "estimated")
        if route_res.get("ok"):
            baseline_travel_minutes = route_res.get("baseline_travel_minutes")
            current_estimated_travel_minutes = route_res.get("current_estimated_travel_minutes")
            traffic_delay_minutes = route_res.get("traffic_delay_minutes")
            alternative_routes = route_res.get("routes", [])
            if route_res.get("limitation"):
                limitation_notes.append(str(route_res["limitation"]))
        else:
            limitation_notes.append(str(route_res.get("error") or "Routing unavailable."))

        evidence_sources.append(
            {
                "source": "routing",
                "mode": routing_mode,
                "provider": routing_provider,
                "timestamp": route_res.get("fetched_at", now_ist.isoformat()),
                "detail": route_res.get("disclaimer") or route_res.get("limitation") or "Route unavailable",
            }
        )
    else:
        limitation_notes.append("Origin and destination coordinates are required to compute travel route estimates.")

    # Apply controlled simulation incident injections if enabled
    if req.simulation.enabled:
        base_for_sim = baseline_travel_minutes if baseline_travel_minutes is not None else 25
        if baseline_travel_minutes is None:
            baseline_travel_minutes = base_for_sim
        injected_traffic = req.simulation.traffic_delay_minutes
        injected_weather = req.simulation.weather_penalty_minutes
        if req.simulation.make_unreachable and next_event_info:
            injected_traffic = max(injected_traffic, next_event_info["minutes_until_event"] + 25)
        traffic_delay_minutes = injected_traffic
        current_estimated_travel_minutes = base_for_sim + injected_traffic + injected_weather
        routing_mode = "simulated"
        evidence_sources.append(
            {
                "source": "controlled_simulation",
                "mode": "simulated",
                "timestamp": now_ist.isoformat(),
                "detail": (
                    f"[SIMULATED] Injected traffic_delay={injected_traffic}m, "
                    f"weather_penalty={injected_weather}m"
                    + (", unreachable=true" if req.simulation.make_unreachable else "")
                ),
            }
        )

    # 5. Disruption calculations
    predicted_arrival_time: str | None = None
    predicted_lateness_minutes = 0
    schedule_slack_minutes: int | None = None

    if current_estimated_travel_minutes is not None:
        arr_dt = now_ist + timedelta(minutes=current_estimated_travel_minutes)
        predicted_arrival_time = arr_dt.isoformat()
        if next_event_info:
            event_start = datetime.fromisoformat(next_event_info["start_time"])
            required_arrival = event_start - timedelta(minutes=buffer_mins)
            slack = int((required_arrival - arr_dt).total_seconds() // 60)
            schedule_slack_minutes = slack
            if slack < 0:
                predicted_lateness_minutes = abs(slack)

    # Severity rules (never invent a disruption when none exists)
    weather_risk = str(weather_res.get("weather_risk", "unknown"))
    if predicted_lateness_minutes >= 20 or (req.simulation.enabled and req.simulation.make_unreachable):
        disruption_severity = "critical"
    elif predicted_lateness_minutes >= 10 or (overlapping_events and predicted_lateness_minutes > 0):
        disruption_severity = "high"
    elif predicted_lateness_minutes > 0 or overlapping_events or weather_risk in ("high", "severe"):
        disruption_severity = "medium"
    elif weather_risk == "moderate":
        disruption_severity = "low"
    else:
        disruption_severity = "none"

    gmail_res = GmailDraftClient().fetch_schedule_relevant_emails()
    evidence_sources.append(
        {
            "source": "gmail",
            "mode": gmail_res.get("data_source", "unavailable"),
            "timestamp": now_ist.isoformat(),
            "detail": f"{len(gmail_res.get('messages', []))} schedule-relevant email(s)",
        }
    )

    return {
        "mode": "controlled_simulation" if req.simulation.enabled else "live",
        "evaluated_at": now_ist.isoformat(),
        "timezone": settings.user_timezone,
        "date": target_date,
        "origin": {
            "available": has_origin,
            "latitude": req.origin_latitude,
            "longitude": req.origin_longitude,
            "label": req.origin_label,
            "permission_status": req.location_permission_status,
            "source": req.location_source,
            "timestamp": req.location_timestamp,
        },
        "destination": {
            "available": has_dest,
            "latitude": req.destination_latitude,
            "longitude": req.destination_longitude,
            "label": dest_label,
        },
        "next_event": next_event_info,
        "overlapping_events": overlapping_events,
        "weather": weather_res,
        "routing": {
            "provider": routing_provider,
            "mode": routing_mode,
            "traffic_data_available": bool(traffic_delay_minutes is not None),
            "alternative_routes": alternative_routes,
        },
        "baseline_travel_minutes": baseline_travel_minutes,
        "current_estimated_travel_minutes": current_estimated_travel_minutes,
        "weather_risk": weather_risk,
        "traffic_delay_minutes": traffic_delay_minutes,
        "schedule_slack_minutes": schedule_slack_minutes,
        "predicted_arrival_time": predicted_arrival_time,
        "predicted_lateness_minutes": predicted_lateness_minutes,
        "disruption_severity": disruption_severity,
        "disruption_detected": disruption_severity in ("medium", "high", "critical"),
        "evidence_sources": evidence_sources,
        "limitation_notes": limitation_notes,
    }
