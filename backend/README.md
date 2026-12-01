# DayShield Backend

Approval-first, multi-agent schedule recovery backend built with **FastAPI**, **Google ADK (`google.adk.Workflow`)**, **FastMCP**, **SQLite/SQLAlchemy**, **OSRM**, **Open-Meteo**, and **Google Calendar / Gmail Drafts**.

## Architecture

```
START
  |---> commute_agent  (OSRM + Open-Meteo / Simulation) ---|
  |---> schedule_agent (Google Calendar / Sample)        --|--> JoinNode --> impact_merge --> priority_agent --> recovery_agent
                                                                                                                  |
                                                                                                                  v
                                                                                                     Deterministic Validator
                                                                                                                  |
                                                                                                                  v
                                                                                                       User Approval Gate (HMAC)
                                                                                                                  |
                                                                                                                  v
                                                                                                      Action Executor & Audit Log
```

## Quick Start

1. **Create and activate a virtual environment (recommended):**
   ```powershell
   cd backend
   python -m venv .venv
   .venv\Scripts\activate
   pip install -r requirements.txt
   ```

2. **Configure environment variables:**
   ```powershell
   copy .env.example .env
   ```
   Set `GEMINI_API_KEY` (from Google AI Studio) to run live Gemini 2.5 Flash reasoning. Leave Google OAuth blank to demo safely in simulation/sample mode.

3. **Run the FastAPI server:**
   ```powershell
   uvicorn app.main:app --reload
   ```
   - Swagger UI: `http://localhost:8000/docs`
   - Health check: `http://localhost:8000/health`

4. **Run the standalone FastMCP tools server (optional):**
   ```powershell
   python -m app.mcp_servers.server
   ```

## Free Google OAuth 2.0 Setup (No Billing Required)

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create a free project (no billing account needed).
2. Enable **Google Calendar API** and **Gmail API**.
3. Configure the **OAuth consent screen** (External, add your email as a Test User).
4. Create **OAuth 2.0 Client ID** (Web application) with redirect URI:
   `http://localhost:8000/api/integrations/google/callback`
5. Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to `.env`.
6. DayShield requests only `calendar.readonly` and `gmail.compose` (draft creation only — automatic sending is disabled).

## Simulation Demo Scenarios

- `POST /api/simulation/run` with `{"scenario": "scenario_a"}` — 9:00 AM meeting with a 25-minute simulated commute delay.
- `POST /api/simulation/run` with `{"scenario": "scenario_b"}` — Flexible internal meeting recommended for rescheduling.
- `POST /api/simulation/run` with `{"scenario": "scenario_c"}` — Rainy weather context without falsely claiming rain proves traffic.

## Running Tests

```powershell
cd backend
pytest -v
```

## Real-Time Observability Dashboard

- **URL:** `http://localhost:8000/observability` ([observability.html](app/static/observability.html))
- **Endpoints:**
  - `GET /api/observability/metrics` — Requests/min (60s rolling window, excluding `/api/observability/*`, `/health`, `/docs`), `4xx`/`5xx` error counts & rate %, `avg_ms` and `p95_ms` latency, and unique active sessions (5-minute rolling window via `X-DayShield-Session` or hashed client fingerprint).
  - `GET /api/observability/events` — Recent activity feed (simulation, validation, approval, rejection, execution, and API failures).
  - `GET /api/observability/stream` — Server-Sent Events (SSE) stream with automatic frontend reconnection and 3s polling fallback.
- **5-Action Judging Demo:** Click **Run 5-Action Judge Demo** on `/observability` (runs Calendar -> Simulation -> Recovery -> Approve -> Execute) and **Trigger Test 404 Error** to verify live error monitoring.
- **Limitations:** Telemetry buffers are bounded in memory (`2000` requests, `500` activity events) and reset on server restart, while durable audit records remain in SQLite (`audit_logs`).

## CI/CD Pipeline (GitHub Actions + Render)

- **Workflow:** [.github/workflows/ci-cd.yml](../.github/workflows/ci-cd.yml)
- **Render Blueprint:** [render.yaml](../render.yaml) (free tier, auto-deploys from `main`).
- **How it works:**
  1. Every `git push` or PR to `main` runs `pytest -v` in `backend/` on `ubuntu-latest` (Python 3.12).
  2. On a push to `main`, if all tests pass, the `deploy` job triggers `RENDER_DEPLOY_HOOK_URL` to deploy the updated backend live.
- **One-time Render setup:**
  1. Connect your GitHub repo on [Render](https://render.com/) using **New → Blueprint** (picks up `render.yaml`, free plan).
  2. Add `GEMINI_API_KEY` (and optional Google OAuth vars) in Render's Environment tab.
  3. Copy your Render **Deploy Hook URL** (Settings → Deploy Hook) into GitHub Repo → **Settings → Secrets and variables → Actions → New repository secret** as `RENDER_DEPLOY_HOOK_URL`.
