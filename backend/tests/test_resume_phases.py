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


def test_location_geocode_by_name(monkeypatch):
    """Verify GET /api/location/geocode resolves a place name to coordinates."""
    import httpx

    class FakeResp:
        def raise_for_status(self):
            return None

        def json(self):
            return [{"lat": "13.0306", "lon": "77.5649", "display_name": "MSRIT, Bengaluru"}]

    class FakeClient:
        def __init__(self, *a, **kw):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return None

        async def get(self, url, params=None, headers=None):
            return FakeResp()

    monkeypatch.setattr(httpx, "AsyncClient", FakeClient)

    with TestClient(app) as client:
        resp = client.get("/api/location/geocode?query=MSRIT+Bengaluru")
        assert resp.status_code == 200
        assert resp.json()["latitude"] == 13.0306
        assert resp.json()["longitude"] == 77.5649


def test_weather_live_and_manual_override(monkeypatch):
    """Verify GET /api/weather/current and POST /api/weather/manual."""
    async def _fake_weather(self, lat, lon):
        return {"ok": True, "data_source": "live", "condition": "Clear sky", "summary": "Clear sky, 26°C"}

    monkeypatch.setattr("app.api.routes.weather.WeatherClient.get_current_weather", _fake_weather)

    with TestClient(app) as client:
        live = client.get("/api/weather/current?latitude=12.97&longitude=77.59&use_live=true")
        assert live.status_code == 200
        assert live.json()["data_source"] == "live"

        man = client.post("/api/weather/manual", json={"condition": "Heavy rain"})
        assert man.status_code == 200
        assert man.json()["data_source"] == "manual"
        assert man.json()["condition"] == "Heavy rain"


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


def test_combined_scenario_integrates_weather_location_calendar_and_gmail(monkeypatch):
    """Verify combined scenario works offline and combines weather, location, calendar, and Gmail."""
    from tests.test_phase1_workflow import MockDayShieldLlm

    mock_llm = MockDayShieldLlm()
    for mod in (
        "app.agents.commute_agent.resolve_llm",
        "app.agents.schedule_agent.resolve_llm",
        "app.agents.priority_agent.resolve_llm",
        "app.agents.recovery_agent.resolve_llm",
    ):
        monkeypatch.setattr(mod, lambda model=None: mock_llm)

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


def test_preferences_get_and_update():
    """Verify GET /api/preferences and PUT /api/preferences persist user context."""
    with TestClient(app) as client:
        initial = client.get("/api/preferences")
        assert initial.status_code == 200
        payload = initial.json()
        assert "home_label" in payload

        payload["home_label"] = "Indiranagar, Bengaluru"
        payload["normal_travel_buffer_minutes"] = 20
        updated = client.put("/api/preferences", json=payload)
        assert updated.status_code == 200
        assert updated.json()["home_label"] == "Indiranagar, Bengaluru"
        assert updated.json()["normal_travel_buffer_minutes"] == 20


def test_calendar_today_with_date_param():
    """Verify GET /api/calendar/today accepts optional date=YYYY-MM-DD."""
    with TestClient(app) as client:
        resp = client.get("/api/calendar/today?date=2026-12-03")
        assert resp.status_code == 200
        data = resp.json()
        assert data.get("date") == "2026-12-03"
        assert "events" in data


def test_assistant_detect_and_dispatch_approval_gate(monkeypatch):
    """Verify /api/assistant/detect returns dynamic scenarios/drafts and /dispatch requires approval."""
    monkeypatch.setenv("WHATSAPP_TEST_MODE", "true")
    with TestClient(app) as client:
        detect = client.post(
            "/api/assistant/detect",
            json={
                "date": "2026-12-03",
                "origin_latitude": 12.9716,
                "origin_longitude": 77.5946,
                "weather_override": "Heavy rain",
            },
        )
        assert detect.status_code == 200
        d = detect.json()
        assert d["date"] == "2026-12-03"
        assert isinstance(d.get("detected_scenarios"), list)
        assert isinstance(d.get("draft_previews"), dict)
        assert "email" in d["draft_previews"]
        assert "whatsapp" in d["draft_previews"]

        # Unapproved dispatch must be rejected with 403
        unapproved = client.post(
            "/api/assistant/dispatch",
            json={
                "channel": "whatsapp_test",
                "recipient": "+919876543210",
                "body": "Running 15 minutes late due to rain.",
                "approved_by_user": False,
            },
        )
        assert unapproved.status_code == 403

        # Approved dispatch in WhatsApp test mode succeeds
        approved = client.post(
            "/api/assistant/dispatch",
            json={
                "channel": "whatsapp_test",
                "recipient": "+919876543210",
                "body": "Running 15 minutes late due to rain.",
                "approved_by_user": True,
            },
        )
        assert approved.status_code == 200
        res = approved.json()
        assert res["ok"] is True
        assert res["channel"] == "whatsapp_test"
        assert res["result"]["status"] in ("sent_test_mode", "sent")


def test_approval_recipient_override_binds_to_token(monkeypatch):
    """Verify POST /api/approval/{id}/approve accepts a recipient override and binds the HMAC token."""
    monkeypatch.setenv("WHATSAPP_TEST_MODE", "true")
    from datetime import datetime, timezone
    from app.api.schemas.analysis import (
        ActionParameters,
        AnalysisResultResponse,
        CommuteAssessment,
        ImpactedEvent,
        PriorityAssessment,
        ProposedRecoveryAction,
        RankedEvent,
        RecoveryPlan,
        ScheduleAssessment,
    )

    wa_action = ProposedRecoveryAction(
        action_id="wa_1",
        action_type="send_whatsapp",
        event_id="evt_1",
        description="Send WhatsApp delay update",
        reason="Commute delay detected",
        parameters=ActionParameters(recipient="", body="Running 15 minutes late."),
        requires_approval=True,
    )

    async def _fake_workflow(request, analysis_id=None, **kwargs):
        return AnalysisResultResponse(
            analysis_id=analysis_id or "wa_test",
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
            recovery_plan=RecoveryPlan(recovery_plan=[wa_action], summary="WhatsApp proposal"),
        )

    monkeypatch.setattr("app.api.routes.analysis.run_analysis_workflow", _fake_workflow)

    with TestClient(app) as client:
        start = client.post("/api/analysis/start", json={"simulation": {"enabled": True}})
        assert start.status_code == 200
        aid = start.json()["analysis_id"]
        rec = client.get(f"/api/recovery/{aid}").json()
        action_id = rec["actions"][0]["id"]

        app_resp = client.post(
            f"/api/approval/{action_id}/approve",
            json={"recipient": "+919900112233"},
        )
        assert app_resp.status_code == 200
        token = app_resp.json()["approval_token"]

        exec_resp = client.post(
            "/api/actions/execute-approved",
            json={"action_id": action_id, "approval_token": token},
        )
        assert exec_resp.status_code == 200
        result = exec_resp.json()["result"]
        assert result["ok"] is True
        assert result["recipient"] == "+919900112233"
        assert result["status"] in ("sent_test_mode", "sent")


def test_realtime_context_location_denied_and_controlled_simulation(monkeypatch):
    """Verify location-denied handling, normal live route, and controlled simulation modes."""
    from datetime import datetime, timedelta
    from zoneinfo import ZoneInfo

    tz = ZoneInfo("Asia/Kolkata")
    future_start = (datetime.now(tz) + timedelta(minutes=40)).isoformat()
    future_end = (datetime.now(tz) + timedelta(minutes=90)).isoformat()

    monkeypatch.setattr(
        "app.services.disruption_engine.GoogleCalendarClient.get_today_events",
        lambda self, **kwargs: {
            "data_source": "sample",
            "events": [
                {
                    "event_id": "fut_1",
                    "title": "Upcoming Lecture",
                    "start_time": future_start,
                    "end_time": future_end,
                    "location": "MSRIT Main Block",
                    "is_online": False,
                    "can_join_online": False,
                    "event_category": "examination",
                    "attendees": [],
                }
            ],
        },
    )

    async def _fake_weather(self, lat, lon):
        return {
            "ok": True,
            "provider": "open_meteo",
            "data_source": "live",
            "fetched_at": datetime.now(tz).isoformat(),
            "condition": "Clear sky",
            "weather_risk": "low",
            "weather_evidence": "Clear/normal travel weather: Clear sky.",
            "summary": "Clear sky, 26°C",
        }

    async def _fake_routes(self, o_lat, o_lon, d_lat, d_lon, alternatives=True):
        return {
            "ok": True,
            "provider": "osrm",
            "data_source": "estimated",
            "traffic_data_available": False,
            "fetched_at": datetime.now(tz).isoformat(),
            "baseline_travel_minutes": 15,
            "current_estimated_travel_minutes": 15,
            "traffic_delay_minutes": None,
            "routes": [{"route_id": "osrm_route_1", "duration_minutes": 15, "distance_km": 6.2}],
            "disclaimer": "OSRM route estimate only.",
            "limitation": "OSRM provides route-estimate duration only; live traffic incidents are unavailable.",
        }

    monkeypatch.setattr("app.services.disruption_engine.WeatherClient.get_current_weather", _fake_weather)
    monkeypatch.setattr("app.services.disruption_engine.RoutesClient.get_routes", _fake_routes)

    with TestClient(app) as client:
        # 1. Location permission denied without manual origin
        denied = client.post(
            "/api/assistant/evaluate",
            json={"location_permission_status": "denied", "location_source": "unset"},
        )
        assert denied.status_code == 200
        d_json = denied.json()
        assert d_json["origin"]["available"] is False
        assert any("denied" in note.lower() for note in d_json["limitation_notes"])

        # 2. Normal route with no disruption
        normal = client.post(
            "/api/assistant/evaluate",
            json={
                "origin_latitude": 12.9716,
                "origin_longitude": 77.5946,
                "origin_label": "Permitted GPS",
                "location_permission_status": "granted",
                "location_source": "device_gps",
                "destination_latitude": 13.0306,
                "destination_longitude": 77.5649,
                "destination_label": "MSRIT Main Block",
                "required_buffer_minutes": 10,
            },
        )
        assert normal.status_code == 200
        n_json = normal.json()
        assert n_json["mode"] == "live"
        assert n_json["disruption_severity"] == "none"
        assert n_json["traffic_delay_minutes"] is None  # OSRM does not invent traffic

        # 3. Controlled simulation: combined traffic + heavy rain
        sim = client.post(
            "/api/assistant/evaluate",
            json={
                "origin_latitude": 12.9716,
                "origin_longitude": 77.5946,
                "location_permission_status": "granted",
                "location_source": "device_gps",
                "destination_latitude": 13.0306,
                "destination_longitude": 77.5649,
                "required_buffer_minutes": 15,
                "simulation": {
                    "enabled": True,
                    "traffic_delay_minutes": 20,
                    "weather_condition": "Heavy rain",
                    "weather_penalty_minutes": 15,
                    "make_unreachable": False,
                },
            },
        )
        assert sim.status_code == 200
        s_json = sim.json()
        assert s_json["mode"] == "controlled_simulation"
        assert s_json["traffic_delay_minutes"] == 20
        assert s_json["current_estimated_travel_minutes"] == 50  # 15 + 20 + 15
        assert s_json["predicted_lateness_minutes"] > 0
        assert s_json["disruption_severity"] in ("high", "critical", "medium")


def test_demo_ics_download_and_rfc5545_structure():
    """Verify GET /api/calendar/demo-ics returns valid RFC 5545 calendar with 5 events."""
    with TestClient(app) as client:
        resp = client.get("/api/calendar/demo-ics")
        assert resp.status_code == 200
        assert "text/calendar" in resp.headers.get("content-type", "")
        text = resp.text
        assert "BEGIN:VCALENDAR" in text
        assert "END:VCALENDAR" in text
        assert "TZID:Asia/Kolkata" in text
        assert text.count("BEGIN:VEVENT") == 5
        assert text.count("END:VEVENT") == 5
        assert "UID:dayshield-demo-lecture-001@dayshield.local" in text


def test_online_meeting_multi_attendee_validation_and_free_slots():
    """Verify multi-attendee email validation and free-slot computation for online meetings."""
    from datetime import date
    from zoneinfo import ZoneInfo
    from app.api.schemas.analysis import (
        ActionParameters,
        ImpactedEvent,
        ProposedRecoveryAction,
        ScheduleAssessment,
    )
    from app.integrations.google_calendar import _compute_free_slots
    from app.services.validation_service import validate_action

    tz = ZoneInfo("Asia/Kolkata")
    events = [
        {
            "event_id": "on_1",
            "title": "Online Sprint Planning",
            "start_time": "2026-12-02T09:00:00+05:30",
            "end_time": "2026-12-02T10:00:00+05:30",
        },
        {
            "event_id": "on_2",
            "title": "Online Architecture Review",
            "start_time": "2026-12-02T11:00:00+05:30",
            "end_time": "2026-12-02T12:00:00+05:30",
        },
    ]
    slots = _compute_free_slots(events, date(2026, 12, 2), tz)
    assert any(s["start_time"] == "10:00" and s["end_time"] == "11:00" for s in slots)

    sched = ScheduleAssessment(
        impacted_events=[
            ImpactedEvent(
                event_id="on_1",
                title="Online Sprint Planning",
                start_time="09:00",
                end_time="10:00",
                attendees=["alice.mentor@example.com", "bob.teammate@example.com"],
                is_online=True,
                can_join_online=True,
                minutes_late=20,
            )
        ],
        data_source="live",
        schedule_summary="1 online meeting",
    )
    multi_email = ProposedRecoveryAction(
        action_id="a_multi",
        action_type="send_email",
        event_id="on_1",
        description="Notify all attendees of delay",
        reason="Delayed by 20 minutes",
        parameters=ActionParameters(
            recipient="alice.mentor@example.com, bob.teammate@example.com",
            subject="Running 20 minutes late",
            body="Hi all, I will be delayed by 20 minutes.",
        ),
    )
    outcome = validate_action(multi_email, None, sched, None)
    assert outcome.valid is True


def test_online_demo_ics_download():
    """Verify GET /api/calendar/online-demo-ics returns valid RFC 5545 calendar with attendees."""
    with TestClient(app) as client:
        resp = client.get("/api/calendar/online-demo-ics")
        assert resp.status_code == 200
        text = resp.text
        assert "BEGIN:VCALENDAR" in text
        assert text.count("BEGIN:VEVENT") == 3
        assert "ATTENDEE;CN=Catmog" in text
        assert "mailto:catmog98931@gmail.com" in text
        assert "mailto:amganti23@gmail.com" in text


def test_ensure_online_meeting_recovery_actions_proposes_email_and_reschedule():
    """Verify delayed online meetings automatically get send_email (all attendees) + reschedule_event."""
    from app.agents.workflow import _ensure_online_meeting_recovery_actions
    from app.api.schemas.analysis import (
        FreeSlot,
        ImpactedEvent,
        PriorityAssessment,
        RankedEvent,
        RecoveryPlan,
        ScheduleAssessment,
    )

    sched = ScheduleAssessment(
        impacted_events=[
            ImpactedEvent(
                event_id="on_1",
                title="Online Sprint Planning",
                start_time="02:30",
                end_time="03:30",
                attendees=["catmog98931@gmail.com", "amoghsys891@gmail.com"],
                is_online=True,
                can_join_online=True,
                event_category="internal_meeting",
                minutes_late=20,
            )
        ],
        free_slots=[FreeSlot(start_time="09:00", end_time="11:00", duration_minutes=120)],
        data_source="live",
        schedule_summary="1 online meeting",
    )
    prio = PriorityAssessment(
        ranked_events=[
            RankedEvent(
                event_id="on_1",
                title="Online Sprint Planning",
                priority_score=75,
                priority="high",
                recommended_handling="reschedule",
                reason="Online internal meeting delayed",
            )
        ]
    )
    plan = _ensure_online_meeting_recovery_actions(sched, prio, RecoveryPlan(recovery_plan=[], summary="Base"))
    assert plan is not None
    types = [a.action_type for a in plan.recovery_plan]
    assert "send_email" in types
    assert "reschedule_event" in types
    email_act = next(a for a in plan.recovery_plan if a.action_type == "send_email")
    assert email_act.parameters.recipient == "catmog98931@gmail.com, amoghsys891@gmail.com"
    resched_act = next(a for a in plan.recovery_plan if a.action_type == "reschedule_event")
    assert resched_act.parameters.new_start_time == "08:00"
    assert resched_act.parameters.new_end_time == "09:00"


def test_voice_chatbot_schedule_qa_and_approval_gated_execution(monkeypatch):
    """Verify POST /api/chatbot/message answers day-plan Q&A and enforces approval before executing."""
    from datetime import datetime, timezone
    from app.api.schemas.analysis import (
        ActionParameters,
        AnalysisResultResponse,
        CommuteAssessment,
        ImpactedEvent,
        PriorityAssessment,
        ProposedRecoveryAction,
        RankedEvent,
        RecoveryPlan,
        ScheduleAssessment,
    )

    monkeypatch.setenv("WHATSAPP_TEST_MODE", "true")
    monkeypatch.setattr("app.services.chatbot_service.get_settings", lambda: type("S", (), {"user_timezone": "Asia/Kolkata", "gemini_api_key": "", "gemini_model": "gemini-2.5-flash"})())

    wa_action = ProposedRecoveryAction(
        action_id="wa_chat_1",
        action_type="send_whatsapp",
        event_id="evt_1",
        description="Send WhatsApp delay update",
        reason="Delayed",
        parameters=ActionParameters(recipient="", body="Running 15 mins late."),
        requires_approval=True,
    )

    async def _fake_wf(request, analysis_id=None, **kwargs):
        return AnalysisResultResponse(
            analysis_id=analysis_id or "chat_test",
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
            recovery_plan=RecoveryPlan(recovery_plan=[wa_action], summary="Notify via WhatsApp"),
        )

    monkeypatch.setattr("app.api.routes.analysis.run_analysis_workflow", _fake_wf)

    with TestClient(app) as client:
        # 1. Schedule Q&A
        qa = client.post("/api/chatbot/message", json={"message": "What are my events today and how will it affect my whole day?"})
        assert qa.status_code == 200
        assert "event" in qa.json()["reply"].lower()

        # 2. Start analysis with pending WhatsApp action
        start = client.post("/api/analysis/start", json={"simulation": {"enabled": True}})
        assert start.status_code == 200
        aid = start.json()["analysis_id"]

        # 3. Asking to send without approval must NOT execute
        unapproved = client.post("/api/chatbot/message", json={"message": "send whatsapp", "analysis_id": aid})
        assert unapproved.status_code == 200
        assert unapproved.json()["executed_results"] == []
        assert "approval" in unapproved.json()["reply"].lower()

        # 4. Explicit approve + send with phone number executes in WhatsApp Test mode
        approved = client.post(
            "/api/chatbot/message",
            json={"message": "approve and send whatsapp to +919876543210", "analysis_id": aid},
        )
        assert approved.status_code == 200
        data = approved.json()
        assert len(data["executed_results"]) == 1
        assert data["executed_results"][0]["result"]["status"] in ("sent_test_mode", "sent")


def test_voice_chatbot_asks_for_email_when_invalid_and_sends_when_provided(monkeypatch):
    """Verify chatbot asks for email if proposed recipient is invalid, then sends when user supplies one."""
    from datetime import datetime, timezone
    from app.api.schemas.analysis import (
        ActionParameters,
        AnalysisResultResponse,
        CommuteAssessment,
        ImpactedEvent,
        PriorityAssessment,
        ProposedRecoveryAction,
        RankedEvent,
        RecoveryPlan,
        ScheduleAssessment,
    )

    monkeypatch.setattr(
        "app.services.chatbot_service.get_settings",
        lambda: type("S", (), {"user_timezone": "Asia/Kolkata", "gemini_api_key": "", "gemini_model": "gemini-2.5-flash"})(),
    )

    bad_email_action = ProposedRecoveryAction(
        action_id="em_chat_1",
        action_type="send_email",
        event_id="evt_1",
        description="Send delay email",
        reason="Delayed",
        parameters=ActionParameters(recipient="client@example.com", subject="Delay", body="Running late."),
        requires_approval=True,
    )

    async def _fake_wf(request, analysis_id=None, **kwargs):
        return AnalysisResultResponse(
            analysis_id=analysis_id or "email_chat_test",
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
            recovery_plan=RecoveryPlan(recovery_plan=[bad_email_action], summary="Notify by email"),
        )

    monkeypatch.setattr("app.api.routes.analysis.run_analysis_workflow", _fake_wf)

    with TestClient(app) as client:
        start = client.post("/api/analysis/start", json={"simulation": {"enabled": True}})
        assert start.status_code == 200
        aid = start.json()["analysis_id"]

        # 1. Without email -> asks for recipient email cleanly (no 500 error)
        ask = client.post("/api/chatbot/message", json={"message": "approve and send email", "analysis_id": aid})
        assert ask.status_code == 200
        assert "recipient email" in ask.json()["reply"].lower()
        assert ask.json()["executed_results"] == []

        # 2. With user-supplied email -> approves and executes
        send = client.post(
            "/api/chatbot/message",
            json={"message": "approve and send email to catmog98931@gmail.com", "analysis_id": aid},
        )
        assert send.status_code == 200
        assert len(send.json()["executed_results"]) == 1
        assert send.json()["executed_results"][0]["result"]["recipient"] == "catmog98931@gmail.com"


def test_voice_chatbot_knows_updated_starting_location(monkeypatch):
    """Verify /api/location/update makes the user's starting location available to the chatbot."""
    monkeypatch.setattr(
        "app.services.chatbot_service.get_settings",
        lambda: type("S", (), {"user_timezone": "Asia/Kolkata", "gemini_api_key": "", "gemini_model": "gemini-2.5-flash"})(),
    )

    with TestClient(app) as client:
        loc_res = client.post(
            "/api/location/update",
            json={
                "latitude": 12.9733,
                "longitude": 77.6405,
                "label": "Indiranagar, Jogpalya, Bengaluru",
                "source": "manual",
                "permission_status": "manual",
            },
        )
        assert loc_res.status_code == 200

        chat_res = client.post(
            "/api/chatbot/message",
            json={"message": "which is my starting location"},
        )
        assert chat_res.status_code == 200
        reply = chat_res.json()["reply"]
        assert "Indiranagar, Jogpalya, Bengaluru" in reply
        assert "12.9733" in reply
        assert "77.6405" in reply


def test_reschedule_requires_attendee_rsvp_before_moving_calendar(monkeypatch):
    """Verify reschedule_event asks attendees for RSVP first, then reschedules once they agree."""
    from datetime import datetime, timezone
    from app.api.schemas.analysis import (
        ActionParameters,
        AnalysisResultResponse,
        CommuteAssessment,
        ImpactedEvent,
        PriorityAssessment,
        ProposedRecoveryAction,
        RankedEvent,
        RecoveryPlan,
        ScheduleAssessment,
    )

    resched_action = ProposedRecoveryAction(
        action_id="resched_rsvp_1",
        action_type="reschedule_event",
        event_id="evt_rsvp_1",
        description="Reschedule Online Sprint Planning",
        reason="Delayed",
        parameters=ActionParameters(
            new_start_time="18:00",
            new_end_time="18:30",
        ),
        requires_approval=True,
    )

    async def _fake_wf(request, analysis_id=None, **kwargs):
        return AnalysisResultResponse(
            analysis_id=analysis_id or "rsvp_test_1",
            status="completed",
            simulation_mode=True,
            created_at=datetime.now(timezone.utc),
            commute_assessment=CommuteAssessment(
                status="disrupted",
                estimated_travel_minutes=45,
                baseline_travel_minutes=20,
                delay_minutes=25,
                recommended_route="r1",
                weather_context="Clear",
                data_source="simulated",
                confidence=0.9,
                reasoning_summary="25m delay",
            ),
            schedule_assessment=ScheduleAssessment(
                impacted_events=[
                    ImpactedEvent(
                        event_id="evt_rsvp_1",
                        title="Online Sprint Planning",
                        start_time="07:30",
                        end_time="08:30",
                        minutes_late=25,
                        attendees=["catmog98931@gmail.com", "amganti23@gmail.com"],
                    )
                ],
                data_source="live",
                schedule_summary="1 event",
            ),
            priority_assessment=PriorityAssessment(
                ranked_events=[
                    RankedEvent(
                        event_id="evt_rsvp_1",
                        title="Online Sprint Planning",
                        priority_score=40,
                        priority="low",
                        recommended_handling="reschedule",
                        reason="Flexible",
                    )
                ]
            ),
            recovery_plan=RecoveryPlan(recovery_plan=[resched_action], summary="Reschedule with RSVP"),
        )

    monkeypatch.setattr("app.api.routes.analysis.run_analysis_workflow", _fake_wf)

    calendar_calls = []
    monkeypatch.setattr(
        "app.services.execution_service.GmailDraftClient.send_email",
        lambda self, recipient, subject, body, **kwargs: {
            "ok": True,
            "mode": "live",
            "sent": True,
            "message_id": "msg_1",
            "thread_id": "thr_1",
            "recipient": recipient,
            "subject": subject,
        },
    )
    monkeypatch.setattr(
        "app.services.execution_service.GoogleCalendarClient.reschedule_event",
        lambda self, event_id, new_start_iso, new_end_iso: (
            calendar_calls.append((event_id, new_start_iso, new_end_iso))
            or {"ok": True, "mode": "live", "status": "rescheduled", "event_id": event_id, "attendees": ["catmog98931@gmail.com"]}
        ),
    )

    with TestClient(app) as client:
        start = client.post("/api/analysis/start", json={"simulation": {"enabled": True}})
        aid = start.json()["analysis_id"]
        rec = client.get(f"/api/recovery/{aid}").json()["actions"][0]
        rec_id = rec["id"]

        app_res = client.post(f"/api/approval/{rec_id}/approve", json={}).json()
        tok = app_res["approval_token"]

        # 1. Execute Approved -> sends RSVP request, does NOT move calendar yet
        exec_res = client.post(
            "/api/actions/execute-approved",
            json={"action_id": rec_id, "approval_token": tok},
        )
        assert exec_res.status_code == 200
        assert exec_res.json()["execution_status"] == "awaiting_rsvp"
        assert len(calendar_calls) == 0

        # 2. Check RSVP when no reply yet -> still not rescheduled
        monkeypatch.setattr(
            "app.services.execution_service.GmailDraftClient.check_thread_rsvp_replies",
            lambda self, thread_id, **kwargs: {"ok": True, "mode": "live", "agreed": False, "declined": False, "replies": []},
        )
        monkeypatch.setattr(
            "app.services.execution_service.GoogleCalendarClient.check_event_rsvp_status",
            lambda self, event_id: {"ok": True, "mode": "live", "agreed": False, "declined": False, "accepted_by": [], "declined_by": []},
        )
        c1 = client.post(f"/api/actions/{rec_id}/confirm-rsvp", json={"force": False})
        assert c1.status_code == 200
        assert c1.json()["rescheduled"] is False
        assert len(calendar_calls) == 0

        # 3. Check RSVP when attendee accepts on Google Calendar (or replies "Yes") -> reschedules calendar
        monkeypatch.setattr(
            "app.services.execution_service.GmailDraftClient.check_thread_rsvp_replies",
            lambda self, thread_id, **kwargs: {
                "ok": True,
                "mode": "live",
                "agreed": True,
                "declined": False,
                "replies": [{"from": "catmog98931@gmail.com", "snippet": "Yes, I agree to 18:00"}],
            },
        )
        c2 = client.post(f"/api/actions/{rec_id}/confirm-rsvp", json={"force": False})
        assert c2.status_code == 200
        assert c2.json()["rescheduled"] is True
        assert c2.json()["execution_status"] == "executed"
        assert len(calendar_calls) == 1

