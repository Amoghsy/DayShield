"""Full-day multi-event schedule, journey, disruption, and approval-gated recovery routes."""

from __future__ import annotations

import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.schemas.full_day import (
    DayEvent,
    DisruptionInput,
    FullDayItineraryRequest,
    FullDayItineraryResponse,
    PlanApprovalRequest,
    PlanExecuteRequest,
)
from app.database.database import get_db
from app.database.models import FullDaySchedule, WhatsAppNotification
from app.integrations.google_calendar import GoogleCalendarClient
from app.integrations.whatsapp_client import WhatsAppClient
from app.services.audit_service import get_audit_trail, record_audit
from app.services.full_day_planner import (
    apply_disruption_idempotently,
    compute_journeys,
    evaluate_timeline,
    generate_recovery_options,
    unify_and_sort_events,
)

router = APIRouter(prefix="/api/schedule", tags=["Full-Day Schedule & Recovery"])


def _get_or_create_day(db: Session, schedule_date: str) -> FullDaySchedule:
    row = (
        db.query(FullDaySchedule)
        .filter(FullDaySchedule.schedule_date == schedule_date)
        .first()
    )
    if row is None:
        row = FullDaySchedule(
            id=str(uuid.uuid4()),
            schedule_date=schedule_date,
            timezone="Asia/Kolkata",
            original_snapshot=[],
            current_events=[],
            journeys=[],
            disruptions=[],
            recovery_options=[],
        )
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


@router.get("/{schedule_date}", summary="Retrieve complete schedule for a date")
async def get_schedule_for_date(
    schedule_date: str,
    db: Session = Depends(get_db),
) -> dict:
    """Return unified events, journeys, disruptions, and recovery options for `schedule_date`."""
    row = _get_or_create_day(db, schedule_date)
    return {
        "itinerary_id": row.id,
        "schedule_date": row.schedule_date,
        "timezone": row.timezone,
        "events": row.current_events,
        "original_snapshot": row.original_snapshot,
        "journeys": row.journeys,
        "disruptions": row.disruptions,
        "recovery_options": row.recovery_options,
        "approval_status": row.approval_status,
        "execution_status": row.execution_status,
    }


@router.post("/{schedule_date}/events", summary="Add or update an event on a date")
async def upsert_event(
    schedule_date: str,
    event: DayEvent,
    db: Session = Depends(get_db),
) -> dict:
    """Add or update an event in the unified daily schedule (deduplicated)."""
    row = _get_or_create_day(db, schedule_date)
    existing = [DayEvent.model_validate(e) for e in (row.current_events or [])]
    filtered = [e for e in existing if e.event_id != event.event_id]
    filtered.append(event)
    unified = unify_and_sort_events(filtered, default_tz=row.timezone)
    dumped = [e.model_dump() for e in unified]
    row.current_events = dumped
    if not row.original_snapshot:
        row.original_snapshot = dumped
    db.commit()
    return {"schedule_date": schedule_date, "event_count": len(dumped), "events": dumped}


@router.delete("/{schedule_date}/events/{event_id}", summary="Remove an event from a date")
async def delete_event(
    schedule_date: str,
    event_id: str,
    db: Session = Depends(get_db),
) -> dict:
    """Remove an event by ID from the daily schedule."""
    row = _get_or_create_day(db, schedule_date)
    existing = [DayEvent.model_validate(e) for e in (row.current_events or [])]
    remaining = [e for e in existing if e.event_id != event_id]
    if len(remaining) == len(existing):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    row.current_events = [e.model_dump() for e in remaining]
    db.commit()
    return {"schedule_date": schedule_date, "removed": event_id, "event_count": len(remaining)}


@router.post(
    "/{schedule_date}/itinerary",
    response_model=FullDayItineraryResponse,
    summary="Generate complete full-day itinerary, consecutive journeys, and risk analysis",
)
async def generate_full_day_itinerary(
    schedule_date: str,
    body: FullDayItineraryRequest,
    db: Session = Depends(get_db),
) -> FullDayItineraryResponse:
    """Evaluate all events, consecutive journeys, overlaps, and recovery options."""
    row = _get_or_create_day(db, schedule_date)
    combined = [DayEvent.model_validate(e) for e in (row.current_events or [])]
    combined.extend(body.manual_events)

    unified = unify_and_sort_events(combined, default_tz=row.timezone)
    if not row.original_snapshot and unified:
        row.original_snapshot = [e.model_dump() for e in unified]

    disruptions = [DisruptionInput.model_validate(d) for d in (row.disruptions or [])]
    journeys = await compute_journeys(unified, body.current_location, disruptions)
    evaluated, conflicts = evaluate_timeline(unified, journeys, disruptions)
    options, rec_id = generate_recovery_options(evaluated, journeys, disruptions)

    row.current_events = [e.model_dump() for e in evaluated]
    row.journeys = [j.model_dump() for j in journeys]
    row.recovery_options = [o.model_dump() for o in options]
    row.selected_option_id = rec_id
    db.commit()

    record_audit(
        db,
        analysis_id=row.id,
        actor="full_day_planner",
        event_type="itinerary_generated",
        simulation_mode=False,
        details={"schedule_date": schedule_date, "events": len(evaluated), "conflicts": len(conflicts)},
    )

    return FullDayItineraryResponse(
        itinerary_id=row.id,
        schedule_date=schedule_date,
        timezone=row.timezone,
        current_location=body.current_location,
        events=evaluated,
        journeys=journeys,
        disruptions=disruptions,
        conflicts=conflicts,
        recovery_options=options,
        recommended_option_id=rec_id,
        approval_status=row.approval_status,  # type: ignore[arg-type]
        execution_status=row.execution_status,  # type: ignore[arg-type]
        original_snapshot=[DayEvent.model_validate(e) for e in (row.original_snapshot or [])],
    )


@router.post(
    "/{schedule_date}/disruptions",
    response_model=FullDayItineraryResponse,
    summary="Submit or resolve a disruption and recalculate affected events",
)
async def submit_disruption(
    schedule_date: str,
    disruption: DisruptionInput,
    db: Session = Depends(get_db),
) -> FullDayItineraryResponse:
    """Idempotently apply (or resolve) a disruption and recompute the entire day."""
    row = _get_or_create_day(db, schedule_date)
    events = [DayEvent.model_validate(e) for e in (row.current_events or [])]
    existing_d = [DisruptionInput.model_validate(d) for d in (row.disruptions or [])]
    updated_d = apply_disruption_idempotently(existing_d, disruption)

    journeys = await compute_journeys(events, None, updated_d)
    evaluated, conflicts = evaluate_timeline(events, journeys, updated_d)
    options, rec_id = generate_recovery_options(evaluated, journeys, updated_d)

    row.disruptions = [d.model_dump() for d in updated_d]
    row.current_events = [e.model_dump() for e in evaluated]
    row.journeys = [j.model_dump() for j in journeys]
    row.recovery_options = [o.model_dump() for o in options]
    row.selected_option_id = rec_id
    row.approval_status = "pending"
    db.commit()

    record_audit(
        db,
        analysis_id=row.id,
        actor="disruption_engine",
        event_type="disruption_resolved" if disruption.resolved else "disruption_applied",
        simulation_mode=False,
        details=disruption.model_dump(),
    )

    return FullDayItineraryResponse(
        itinerary_id=row.id,
        schedule_date=schedule_date,
        timezone=row.timezone,
        events=evaluated,
        journeys=journeys,
        disruptions=updated_d,
        conflicts=conflicts,
        recovery_options=options,
        recommended_option_id=rec_id,
        approval_status="pending",
        execution_status=row.execution_status,  # type: ignore[arg-type]
        original_snapshot=[DayEvent.model_validate(e) for e in (row.original_snapshot or [])],
    )


@router.post("/{schedule_date}/approve", summary="Approve or reject a full-day recovery plan")
async def approve_or_reject_plan(
    schedule_date: str,
    body: PlanApprovalRequest,
    db: Session = Depends(get_db),
) -> dict:
    """Record explicit user approval or rejection without auto-executing."""
    row = _get_or_create_day(db, schedule_date)
    row.approval_status = body.decision
    row.selected_option_id = body.option_id
    db.commit()

    record_audit(
        db,
        analysis_id=row.id,
        actor="user",
        event_type=f"plan_{body.decision}",
        simulation_mode=False,
        details={"option_id": body.option_id, "reason": body.reason},
    )
    return {
        "itinerary_id": row.id,
        "schedule_date": schedule_date,
        "approval_status": row.approval_status,
        "selected_option_id": row.selected_option_id,
    }


@router.post("/{schedule_date}/execute", summary="Execute an approved full-day recovery plan")
async def execute_approved_plan(
    schedule_date: str,
    body: PlanExecuteRequest,
    db: Session = Depends(get_db),
) -> dict:
    """Execute approved calendar reschedules and optional WhatsApp notification."""
    row = _get_or_create_day(db, schedule_date)
    if row.approval_status != "approved":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Plan is not approved (status={row.approval_status}).",
        )

    options = row.recovery_options or []
    chosen = next((o for o in options if o.get("option_id") == body.option_id), None)
    if chosen is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recovery option not found.")

    cal_client = GoogleCalendarClient()
    results = []
    any_failed = False

    for move in chosen.get("moved_events", []):
        try:
            res = cal_client.reschedule_event(
                event_id=move["event_id"],
                new_start_iso=move["proposed_start"],
                new_end_iso=move["proposed_end"],
            )
            results.append({"event_id": move["event_id"], "ok": True, "result": res})
        except Exception as exc:
            any_failed = True
            results.append({"event_id": move["event_id"], "ok": False, "error": str(exc)})

    wa_result = None
    if body.notify_whatsapp_to:
        wa = WhatsAppClient()
        msg = wa.format_disruption_summary(
            schedule_date=schedule_date,
            affected_titles=[m["title"] for m in chosen.get("moved_events", [])],
            disruption_reason=chosen.get("trade_offs", "Schedule disruption"),
            recommended_action=chosen.get("label", "Recovery plan executed"),
        )
        wa_result = await wa.send_message(body.notify_whatsapp_to, msg)
        db.add(
            WhatsAppNotification(
                itinerary_id=row.id,
                recipient=body.notify_whatsapp_to,
                message_body=msg,
                approval_status="approved",
                delivery_status=wa_result.get("delivery_status", "failed"),
                provider_response=wa_result,
            )
        )
        if not wa_result.get("ok"):
            any_failed = True

    row.execution_status = "partial_failure" if any_failed else "executed"
    db.commit()

    record_audit(
        db,
        analysis_id=row.id,
        actor="executor",
        event_type="plan_executed",
        simulation_mode=False,
        details={"execution_status": row.execution_status, "calendar_results": results, "whatsapp": wa_result},
    )
    return {
        "itinerary_id": row.id,
        "execution_status": row.execution_status,
        "calendar_results": results,
        "whatsapp_result": wa_result,
    }


@router.get("/{schedule_date}/history", summary="Retrieve recovery history and audit records")
async def get_schedule_history(
    schedule_date: str,
    db: Session = Depends(get_db),
) -> dict:
    """Return audit records for a given schedule date."""
    row = _get_or_create_day(db, schedule_date)
    logs = get_audit_trail(db, row.id)
    return {
        "itinerary_id": row.id,
        "schedule_date": schedule_date,
        "audit_logs": [
            {
                "id": l.id,
                "actor": l.actor,
                "event_type": l.event_type,
                "details": l.details,
                "created_at": l.created_at.isoformat(),
            }
            for l in logs
        ],
    }
