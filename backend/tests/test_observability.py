"""Automated tests for DayShield Real-Time Observability backend & HTML dashboard."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.agents.workflow import run_analysis_workflow
from app.main import app
from app.services.observability_service import observability_hub
from tests.test_phase1_workflow import MockDayShieldLlm


def test_observability_request_counting_errors_latency_and_sessions():
    """Verify RPM, 4xx/5xx error counting, latency p95/avg, and active session tracking."""
    observability_hub.reset_for_tests()

    with TestClient(app) as client:
        # Monitoring endpoints must be excluded from RPM
        assert client.get("/health").status_code == 200
        assert client.get("/api/observability/metrics").json()["requests_per_minute"] == 0

        # 2 successful API requests from 2 distinct sessions
        r1 = client.get("/api/calendar/today", headers={"X-DayShield-Session": "sess_a"})
        r2 = client.get("/api/integrations/status", headers={"X-DayShield-Session": "sess_b"})
        assert r1.status_code == 200
        assert r2.status_code == 200

        # 1 controlled 404 error
        r_err = client.get("/api/analysis/does-not-exist", headers={"X-DayShield-Session": "sess_a"})
        assert r_err.status_code == 404

        metrics = client.get("/api/observability/metrics").json()
        assert metrics["requests_per_minute"] == 3
        assert metrics["total_api_requests"] == 3
        assert metrics["errors"]["4xx"] == 1
        assert metrics["errors"]["5xx"] == 0
        assert metrics["errors"]["total"] == 1
        assert metrics["errors"]["error_rate_percent"] > 0
        assert metrics["latency"]["sample_count"] == 3
        assert metrics["latency"]["avg_ms"] >= 0
        assert metrics["latency"]["p95_ms"] >= 0
        assert metrics["active_sessions"]["count"] == 2
        assert metrics["active_sessions"]["measurement_type"] == "actual_tracked_sessions"


def test_observability_records_simulation_approval_and_execution_events(monkeypatch):
    """Verify simulation, validation, approval, and execution emit live activity events."""
    observability_hub.reset_for_tests()
    mock_llm = MockDayShieldLlm(call_log=[])

    async def _mock_run(request, analysis_id=None, event_callback=None):
        return await run_analysis_workflow(
            request,
            analysis_id=analysis_id,
            model=mock_llm,
            event_callback=event_callback,
        )

    monkeypatch.setattr("app.api.routes.simulation.run_analysis_workflow", _mock_run)

    with TestClient(app) as client:
        sim_resp = client.post("/api/simulation/run", json={"scenario": "scenario_a"})
        assert sim_resp.status_code == 200
        aid = sim_resp.json()["analysis_id"]

        rec_resp = client.get(f"/api/recovery/{aid}")
        action_id = rec_resp.json()["actions"][0]["id"]

        app_resp = client.post(f"/api/approval/{action_id}/approve")
        token = app_resp.json()["approval_token"]

        exec_resp = client.post(
            "/api/actions/execute-approved",
            json={"action_id": action_id, "approval_token": token},
        )
        assert exec_resp.status_code == 200

        events = client.get("/api/observability/events?limit=50").json()["events"]
        event_types = {e["event_type"] for e in events}
        assert "simulation_started" in event_types
        assert "simulation_completed" in event_types
        assert "action_validated" in event_types
        assert "action_approved" in event_types
        assert "action_executed" in event_types


def test_observability_html_dashboard_served():
    """Verify GET /observability serves the standalone DayShield Observability HTML page."""
    with TestClient(app) as client:
        resp = client.get("/observability")
        assert resp.status_code == 200
        assert "DayShield Observability" in resp.text
        assert "/api/observability/stream" in resp.text
