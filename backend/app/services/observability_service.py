"""Real-time observability metrics & live activity stream service.

Uses bounded in-memory buffers (no unbounded memory growth) and integrates with
DayShield's existing audit_service so every workflow event streams live over SSE.
"""

from __future__ import annotations

import asyncio
import hashlib
import math
import threading
import uuid
from collections import deque
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

MAX_REQUEST_RECORDS = 2000
MAX_ACTIVITY_EVENTS = 500
MAX_RECENT_ERRORS = 50

# Monitoring/static paths excluded from API RPM and latency calculations
EXCLUDED_METRIC_PREFIXES = (
    "/api/observability",
    "/observability",
    "/health",
    "/docs",
    "/redoc",
    "/openapi.json",
    "/favicon.ico",
)


@dataclass
class RequestMetric:
    """Single HTTP request measurement."""

    timestamp: datetime
    method: str
    path: str
    status_code: int
    duration_ms: float
    session_id: str
    is_api_traffic: bool
    error_detail: str | None = None


class ObservabilityHub:
    """Thread-safe bounded metrics store and SSE pub/sub hub."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._requests: deque[RequestMetric] = deque(maxlen=MAX_REQUEST_RECORDS)
        self._activities: deque[dict[str, Any]] = deque(maxlen=MAX_ACTIVITY_EVENTS)
        self._recent_errors: deque[dict[str, Any]] = deque(maxlen=MAX_RECENT_ERRORS)
        self._subscribers: set[asyncio.Queue[dict[str, Any]]] = set()

    @staticmethod
    def _utcnow() -> datetime:
        return datetime.now(timezone.utc)

    @staticmethod
    def derive_session_id(
        explicit_session: str | None,
        client_host: str | None,
        user_agent: str | None,
    ) -> str:
        """Derive a privacy-conscious session/device identifier without storing raw IP/UA."""
        if explicit_session and explicit_session.strip():
            return explicit_session.strip()[:64]
        raw = f"{client_host or 'unknown'}|{user_agent or 'unknown'}"
        return "anon_" + hashlib.sha256(raw.encode("utf-8")).hexdigest()[:12]

    @staticmethod
    def is_excluded_path(path: str) -> bool:
        """Return True if path is a monitoring/docs/static endpoint excluded from RPM."""
        return path == "/" or any(path.startswith(p) for p in EXCLUDED_METRIC_PREFIXES)

    def record_request(
        self,
        *,
        method: str,
        path: str,
        status_code: int,
        duration_ms: float,
        session_id: str,
        error_detail: str | None = None,
    ) -> None:
        """Record an HTTP request and emit an error activity if 4xx/5xx."""
        now = self._utcnow()
        is_api = not self.is_excluded_path(path)
        rec = RequestMetric(
            timestamp=now,
            method=method,
            path=path,
            status_code=status_code,
            duration_ms=round(duration_ms, 2),
            session_id=session_id,
            is_api_traffic=is_api,
            error_detail=error_detail,
        )
        with self._lock:
            self._requests.append(rec)
            if is_api and status_code >= 400:
                err_entry = {
                    "id": str(uuid.uuid4()),
                    "timestamp": now.isoformat(),
                    "method": method,
                    "endpoint": path,
                    "status_code": status_code,
                    "duration_ms": round(duration_ms, 2),
                    "detail": (error_detail or f"HTTP {status_code}")[:200],
                }
                self._recent_errors.appendleft(err_entry)

        if is_api and status_code >= 400:
            self.publish_activity(
                event_type="api_request_failed",
                actor="http_middleware",
                status="failed",
                description=f"{method} {path} returned HTTP {status_code}",
                duration_ms=round(duration_ms, 2),
                action_id=None,
                simulation_mode=False,
            )

    def publish_activity(
        self,
        *,
        event_type: str,
        actor: str,
        status: str,
        description: str,
        action_id: str | None = None,
        duration_ms: float | None = None,
        simulation_mode: bool = False,
        event_id: str | None = None,
    ) -> dict[str, Any]:
        """Store an activity event and push it to active SSE subscribers."""
        entry = {
            "event_id": event_id or str(uuid.uuid4()),
            "timestamp": self._utcnow().isoformat(),
            "event_type": event_type,
            "actor": actor,
            "action_id": action_id,
            "status": status,
            "description": description[:240],
            "duration_ms": duration_ms,
            "simulation_mode": simulation_mode,
        }
        with self._lock:
            self._activities.appendleft(entry)
            subscribers = list(self._subscribers)

        for q in subscribers:
            try:
                q.put_nowait({"type": "activity_event", "payload": entry})
            except asyncio.QueueFull:
                pass
        return entry

    def get_metrics(self, window_seconds: int = 60, session_window_seconds: int = 300) -> dict[str, Any]:
        """Compute aggregate real-time metrics from bounded request records."""
        now = self._utcnow()
        rpm_cutoff = now - timedelta(seconds=window_seconds)
        sess_cutoff = now - timedelta(seconds=session_window_seconds)

        with self._lock:
            reqs = list(self._requests)
            recent_errors = list(self._recent_errors)

        api_reqs = [r for r in reqs if r.is_api_traffic]
        monitoring_reqs = [r for r in reqs if not r.is_api_traffic]

        rpm_reqs = [r for r in api_reqs if r.timestamp >= rpm_cutoff]
        active_sessions = {r.session_id for r in api_reqs if r.timestamp >= sess_cutoff}

        total_api = len(api_reqs)
        err_4xx = sum(1 for r in api_reqs if 400 <= r.status_code < 500)
        err_5xx = sum(1 for r in api_reqs if r.status_code >= 500)
        total_err = err_4xx + err_5xx
        error_rate = round((total_err / total_api) * 100, 2) if total_api else 0.0

        durations = sorted(r.duration_ms for r in api_reqs)
        avg_lat = round(sum(durations) / len(durations), 2) if durations else 0.0
        if len(durations) >= 2:
            p95_idx = min(len(durations) - 1, math.ceil(0.95 * len(durations)) - 1)
            p95_lat = round(durations[p95_idx], 2)
        else:
            p95_lat = avg_lat

        # Trend points (last 20 API requests)
        trend = [
            {
                "timestamp": r.timestamp.isoformat(),
                "path": r.path,
                "status_code": r.status_code,
                "duration_ms": r.duration_ms,
            }
            for r in api_reqs[-20:]
        ]

        return {
            "timestamp": now.isoformat(),
            "window_seconds": window_seconds,
            "requests_per_minute": len(rpm_reqs),
            "total_api_requests": total_api,
            "monitoring_requests_excluded": len(monitoring_reqs),
            "errors": {
                "4xx": err_4xx,
                "5xx": err_5xx,
                "total": total_err,
                "error_rate_percent": error_rate,
                "recent": recent_errors[:15],
            },
            "latency": {
                "avg_ms": avg_lat,
                "p95_ms": p95_lat,
                "sample_count": len(durations),
                "trend": trend,
            },
            "active_sessions": {
                "count": len(active_sessions),
                "window_seconds": session_window_seconds,
                "measurement_type": "actual_tracked_sessions",
            },
        }

    def get_events(self, limit: int = 50) -> list[dict[str, Any]]:
        """Return most recent activity events."""
        with self._lock:
            return list(self._activities)[:limit]

    def subscribe(self) -> asyncio.Queue[dict[str, Any]]:
        """Register an SSE subscriber queue."""
        q: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=100)
        with self._lock:
            self._subscribers.add(q)
        return q

    def unsubscribe(self, q: asyncio.Queue[dict[str, Any]]) -> None:
        """Remove an SSE subscriber queue."""
        with self._lock:
            self._subscribers.discard(q)

    def reset_for_tests(self) -> None:
        """Clear in-memory buffers (used in deterministic unit tests)."""
        with self._lock:
            self._requests.clear()
            self._activities.clear()
            self._recent_errors.clear()


observability_hub = ObservabilityHub()
