"""Dynamic scenario detection & proactive assistant engine.

Inspects real Google Calendar events (or labeled sample), location, Open-Meteo weather,
OSRM routes, and authorized Gmail messages to dynamically detect disruptions and
generate email & WhatsApp draft previews without auto-sending.
"""

from __future__ import annotations

import urllib.parse
from datetime import datetime
from typing import Any

from app.integrations.gmail_client import GmailDraftClient
from app.integrations.google_calendar import GoogleCalendarClient
from app.integrations.osrm_client import OSRMClient
from app.integrations.weather_client import WeatherClient
from app.services.preferences_service import get_preferences


def _parse_dt(raw: str) -> datetime | None:
    if not raw:
        return None
    try:
        return datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except ValueError:
        return None


async def detect_dynamic_scenarios(
    *,
    target_date: str | None = None,
    origin_lat: float | None = None,
    origin_lon: float | None = None,
    weather_override: str | None = None,
) -> dict[str, Any]:
    """Dynamically detect disruptions from Calendar, Weather, OSRM, and Gmail."""
    prefs = get_preferences()
    lat = origin_lat if origin_lat is not None else prefs.home_latitude
    lon = origin_lon if origin_lon is not None else prefs.home_longitude

    cal_res = GoogleCalendarClient().get_today_events(target_date=target_date)
    events = cal_res.get("events", [])
    cal_source = cal_res.get("data_source", "sample")

    if weather_override:
        weather_res = {
            "ok": True,
            "data_source": "manual",
            "condition": weather_override,
            "summary": f"{weather_override} (manual override)",
        }
    else:
        weather_res = await WeatherClient().get_current_weather(lat, lon)

    osrm_res = await OSRMClient().get_routes(
        lat,
        lon,
        prefs.frequent_destination_latitude,
        prefs.frequent_destination_longitude,
        alternatives=True,
    )
    gmail_res = GmailDraftClient().fetch_schedule_relevant_emails()

    detected: list[dict[str, Any]] = []

    # 1. Detect overlapping events & tight travel buffers
    parsed_events = []
    for ev in events:
        st = _parse_dt(ev.get("start_time", ""))
        et = _parse_dt(ev.get("end_time", ""))
        parsed_events.append((ev, st, et))

    for i in range(1, len(parsed_events)):
        prev_ev, _, prev_end = parsed_events[i - 1]
        cur_ev, cur_start, _ = parsed_events[i]
        if prev_end and cur_start:
            gap_mins = int((cur_start - prev_end).total_seconds() // 60)
            if gap_mins < 0:
                detected.append(
                    {
                        "scenario_type": "overlapping_events",
                        "title": "Overlapping Calendar Commitments",
                        "trigger": f"'{prev_ev['title']}' overlaps '{cur_ev['title']}' by {abs(gap_mins)} min.",
                        "affected_event_ids": [prev_ev["event_id"], cur_ev["event_id"]],
                        "urgency": "high",
                        "confidence": 0.98,
                        "data_source": cal_source,
                        "recommended_next_step": "Protect the higher-priority commitment and reschedule the flexible event.",
                    }
                )
            elif (
                gap_mins < prefs.normal_travel_buffer_minutes
                and not prev_ev.get("is_online")
                and not cur_ev.get("is_online")
                and (prev_ev.get("location") or "") != (cur_ev.get("location") or "")
            ):
                detected.append(
                    {
                        "scenario_type": "insufficient_travel_buffer",
                        "title": "Insufficient Travel Time Between Events",
                        "trigger": f"Only {gap_mins} min between '{prev_ev['title']}' and '{cur_ev['title']}' (buffer={prefs.normal_travel_buffer_minutes}m).",
                        "affected_event_ids": [prev_ev["event_id"], cur_ev["event_id"]],
                        "urgency": "medium",
                        "confidence": 0.9,
                        "data_source": cal_source,
                        "recommended_next_step": "Leave earlier, join online if eligible, or adjust flexible event.",
                    }
                )

    # 2. Weather threat detection (never claims rain proves traffic)
    cond_low = str(weather_res.get("condition", "")).lower()
    if any(w in cond_low for w in ("rain", "thunderstorm", "fog", "drizzle")):
        first_in_person = next((ev for ev in events if not ev.get("is_online")), None)
        detected.append(
            {
                "scenario_type": "weather_risk",
                "title": f"Weather Precaution ({weather_res.get('condition')})",
                "trigger": f"Forecast/current weather indicates {weather_res.get('condition')}.",
                "affected_event_ids": [first_in_person["event_id"]] if first_in_person else [],
                "urgency": "medium",
                "confidence": 0.85,
                "data_source": weather_res.get("data_source", "live"),
                "recommended_next_step": "Carry rain protection and add a travel buffer (note: weather alone does not prove traffic).",
            }
        )

    # 3. Route duration / late arrival check
    primary_route = osrm_res.get("primary_route") if osrm_res.get("ok") else None
    if primary_route and primary_route.get("duration_minutes", 0) > prefs.normal_travel_buffer_minutes + 15:
        first_ev = events[0] if events else None
        detected.append(
            {
                "scenario_type": "commute_duration_risk",
                "title": "Elevated Baseline Route Duration",
                "trigger": f"OSRM baseline route estimate is {primary_route['duration_minutes']} min ({primary_route['distance_km']} km).",
                "affected_event_ids": [first_ev["event_id"]] if first_ev else [],
                "urgency": "medium",
                "confidence": 0.85,
                "data_source": "estimated",
                "recommended_next_step": "Depart earlier or review alternative routes.",
            }
        )

    # 4. Gmail schedule updates
    for msg in gmail_res.get("messages", []):
        if msg.get("actionable"):
            detected.append(
                {
                    "scenario_type": "gmail_schedule_update",
                    "title": f"Email Signal: {msg.get('subject', 'Schedule Update')}",
                    "trigger": msg.get("snippet", ""),
                    "affected_event_ids": [],
                    "urgency": "high" if msg.get("detected_signal") == "deadline" else "medium",
                    "confidence": 0.8,
                    "data_source": gmail_res.get("data_source", "unavailable"),
                    "recommended_next_step": "Review email update against Calendar and draft response if needed.",
                }
            )

    # Prepare editable Email & WhatsApp draft previews (never auto-sent)
    first_contact = prefs.important_contacts[0] if prefs.important_contacts else None
    target_ev = events[0] if events else {"title": "Today's Commitment", "event_id": "none"}
    recipient_email = (
        (target_ev.get("attendees") or [None])[0]
        or (first_contact.email if first_contact else "")
    )
    recipient_phone = first_contact.phone if first_contact else ""

    email_draft = {
        "recipient": recipient_email,
        "subject": f"Possible Delay: {target_ev.get('title', 'Commitment')}",
        "body": (
            f"Hello,\n\n"
            f"I may arrive late for {target_ev.get('title', 'today’s commitment')} due to a travel disruption "
            f"({weather_res.get('condition', 'current conditions')}). I am checking alternative options and will keep you informed.\n\n"
            f"Regards,\n{prefs.user_name}"
        ),
    }
    wa_text = (
        f"Hi, I may be delayed for {target_ev.get('title', 'today’s commitment')} "
        f"because of a travel disruption. I am checking alternative routes and will update you shortly."
    )
    wa_link = (
        f"https://wa.me/{recipient_phone.lstrip('+')}?text={urllib.parse.quote(wa_text)}"
        if recipient_phone
        else f"https://wa.me/?text={urllib.parse.quote(wa_text)}"
    )

    return {
        "date": cal_res.get("date"),
        "calendar_source": cal_source,
        "events_count": len(events),
        "events": events,
        "weather": weather_res,
        "routing": osrm_res,
        "gmail": gmail_res,
        "detected_scenarios": detected,
        "draft_previews": {
            "email": email_draft,
            "whatsapp": {
                "recipient": recipient_phone,
                "message": wa_text,
                "fallback_wa_link": wa_link,
                "sent": False,
            },
        },
    }
