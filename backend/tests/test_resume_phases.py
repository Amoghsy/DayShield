"""Tests for resumed real-time DayShield phases: Location, Gmail read, Combined scenario, and Proposal dedup."""

from __future__ import annotations

from fastapi.testclient import TestClient
from google.oauth2.credentials import Credentials

from app.agents.schedule_agent import get_today_schedule_context
from app.agents.workflow import run_analysis_workflow
from app.api.schemas.analysis import (
    ActionParameters,
    AnalysisStartRequest,
    CommuteAssessment,
    ImpactedEvent,
    PriorityAssessment,
    ProposedRecoveryAction,
    RankedEvent,
    RecoveryPlan,
    ScheduleAssessment,
)
from app.integrations.gmail_client import GmailDraftClient
from app.integrations.google_oauth import oauth_manager
from app.main import app
from app.services.observability_service import observability_hub
from app.services.simulation_service import build_simulation_request


def test_location_update_validation_and_manual_fallback():
    """Verify POST /api/location/update validates coordinates and emits SSE activity."""
    observability_hub.reset_for_tests()
    with TestClient(app) as client:
        # Initially unavailable
        cur0 = client.get("/api/location/current")
        assert cur0.status_code == 200
        assert cur0.json()["available"] is False

        # Invalid latitude rejected (422)
        bad = client.post("/api/location/update", json={"latitude": 120.0, "longitude": 77.5, "source": "device_gps"})
        assert bad.status_code == 422

        # Valid device_gps accepted
        ok = client.post(
            "/api/location/update",
            json={"latitude": 12.9716, "longitude": 77.5946, "label": "Home GPS", "source": "device_gps", "accuracy_meters": 15.0},
        )
        assert ok.status_code == 200
        assert ok.json()["location"]["source"] == "device_gps"

        cur1 = client.get("/api/location/current")
        assert cur1.status_code == 200
        assert cur1.json()["available"] is True
        assert cur1.json()["location"]["label"] == "Home GPS"

        events = client.get("/api/observability/events?limit=10").json()["events"]
        assert any(e["event_type"] == "location_accepted" for e in events)


def test_gmail_read_missing_scope_and_mocked_live_read(monkeypatch):
    """Verify missing gmail.readonly is reported safely and mocked live read extracts schedule signals."""
    # 1. Missing gmail.readonly scope (only gmail.compose granted)
    oauth_manager.set_credentials(
        Credentials(token="fake", scopes=["https://www.googleapis.com/auth/gmail.compose"])
    )
    try:
        res_missing = GmailDraftClient().fetch_schedule_relevant_emails()
        assert res_missing["ok"] is False
        assert res_missing["oauth_read_permitted"] is False
        assert res_missing["missing_scope"] == "https://www.googleapis.com/auth/gmail.readonly"
    finally:
        oauth_manager._credentials = None

    # 2. Granted gmail.readonly (mocked Gmail API)
    oauth_manager.set_credentials(
        Credentials(token="fake", scopes=["https://www.googleapis.com/auth/gmail.readonly"])
    )

    class FakeMessagesResource:
        def list(self, **kwargs):
            self._mode = "list"
            return self

        def get(self, **kwargs):
            self._mode = "get"
            return self

        def execute(self):
            if self._mode == "list":
                return {"messages": [{"id": "msg_1"}]}
            return {
                "snippet": "Meeting rescheduled to 10:00 AM tomorrow.",
                "payload": {
                    "headers": [
                        {"name": "Subject", "value": "Meeting rescheduled"},
                        {"name": "From", "value": "lead@acmecorp.com"},
                    ]
                },
            }

    class FakeUsersResource:
        def messages(self):
            return FakeMessagesResource()

    class FakeGmailService:
        def users(self):
            return FakeUsersResource()

    monkeypatch.setattr("app.integrations.gmail_client.build", lambda *a, **kw: FakeGmailService())
    try:
        res_live = GmailDraftClient().fetch_schedule_relevant_emails()
        assert res_live["ok"] is True
        assert res_live["data_source"] == "live"
        assert res_live["messages"][0]["detected_signal"] == "meeting_change"
        assert res_live["messages"][0]["actionable"] is True
    finally:
        oauth_manager._credentials = None


def test_combined_scenario_integrates_weather_location_calendar_and_gmail():
    """Verify combined scenario works offline and combines weather, location, calendar, and Gmail."""
    oauth_manager._credentials = None
    req = build_simulation_request("combined")
    assert req.origin.source == "device_gps"
    assert "rain" in req.simulation.weather_condition.lower()

    sched_ctx = get_today_schedule_context(estimated_delay_minutes=20, scenario="combined")
    assert sched_ctx["data_source"] == "sample"
    assert sched_ctx["gmail_data_source"] == "simulated"
    assert len(sched_ctx["gmail_updates"]) == 1

    with TestClient(app) as client:
        resp = client.post("/api/simulation/run", json={"scenario": "combined"})
        assert resp.status_code == 200
        data = resp.json()
        assert data["simulation_mode"] is True
        assert data["status"] == "completed"


def test_proposal_deduplication_on_persistence(monkeypatch):
    """Verify duplicate proposals in RecoveryPlan are deduplicated before saving to SQLite."""

    async def _dup_workflow(request: AnalysisStartRequest, analysis_id: str | None = None, event_callback=None):
        dup_action = ProposedRecoveryAction(
            action_id="a1",
            action_type="create_email_draft",
            event_id="evt_1",
            description="Draft delay notice",
            reason="Late",
            parameters=ActionParameters(recipient="client@acmecorp.com", subject="Late"),
        )
        dup_action_2 = dup_action.model_copy(update={"action_id": "a2"})
        from datetime import datetime, timezone
        from app.api.schemas.analysis import AnalysisResultResponse

        return AnalysisResultResponse(
            analysis_id=analysis_id or "dup_test",
            status="completed",
            simulation_mode=True,
            created_at=datetime.now(timezone.utc),
            commute_assessment=CommuteAssessment(
                status="disrupted",
                estimated_travel_minutes=45,
                baseline_travel_minutes=25,
                delay_minutes=20,
                recommended_route="r1",
                weather_context="Clear",
                data_source="simulated",
                confidence=0.9,
                reasoning_summary="20m delay",
            ),
            schedule_assessment=ScheduleAssessment(
                impacted_events=[
                    ImpactedEvent(
                        event_id="evt_1",
                        title="Client Review",
                        start_time="09:00",
                        end_time="10:00",
                        attendees=["client@acmecorp.com"],
                        minutes_late=20,
                    )
                ],
                data_source="sample",
                schedule_summary="1 event",
            ),
            priority_assessment=PriorityAssessment(
                ranked_events=[
                    RankedEvent(
                        event_id="evt_1",
                        title="Client Review",
                        priority_score=90,
                        priority="critical",
                        recommended_handling="protect",
                        reason="Critical",
                    )
                ]
            ),
            recovery_plan=RecoveryPlan(recovery_plan=[dup_action, dup_action_2], summary="Dedup test"),
        )

    monkeypatch.setattr("app.api.routes.analysis.run_analysis_workflow", _dup_workflow)

    with TestClient(app) as client:
        start = client.post("/api/analysis/start", json={"simulation": {"enabled": True}})
        assert start.status_code == 200
        aid = start.json()["analysis_id"]
        rec = client.get(f"/api/recovery/{aid}").json()
        assert len(rec["actions"]) == 1
