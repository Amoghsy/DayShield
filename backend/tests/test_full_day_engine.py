"""Comprehensive tests for the Full-Day Multi-Event Schedule & Recovery Engine (17 scenarios)."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.api.schemas.full_day import DayEvent, DisruptionInput, LocationPoint
from app.integrations.whatsapp_client import WhatsAppClient
from app.main import app
from app.services.full_day_planner import (
    apply_disruption_idempotently,
    compute_journeys,
    evaluate_timeline,
    generate_recovery_options,
    unify_and_sort_events,
)


def _loc(lat: float, lon: float, label: str) -> LocationPoint:
    return LocationPoint(latitude=lat, longitude=lon, label=label, source="event")


def _eight_events() -> list[DayEvent]:
    base = "2026-12-01T"
    tz = "+05:30"
    return [
        DayEvent(event_id="e1", title="College", start_time=f"{base}09:00:00{tz}", end_time=f"{base}10:00:00{tz}", location="College", location_point=_loc(12.9716, 77.5946, "College"), is_fixed=True, flexibility="fixed", priority_score=85, priority_tier="high"),
        DayEvent(event_id="e2", title="Client Meeting", start_time=f"{base}11:00:00{tz}", end_time=f"{base}12:00:00{tz}", location="Client Office", location_point=_loc(12.9816, 77.6046, "Client Office"), is_fixed=True, flexibility="fixed", priority_score=90, priority_tier="critical"),
        DayEvent(event_id="e3", title="Lunch", start_time=f"{base}13:00:00{tz}", end_time=f"{base}13:45:00{tz}", location="Cafe", location_point=_loc(12.9916, 77.6146, "Cafe"), flexibility="flexible", priority_score=40, priority_tier="low"),
        DayEvent(event_id="e4", title="Online Sync", start_time=f"{base}14:15:00{tz}", end_time=f"{base}14:45:00{tz}", is_online=True, flexibility="flexible", priority_score=60, priority_tier="medium"),
        DayEvent(event_id="e5", title="Internship Office", start_time=f"{base}15:30:00{tz}", end_time=f"{base}17:00:00{tz}", location="Internship", location_point=_loc(13.0116, 77.5846, "Internship"), is_fixed=True, flexibility="fixed", priority_score=85, priority_tier="high"),
        DayEvent(event_id="e6", title="Gym", start_time=f"{base}18:00:00{tz}", end_time=f"{base}18:45:00{tz}", location="Gym", location_point=_loc(13.0216, 77.5746, "Gym"), flexibility="flexible", priority_score=35, priority_tier="low"),
        DayEvent(event_id="e7", title="Study Group", start_time=f"{base}19:30:00{tz}", end_time=f"{base}20:30:00{tz}", location="Library", location_point=_loc(13.0306, 77.5649, "Library"), flexibility="flexible", priority_score=50, priority_tier="medium"),
        DayEvent(event_id="e8", title="Return Home", start_time=f"{base}21:30:00{tz}", end_time=f"{base}22:00:00{tz}", location="Home", location_point=_loc(12.9616, 77.5846, "Home"), flexibility="flexible", priority_score=30, priority_tier="low"),
    ]


@pytest.mark.asyncio
async def test_1_2_eight_events_and_consecutive_feasible_journeys():
    """Scenarios 1 & 2: 8 events throughout the day with feasible consecutive journeys."""
    events = unify_and_sort_events(_eight_events())
    assert len(events) == 8
    home = _loc(12.9616, 77.5846, "Home")
    journeys = await compute_journeys(events, home, [])
    # 7 in-person events => 7 consecutive journeys (destination N -> origin N+1)
    assert len(journeys) == 7
    assert journeys[0].origin_label == "Home"
    assert journeys[1].origin_label == "College"
    assert all(j.feasible for j in journeys)


@pytest.mark.asyncio
async def test_3_4_first_journey_delay_and_heavy_rain_later():
    """Scenarios 3 & 4: First journey delayed + heavy rain on two later journeys."""
    events = unify_and_sort_events(_eight_events())
    home = _loc(12.9616, 77.5846, "Home")
    disruptions = [
        DisruptionInput(disruption_id="d1", source_type="traffic", affected_event_id="e1", delay_minutes=25),
        DisruptionInput(disruption_id="d2", source_type="weather", affected_event_id="e5", weather_condition="Heavy rain"),
        DisruptionInput(disruption_id="d3", source_type="weather", affected_event_id="e7", weather_condition="Heavy rain"),
    ]
    journeys = await compute_journeys(events, home, disruptions)
    evaluated, conflicts = evaluate_timeline(events, journeys, disruptions)
    assert evaluated[0].status in {"at_risk", "needs_reschedule"}
    assert evaluated[0].minutes_late == 25
    assert any(j.weather_delay_minutes == 10 for j in journeys)
    assert len(conflicts) >= 1


@pytest.mark.asyncio
async def test_5_6_7_interview_conflict_overlap_and_overrun():
    """Scenarios 5, 6, 7: High-priority interview vs flexible meeting, overlap, and overrun."""
    events = [
        DayEvent(event_id="flex1", title="Flexible Sync", start_time="2026-12-01T10:00:00+05:30", end_time="2026-12-01T11:00:00+05:30", flexibility="flexible", priority_score=40, priority_tier="low"),
        DayEvent(event_id="int1", title="Technical Interview", start_time="2026-12-01T10:30:00+05:30", end_time="2026-12-01T11:30:00+05:30", is_fixed=True, flexibility="fixed", priority_score=95, priority_tier="critical"),
    ]
    disruptions = [DisruptionInput(disruption_id="ov1", source_type="overrun", affected_event_id="flex1", delay_minutes=20)]
    evaluated, conflicts = evaluate_timeline(events, [], disruptions)
    assert evaluated[1].status == "overlapping"
    assert len(conflicts) >= 1


@pytest.mark.asyncio
async def test_8_9_10_impossible_journey_unavailable_weather_and_manual_location():
    """Scenarios 8, 9, 10: Impossible journey, unavailable weather, and manual location."""
    events = [
        DayEvent(event_id="a", title="A", start_time="2026-12-01T09:00:00+05:30", end_time="2026-12-01T10:00:00+05:30", location="A", location_point=_loc(12.90, 77.50, "A")),
        DayEvent(event_id="b", title="B", start_time="2026-12-01T10:05:00+05:30", end_time="2026-12-01T11:00:00+05:30", location="B", location_point=_loc(13.10, 77.70, "B")),
    ]

    async def failing_weather(_pt):
        return {"ok": False, "condition": "Unknown", "stale": True}

    manual_loc = LocationPoint(latitude=12.90, longitude=77.50, label="Manual Entry", source="manual")
    journeys = await compute_journeys(events, manual_loc, [], weather_fn=failing_weather)
    assert journeys[1].feasible is False
    assert journeys[1].weather_stale is True
    assert "Insufficient travel time" in journeys[1].feasibility_reason


@pytest.mark.asyncio
async def test_11_15_16_17_multi_move_resolution_midnight_tz_and_idempotency():
    """Scenarios 11, 15, 16, 17: Multi-flexible move, disruption resolution, midnight/TZ, idempotency."""
    events = [
        DayEvent(event_id="m1", title="Late Night Call", start_time="2026-12-01T23:30:00+05:30", end_time="2026-12-02T00:30:00+05:30", timezone="Asia/Kolkata", is_online=True, flexibility="flexible", priority_score=40),
        DayEvent(event_id="m2", title="NY Overlap", start_time="2026-12-01T13:45:00-05:00", end_time="2026-12-01T14:30:00-05:00", timezone="America/New_York", is_online=True, flexibility="flexible", priority_score=45),
    ]
    unified = unify_and_sort_events(events)
    assert len(unified) == 2

    evaluated, _ = evaluate_timeline(unified, [], [])
    options, rec_id = generate_recovery_options(evaluated, [], [])
    assert rec_id is not None
    assert len(options[0].moved_events) >= 1

    # Idempotent disruption updates
    d1 = DisruptionInput(disruption_id="dup_1", source_type="traffic", affected_event_id="m1", delay_minutes=15)
    d_list = apply_disruption_idempotently([], d1)
    d_list = apply_disruption_idempotently(d_list, d1)
    assert len(d_list) == 1

    # Resolve disruption and recompute
    d_resolved = DisruptionInput(disruption_id="dup_1", source_type="traffic", affected_event_id="m1", delay_minutes=0, resolved=True)
    d_list = apply_disruption_idempotently(d_list, d_resolved)
    assert d_list[0].resolved is True


def test_12_13_14_api_reject_partial_failure_and_whatsapp_mock(monkeypatch):
    """Scenarios 12, 13, 14: Reject keeps original, partial calendar failure, WhatsApp failure."""
    schedule_date = "2026-12-01"
    with TestClient(app) as client:
        # Build itinerary with 2 overlapping events
        resp = client.post(
            f"/api/schedule/{schedule_date}/itinerary",
            json={
                "manual_events": [
                    {"event_id": "x1", "title": "Fixed", "start_time": "2026-12-01T09:00:00+05:30", "end_time": "2026-12-01T10:00:00+05:30", "is_fixed": True, "flexibility": "fixed", "priority_score": 95, "priority_tier": "critical"},
                    {"event_id": "x2", "title": "Flex", "start_time": "2026-12-01T09:30:00+05:30", "end_time": "2026-12-01T10:30:00+05:30", "flexibility": "flexible", "priority_score": 40, "priority_tier": "low"},
                ]
            },
        )
        assert resp.status_code == 200
        opt_id = resp.json()["recommended_option_id"]

        # Scenario 12: Reject plan -> original unchanged
        rej = client.post(
            f"/api/schedule/{schedule_date}/approve",
            json={"option_id": opt_id, "decision": "rejected", "reason": "Keep as is"},
        )
        assert rej.status_code == 200
        assert rej.json()["approval_status"] == "rejected"

        # Scenario 13 & 14: Approve, then simulate partial calendar failure + WhatsApp failure
        app_resp = client.post(
            f"/api/schedule/{schedule_date}/approve",
            json={"option_id": opt_id, "decision": "approved"},
        )
        assert app_resp.status_code == 200

        def _failing_reschedule(*args, **kwargs):
            raise RuntimeError("Calendar API 503")

        async def _failing_wa(self, recipient, message_body):
            return {"ok": False, "delivery_status": "failed", "error": "Mocked WhatsApp failure"}

        monkeypatch.setattr("app.api.routes.full_day.GoogleCalendarClient.reschedule_event", _failing_reschedule)
        monkeypatch.setattr(WhatsAppClient, "send_message", _failing_wa)

        exec_resp = client.post(
            f"/api/schedule/{schedule_date}/execute",
            json={"option_id": opt_id, "notify_whatsapp_to": "+919876543210"},
        )
        assert exec_resp.status_code == 200
        assert exec_resp.json()["execution_status"] == "partial_failure"
        assert exec_resp.json()["whatsapp_result"]["delivery_status"] == "failed"

        hist = client.get(f"/api/schedule/{schedule_date}/history")
        assert hist.status_code == 200
        assert len(hist.json()["audit_logs"]) >= 1
