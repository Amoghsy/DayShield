"""Audit logging service backed by SQLite."""

from __future__ import annotations

from typing import Any
from sqlalchemy.orm import Session

from app.database.models import AuditLog
from app.services.observability_service import observability_hub


def record_audit(
    db: Session,
    *,
    analysis_id: str,
    actor: str,
    event_type: str,
    simulation_mode: bool,
    details: dict[str, Any] | None = None,
) -> AuditLog:
    """Append an immutable audit log entry to the database and publish to live observability."""
    entry = AuditLog(
        analysis_id=analysis_id,
        actor=actor,
        event_type=event_type,
        simulation_mode=simulation_mode,
        details=details or {},
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)

    status_val = "failed" if "rejected" in event_type or "fail" in event_type else "success"
    action_id = (details or {}).get("action_record_id") or (details or {}).get("option_id")
    observability_hub.publish_activity(
        event_id=entry.id,
        event_type=event_type,
        actor=actor,
        status=status_val,
        description=f"{actor}: {event_type}" + (f" ({action_id})" if action_id else ""),
        action_id=str(action_id) if action_id else None,
        simulation_mode=simulation_mode,
    )
    return entry


def get_audit_trail(db: Session, analysis_id: str) -> list[AuditLog]:
    """Return chronological audit logs for an analysis."""
    return (
        db.query(AuditLog)
        .filter(AuditLog.analysis_id == analysis_id)
        .order_by(AuditLog.created_at.asc())
        .all()
    )
