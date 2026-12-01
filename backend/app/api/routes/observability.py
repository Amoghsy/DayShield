"""Real-time observability REST and Server-Sent Events (SSE) endpoints."""

from __future__ import annotations

import asyncio
import json
from collections.abc import AsyncGenerator

from fastapi import APIRouter, Query
from fastapi.responses import StreamingResponse

from app.services.observability_service import observability_hub

router = APIRouter(prefix="/api/observability", tags=["Observability"])


@router.get("/metrics", summary="Get real-time aggregate backend metrics")
async def get_observability_metrics(
    window_seconds: int = Query(default=60, ge=10, le=3600),
) -> dict:
    """Return RPM, 4xx/5xx error rates, avg/p95 latency, and active sessions."""
    return observability_hub.get_metrics(window_seconds=window_seconds)


@router.get("/events", summary="Get recent live activity events")
async def get_observability_events(
    limit: int = Query(default=50, ge=1, le=200),
) -> dict:
    """Return recent DayShield workflow, approval, simulation, and error events."""
    events = observability_hub.get_events(limit=limit)
    return {"count": len(events), "events": events}


@router.get("/stream", summary="Stream live observability metrics & activity via SSE")
async def stream_observability() -> StreamingResponse:
    """Server-Sent Events stream emitting metrics snapshots and live activity events."""

    async def event_generator() -> AsyncGenerator[str, None]:
        q = observability_hub.subscribe()
        try:
            # Initial snapshot
            init_metrics = observability_hub.get_metrics()
            yield f"event: metrics_update\ndata: {json.dumps(init_metrics)}\n\n"

            while True:
                try:
                    msg = await asyncio.wait_for(q.get(), timeout=2.5)
                    if msg["type"] == "activity_event":
                        yield f"event: activity_event\ndata: {json.dumps(msg['payload'])}\n\n"
                    metrics = observability_hub.get_metrics()
                    yield f"event: metrics_update\ndata: {json.dumps(metrics)}\n\n"
                except asyncio.TimeoutError:
                    # Periodic heartbeat + fresh metrics snapshot
                    metrics = observability_hub.get_metrics()
                    yield f"event: metrics_update\ndata: {json.dumps(metrics)}\n\n"
        except asyncio.CancelledError:
            pass
        finally:
            observability_hub.unsubscribe(q)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
