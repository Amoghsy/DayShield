# DayShield

**Detected Project Type:** AI/ML & Multi-Agent System, Web Application, Developer Tool (Git CLI & Hooks)

DayShield is a headless AI/ML and Multi-Agent System web application, built with FastAPI, Uvicorn, Google ADK, and Google GenAI, also serving as a Developer Tool with Git CLI & hooks capabilities. Its API orchestrates specialized agents, including commute, priority, recovery, and schedule agents, which manage diverse operations across modules such as actions, analysis, calendar, integrations, observability, and simulation. The system further provides a CLI tool and utilizes CI, while leveraging FastMCP for multi-channel communication capabilities across calendar, email, routing, and weather.

## AI Agents & Deterministic Safety

- **Model:** Configurable Gemini model (`GEMINI_MODEL`, default `gemini-2.5-flash`) with automatic retry & simulation fallback.
- **Agents:** `commute_agent`, `priority_agent`, `recovery_agent`, `schedule_agent` orchestrated via `google.adk.Workflow`.
- **MCP Tools:** `calendar`, `email`, `routing`, `weather` via FastMCP.
- **Evaluation & Safety:** Deterministic 0–100 priority scoring, pre-approval validation rules, and single-use HMAC-SHA256 approval tokens.

## Web Application & API

- **Backend Stack:** fastapi, uvicorn[standard], google-adk, google-genai, pydantic, pydantic-settings, httpx, sqlalchemy, fastmcp, mcp
- **API Modules:** `actions`, `agents`, `analysis`, `approval`, `assistant`, `calendar`, `chatbot`, `integrations`, `location`, `observability`, `preferences`, `simulation`, `weather`
- **Interactive Consoles:** Test Console (`/`), Swagger UI (`/docs`), and Real-Time SSE Observability (`/observability`).

### Quick Start (Backend)
```powershell
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload
```

## Developer Tool: wHACKiest Commit Assistant

Located in `wHackiestCommitAssistant/` — an interactive Git `pre-commit` + `prepare-commit-msg` hook that classifies staged changes into the 9 wHACKiest categories (`whack`, `unbreak`, `polish`, `brainwave`, `experiment`, `blueprint`, `scribble`, `tune`, `checkpoint`).

```powershell
cd wHackiestCommitAssistant
.\scripts\install.ps1 -Repo ..
pytest -v
```

## CI/CD & Automation

- **Test & Deploy:** `.github/workflows/ci-cd.yml` runs `pytest -v` on every push/PR to `main` and triggers Render deployment.
- **Auto-README:** `.github/workflows/auto-readme.yml` inspects repository changes and keeps this README synchronized.

## Testing

```powershell
cd backend && pytest -v
cd wHackiestCommitAssistant && pytest -v
```

<!-- DAYSHIELD_CUSTOM_START -->
Add custom project notes here — preserved automatically by the Auto-README workflow.
<!-- DAYSHIELD_CUSTOM_END -->
