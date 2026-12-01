"""FastAPI application entrypoint for DayShield backend."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
import time

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from app.api.routes.actions import router as actions_router
from app.api.routes.agents import router as agents_router
from app.api.routes.analysis import router as analysis_router
from app.api.routes.approval import router as approval_router
from app.api.routes.assistant import router as assistant_router
from app.api.routes.calendar import router as calendar_router
from app.api.routes.chatbot import router as chatbot_router
from app.api.routes.integrations import router as integrations_router
from app.api.routes.location import router as location_router
from app.api.routes.observability import router as observability_router
from app.api.routes.preferences import router as preferences_router
from app.api.routes.simulation import router as simulation_router
from app.api.routes.weather import router as weather_router
from app.config import get_settings
from app.database.database import init_db
from app.services.observability_service import observability_hub

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize SQLite tables on application startup."""
    init_db()
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "Approval-first, multi-agent schedule recovery backend powered by Google ADK."
    ),
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def observability_middleware(request: Request, call_next):
    """Measure request latency, status codes, and active sessions for real-time observability."""
    start = time.perf_counter()
    session_id = observability_hub.derive_session_id(
        request.headers.get("X-DayShield-Session") or request.cookies.get("dayshield_session"),
        request.client.host if request.client else None,
        request.headers.get("User-Agent"),
    )
    status_code = 500
    err_detail: str | None = None
    try:
        response = await call_next(request)
        status_code = response.status_code
        return response
    except Exception as exc:
        err_detail = str(exc)
        raise
    finally:
        duration_ms = (time.perf_counter() - start) * 1000.0
        observability_hub.record_request(
            method=request.method,
            path=request.url.path,
            status_code=status_code,
            duration_ms=duration_ms,
            session_id=session_id,
            error_detail=err_detail,
        )


app.include_router(analysis_router)
app.include_router(agents_router)
app.include_router(approval_router)
app.include_router(actions_router)
app.include_router(assistant_router)
app.include_router(calendar_router)
app.include_router(chatbot_router)
app.include_router(integrations_router)
app.include_router(location_router)
app.include_router(observability_router)
app.include_router(preferences_router)
app.include_router(simulation_router)
app.include_router(weather_router)


TEST_UI_PATH = Path(__file__).resolve().parent / "static" / "test_ui.html"
OBSERVABILITY_UI_PATH = Path(__file__).resolve().parent / "static" / "observability.html"


@app.get("/", include_in_schema=False)
async def test_console() -> FileResponse:
    """Serve the built-in HTML test console for easy hackathon testing."""
    return FileResponse(TEST_UI_PATH)


@app.get("/observability", include_in_schema=False)
async def observability_dashboard() -> FileResponse:
    """Serve the separate real-time DayShield Observability Dashboard."""
    return FileResponse(OBSERVABILITY_UI_PATH)


@app.get("/health", tags=["Health"])
async def health_check() -> dict:
    """Health check endpoint."""
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "simulation_mode": settings.simulation_mode,
        "model": settings.gemini_model,
    }
