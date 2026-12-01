"""Deterministic Full-Day Multi-Event Planning & Cascading Recovery Engine."""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone
from typing import Any, Awaitable, Callable
from zoneinfo import ZoneInfo

from app.api.schemas.full_day import (
    DayEvent,
    DisruptionInput,
    JourneySegment,
    LocationPoint,
    MovedEventProposal,
    RecoveryOption,
)


def _parse_iso(dt_str: str, default_tz: str = "Asia/Kolkata") -> datetime:
    """Parse an ISO 8601 datetime string, normalizing to UTC for arithmetic."""
    dt = datetime.fromisoformat(dt_str)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=ZoneInfo(default_tz))
    return dt.astimezone(timezone.utc)


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance in km used only as fallback distance metric."""
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


def unify_and_sort_events(
    events: list[DayEvent],
    default_tz: str = "Asia/Kolkata",
) -> list[DayEvent]:
    """Deduplicate overlapping manual/calendar events and sort chronologically."""
    seen_ids: set[str] = set()
    seen_keys: set[tuple[str, str]] = set()
    unique: list[DayEvent] = []
    for ev in events:
        key = (ev.title.strip().lower(), ev.start_time)
        if ev.event_id in seen_ids or key in seen_keys:
            continue
        seen_ids.add(ev.event_id)
        seen_keys.add(key)
        unique.append(ev.model_copy(deep=True))

    unique.sort(key=lambda e: _parse_iso(e.start_time, e.timezone or default_tz))
    return unique


def apply_disruption_idempotently(
    existing: list[DisruptionInput],
    incoming: DisruptionInput,
) -> list[DisruptionInput]:
    """Insert or update a disruption by disruption_id without creating duplicates."""
    updated = [d.model_copy(deep=True) for d in existing]
    for idx, d in enumerate(updated):
        if d.disruption_id == incoming.disruption_id:
            updated[idx] = incoming.model_copy(deep=True)
            return updated
    updated.append(incoming.model_copy(deep=True))
    return updated


async def compute_journeys(
    events: list[DayEvent],
    current_location: LocationPoint | None,
    disruptions: list[DisruptionInput],
    route_fn: Callable[[LocationPoint, LocationPoint], Awaitable[dict[str, Any]]] | None = None,
    weather_fn: Callable[[LocationPoint], Awaitable[dict[str, Any]]] | None = None,
) -> list[JourneySegment]:
    """Compute consecutive journeys between in-person events (no assumed return home)."""
    in_person = [ev for ev in events if not ev.is_online]
    if not in_person:
        return []

    active_disruptions = [d for d in disruptions if not d.resolved]
    journeys: list[JourneySegment] = []

    for idx, dest_ev in enumerate(in_person):
        prev_ev = in_person[idx - 1] if idx > 0 else None
        origin_pt = prev_ev.location_point if prev_ev else current_location
        origin_label = (
            (prev_ev.location or prev_ev.title)
            if prev_ev
            else (current_location.label if current_location else "Current Location (Unknown)")
        )
        dest_pt = dest_ev.location_point
        dest_label = dest_ev.location or dest_ev.title
        jid = f"journey_{idx + 1}"

        # Check if location coordinates are missing
        if (
            origin_pt is None
            or origin_pt.latitude is None
            or origin_pt.longitude is None
            or dest_pt is None
            or dest_pt.latitude is None
            or dest_pt.longitude is None
        ):
            journeys.append(
                JourneySegment(
                    journey_id=jid,
                    from_event_id=prev_ev.event_id if prev_ev else None,
                    to_event_id=dest_ev.event_id,
                    origin_label=origin_label,
                    destination_label=dest_label,
                    data_source="unavailable",
                    feasible=False,
                    feasibility_reason="Missing origin or destination coordinates; route not invented.",
                )
            )
            continue

        # Route lookup
        if route_fn is not None:
            r_res = await route_fn(origin_pt, dest_pt)
        else:
            dist = _haversine_km(
                origin_pt.latitude, origin_pt.longitude, dest_pt.latitude, dest_pt.longitude
            )
            dur = max(10, round(dist * 2.5))
            r_res = {
                "ok": True,
                "duration_minutes": dur,
                "distance_km": dist,
                "data_source": "estimated",
                "traffic_available": False,
                "traffic_delay_minutes": 0,
            }

        # Weather lookup
        if weather_fn is not None:
            w_res = await weather_fn(dest_pt)
        else:
            w_res = {"ok": True, "condition": "Clear sky", "stale": False}

        # Apply active disruptions targeting this event
        extra_delay = 0
        route_blocked = False
        weather_override: str | None = None
        for d in active_disruptions:
            if d.affected_event_id in (dest_ev.event_id, jid):
                if d.source_type == "route_unavailable":
                    route_blocked = True
                elif d.source_type in {"traffic", "weather", "manual"}:
                    extra_delay += d.delay_minutes
                    if d.weather_condition:
                        weather_override = d.weather_condition

        if route_blocked or not r_res.get("ok", True):
            journeys.append(
                JourneySegment(
                    journey_id=jid,
                    from_event_id=prev_ev.event_id if prev_ev else None,
                    to_event_id=dest_ev.event_id,
                    origin_label=origin_label,
                    destination_label=dest_label,
                    data_source="unavailable",
                    weather_condition=weather_override or w_res.get("condition", "Unknown"),
                    weather_stale=bool(w_res.get("stale", False) or not w_res.get("ok", True)),
                    feasible=False,
                    feasibility_reason="Route unavailable.",
                )
            )
            continue

        base_dur = int(r_res.get("duration_minutes", 20))
        traffic_delay = int(r_res.get("traffic_delay_minutes", 0))
        weather_cond = weather_override or w_res.get("condition", "Clear sky")
        weather_delay = 10 if "heavy rain" in weather_cond.lower() else 0
        total_dur = base_dur + traffic_delay + weather_delay + extra_delay

        dest_start = _parse_iso(dest_ev.start_time, dest_ev.timezone)
        req_dep = dest_start - timedelta(
            minutes=total_dur + dest_ev.travel_buffer_minutes + dest_ev.prep_buffer_minutes
        )

        avail_gap: int | None = None
        feasible = True
        reason = "Journey is feasible."
        if prev_ev is not None:
            prev_end = _parse_iso(prev_ev.end_time, prev_ev.timezone)
            # Include any overrun disruption on prev_ev
            for d in active_disruptions:
                if d.source_type == "overrun" and d.affected_event_id == prev_ev.event_id:
                    prev_end += timedelta(minutes=d.delay_minutes)
            avail_gap = int((dest_start - prev_end).total_seconds() // 60)
            needed = total_dur + dest_ev.travel_buffer_minutes + dest_ev.prep_buffer_minutes
            if avail_gap < needed:
                feasible = False
                reason = f"Insufficient travel time: need {needed}m, only {avail_gap}m available."

        journeys.append(
            JourneySegment(
                journey_id=jid,
                from_event_id=prev_ev.event_id if prev_ev else None,
                to_event_id=dest_ev.event_id,
                origin_label=origin_label,
                destination_label=dest_label,
                distance_km=r_res.get("distance_km"),
                baseline_duration_minutes=base_dur,
                estimated_duration_minutes=total_dur,
                traffic_delay_minutes=traffic_delay + extra_delay,
                weather_condition=weather_cond,
                weather_delay_minutes=weather_delay,
                data_source=r_res.get("data_source", "estimated"),
                weather_stale=bool(w_res.get("stale", False) or not w_res.get("ok", True)),
                traffic_available=bool(r_res.get("traffic_available", False)),
                required_departure_time=req_dep.isoformat(),
                available_gap_minutes=avail_gap,
                feasible=feasible,
                feasibility_reason=reason,
            )
        )

    return journeys


def evaluate_timeline(
    events: list[DayEvent],
    journeys: list[JourneySegment],
    disruptions: list[DisruptionInput],
) -> tuple[list[DayEvent], list[str]]:
    """Evaluate every event's lateness, overlaps, and cascading feasibility."""
    evaluated = [ev.model_copy(deep=True) for ev in events]
    journey_by_dest = {j.to_event_id: j for j in journeys}
    active_disruptions = [d for d in disruptions if not d.resolved]
    conflicts: list[str] = []

    for idx, ev in enumerate(evaluated):
        ev.conflict_with = []
        ev.minutes_late = 0
        ev_start = _parse_iso(ev.start_time, ev.timezone)
        ev_end = _parse_iso(ev.end_time, ev.timezone)

        # Check overlap with previous event
        if idx > 0:
            prev = evaluated[idx - 1]
            prev_end = _parse_iso(prev.end_time, prev.timezone)
            for d in active_disruptions:
                if d.source_type == "overrun" and d.affected_event_id == prev.event_id:
                    prev_end += timedelta(minutes=d.delay_minutes)
            if prev_end > ev_start:
                overlap_mins = int((prev_end - ev_start).total_seconds() // 60)
                ev.conflict_with.append(prev.event_id)
                ev.minutes_late = max(ev.minutes_late, overlap_mins)
                ev.status = "overlapping"
                conflicts.append(
                    f"'{ev.title}' overlaps with '{prev.title}' by {overlap_mins}m."
                )

        j = journey_by_dest.get(ev.event_id)
        if j is not None:
            if j.data_source == "unavailable" and not j.feasible:
                ev.status = "infeasible" if ev.status != "overlapping" else "overlapping"
                conflicts.append(f"Journey to '{ev.title}' unavailable: {j.feasibility_reason}")
                continue
            if not j.feasible and j.available_gap_minutes is not None and j.estimated_duration_minutes is not None:
                needed = j.estimated_duration_minutes + ev.travel_buffer_minutes + ev.prep_buffer_minutes
                shortfall = max(0, needed - j.available_gap_minutes)
                ev.minutes_late = max(ev.minutes_late, shortfall)
                ev.predicted_arrival_time = (ev_start + timedelta(minutes=shortfall)).isoformat()
                if ev.status != "overlapping":
                    ev.status = "infeasible" if shortfall >= 15 else "at_risk"
                conflicts.append(f"'{ev.title}' at risk/infeasible by {shortfall}m: {j.feasibility_reason}")
                continue

            # Check if first journey has delay
            if j.from_event_id is None and (j.traffic_delay_minutes + j.weather_delay_minutes) > 0:
                delay = j.traffic_delay_minutes + j.weather_delay_minutes
                ev.minutes_late = max(ev.minutes_late, delay)
                ev.predicted_arrival_time = (ev_start + timedelta(minutes=delay)).isoformat()
                ev.status = "at_risk" if delay < 20 else "needs_reschedule"
                conflicts.append(f"First journey to '{ev.title}' delayed by {delay}m.")
                continue

        if ev.status not in {"overlapping", "infeasible", "at_risk", "needs_reschedule"}:
            ev.status = "on_time"
            ev.predicted_arrival_time = ev_start.isoformat()

    return evaluated, conflicts


def generate_recovery_options(
    events: list[DayEvent],
    journeys: list[JourneySegment],
    disruptions: list[DisruptionInput],
) -> tuple[list[RecoveryOption], str | None]:
    """Generate and compare multiple recovery options without mutating original events."""
    affected = [
        ev for ev in events if ev.status in {"at_risk", "infeasible", "overlapping", "needs_reschedule"}
    ]
    if not affected:
        return [], None

    protected_ids = [
        ev.event_id for ev in events if ev.is_fixed or ev.priority_tier == "critical" or ev.priority_score >= 85
    ]

    # Option 1: Protect critical/fixed events, reschedule flexible affected events
    moved: list[MovedEventProposal] = []
    warnings: list[str] = []
    last_end = _parse_iso(events[-1].end_time, events[-1].timezone)
    cursor = last_end + timedelta(minutes=15)

    for ev in affected:
        if ev.event_id in protected_ids or ev.flexibility == "fixed":
            warnings.append(f"Protected '{ev.title}' cannot be moved; notify attendees of {ev.minutes_late}m risk.")
            continue
        dur = _parse_iso(ev.end_time, ev.timezone) - _parse_iso(ev.start_time, ev.timezone)
        new_start = cursor
        new_end = new_start + dur
        moved.append(
            MovedEventProposal(
                event_id=ev.event_id,
                title=ev.title,
                original_start=ev.start_time,
                original_end=ev.end_time,
                proposed_start=new_start.isoformat(),
                proposed_end=new_end.isoformat(),
                reason=f"Resolved {ev.status} ({ev.minutes_late}m impact) while protecting critical events.",
            )
        )
        cursor = new_end + timedelta(minutes=15)

    opt1 = RecoveryOption(
        option_id="opt_reschedule_flexible",
        label="Protect Critical & Reschedule Flexible Events",
        score=92.0 if moved else 70.0,
        total_lateness_minutes=sum(
            ev.minutes_late for ev in affected if ev.event_id in protected_ids or ev.flexibility == "fixed"
        ),
        moved_events=moved,
        protected_event_ids=protected_ids,
        downstream_warnings=warnings,
        trade_offs=f"Moves {len(moved)} flexible event(s) to later slots; keeps all {len(protected_ids)} critical/fixed events untouched.",
        requires_approval=True,
    )

    # Option 2: Keep all timings, notify attendees only
    opt2 = RecoveryOption(
        option_id="opt_notify_only",
        label="Keep Schedule & Notify Attendees",
        score=60.0,
        total_lateness_minutes=sum(ev.minutes_late for ev in affected),
        moved_events=[],
        protected_event_ids=protected_ids,
        downstream_warnings=[f"{len(affected)} event(s) remain at risk of lateness/overlap."],
        trade_offs="Zero calendar changes, but lateness and overlaps remain unresolved.",
        requires_approval=True,
    )

    options = sorted([opt1, opt2], key=lambda o: o.score, reverse=True)
    return options, options[0].option_id
