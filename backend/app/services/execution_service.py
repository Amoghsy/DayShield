"""Approval-controlled action executor.

Never executes an action without:
1. Validating the one-time HMAC approval token (signature, expiry, parameter hash, unused).
2. Revalidating the action deterministically immediately before execution.
3. Preventing duplicate execution.
"""

from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.api.schemas.analysis import (
    CommuteAssessment,
    PriorityAssessment,
    ProposedRecoveryAction,
    ScheduleAssessment,
)
from app.database.models import Analysis, ApprovalRecord, RecoveryAction
from app.integrations.gmail_client import GmailDraftClient
from app.integrations.google_calendar import GoogleCalendarClient
from app.integrations.whatsapp_client import WhatsAppClient
from app.services.audit_service import record_audit
from app.services.validation_service import validate_action
from app.utils.security import hash_token, verify_approval_token


async def execute_approved_action(
    db: Session,
    *,
    action_record_id: str,
    approval_token: str,
) -> dict:
    """Verify approval token, revalidate deterministically, and execute the approved action."""
    action = db.query(RecoveryAction).filter(RecoveryAction.id == action_record_id).first()
    if action is None:
        raise ValueError(f"Recovery action '{action_record_id}' not found.")

    if action.approval_status != "approved":
        raise PermissionError(
            f"Action '{action_record_id}' is not approved (status={action.approval_status})."
        )

    if action.execution_status == "executed":
        raise PermissionError(f"Action '{action_record_id}' was already executed.")

    # Verify cryptographic token binding & expiry
    ok, msg = verify_approval_token(
        raw_token=approval_token,
        expected_action_record_id=action.id,
        expected_parameters=action.parameters or {},
    )
    if not ok:
        raise PermissionError(msg)

    # Verify token exists in DB and has not been consumed
    tok_hash = hash_token(approval_token)
    approval_rec = (
        db.query(ApprovalRecord)
        .filter(
            ApprovalRecord.action_record_id == action.id,
            ApprovalRecord.token_hash == tok_hash,
            ApprovalRecord.decision == "approved",
        )
        .first()
    )
    if approval_rec is None:
        raise PermissionError("Approval token record not found.")
    if approval_rec.consumed:
        raise PermissionError("Approval token has already been used.")

    # Revalidate deterministically immediately before execution
    analysis = db.query(Analysis).filter(Analysis.id == action.analysis_id).first()
    sim_mode = analysis.simulation_mode if analysis else True
    commute = (
        CommuteAssessment.model_validate(analysis.commute_assessment)
        if analysis and analysis.commute_assessment
        else None
    )
    schedule = (
        ScheduleAssessment.model_validate(analysis.schedule_assessment)
        if analysis and analysis.schedule_assessment
        else None
    )
    priority = (
        PriorityAssessment.model_validate(analysis.priority_assessment)
        if analysis and analysis.priority_assessment
        else None
    )

    proposed = ProposedRecoveryAction(
        action_id=action.action_id,
        action_type=action.action_type,  # type: ignore[arg-type]
        event_id=action.event_id,
        description=action.description,
        reason=action.reason,
        parameters=action.parameters or {},
        requires_approval=True,
    )
    revalidation = validate_action(proposed, commute, schedule, priority)
    if not revalidation.valid:
        raise PermissionError(f"Pre-execution revalidation failed: {revalidation.reason}")

    # Consume token BEFORE external call to prevent race/duplicate execution
    approval_rec.consumed = True
    approval_rec.consumed_at = datetime.now(timezone.utc)

    params = action.parameters or {}
    if action.action_type == "create_email_draft":
        result = GmailDraftClient().create_draft(
            recipient=str(params.get("recipient", "")),
            subject=str(params.get("subject", "Commute Delay Notice")),
            body=str(params.get("body", action.description)),
        )
    elif action.action_type == "send_email":
        result = GmailDraftClient().send_email(
            recipient=str(params.get("recipient", "")),
            subject=str(params.get("subject", "Commute Delay Notice")),
            body=str(params.get("body", action.description)),
        )
    elif action.action_type == "send_whatsapp":
        result = await WhatsAppClient().send_message(
            recipient=str(params.get("recipient", "")),
            message_body=str(params.get("body", action.description)),
        )
    elif action.action_type == "reschedule_event":
        ev_match = next(
            (e for e in schedule.impacted_events if e.event_id == action.event_id),
            None,
        )
        raw_rec = str(params.get("recipient", "")).strip()
        rec_list: list[str] = [r.strip() for r in raw_rec.split(",") if r.strip()]
        if ev_match:
            for em in (ev_match.attendees or []):
                if em and em not in rec_list:
                    rec_list.append(em)

        ev_title = ev_match.title if ev_match else "Meeting"
        new_start = str(params.get("new_start_time", ""))
        new_end = str(params.get("new_end_time", ""))

        # If there are other attendees and RSVP hasn't been confirmed yet,
        # ask attendees for RSVP first instead of immediately moving the event.
        if rec_list and not params.get("rsvp_confirmed"):
            rsvp_email = GmailDraftClient().send_email(
                recipient=", ".join(rec_list),
                subject=f"Reschedule Request (RSVP): {ev_title} -> {new_start}-{new_end}",
                body=(
                    f"Hi,\n\n"
                    f"Due to commute/schedule adjustments, would you agree to reschedule "
                    f"'{ev_title}' to {new_start} - {new_end}?\n\n"
                    f"Please reply 'YES' or 'AGREE' to confirm, and we will update the calendar invite.\n\n"
                    f"Sent via DayShield (awaiting attendee RSVP)."
                ),
            )
            result = {
                "ok": True,
                "mode": rsvp_email.get("mode", "simulated"),
                "status": "awaiting_rsvp",
                "attendees": rec_list,
                "proposed_start": new_start,
                "proposed_end": new_end,
                "rsvp_email": rsvp_email,
                "message": (
                    f"RSVP request sent to {', '.join(rec_list)}. "
                    "Waiting for attendees to agree before rescheduling the calendar event."
                ),
            }
            action.execution_status = "awaiting_rsvp"
            action.execution_result = result
            db.commit()
            record_audit(
                db,
                analysis_id=action.analysis_id,
                actor="executor",
                event_type="reschedule_rsvp_requested",
                simulation_mode=sim_mode,
                details={
                    "action_record_id": action.id,
                    "action_type": action.action_type,
                    "result": result,
                },
            )
            return {
                "ok": True,
                "action_record_id": action.id,
                "action_type": action.action_type,
                "execution_status": action.execution_status,
                "result": result,
            }

        result = GoogleCalendarClient().reschedule_event(
            event_id=str(action.event_id or ""),
            new_start_iso=new_start,
            new_end_iso=new_end,
        )
        if result.get("ok") and result.get("mode") == "live":
            for em in (result.get("attendees") or []):
                if em and em not in rec_list:
                    rec_list.append(em)
            if rec_list:
                email_res = GmailDraftClient().send_email(
                    recipient=", ".join(rec_list),
                    subject=f"Meeting Rescheduled: {ev_title}",
                    body=(
                        f"Hi,\n\n"
                        f"'{ev_title}' has been rescheduled to {new_start} - {new_end} "
                        f"due to commute/schedule adjustments.\n\n"
                        f"Calendar link: {result.get('html_link') or 'Updated on Google Calendar'}\n\n"
                        f"Sent via DayShield (user-approved)."
                    ),
                )
                result["email_notification"] = email_res
    else:
        result = {
            "ok": True,
            "mode": "advisory",
            "action_type": action.action_type,
            "message": f"Confirmed non-destructive action: {action.description}",
        }

    action.execution_status = "executed"
    action.execution_result = result
    db.commit()

    record_audit(
        db,
        analysis_id=action.analysis_id,
        actor="executor",
        event_type="action_executed",
        simulation_mode=sim_mode,
        details={
            "action_record_id": action.id,
            "action_type": action.action_type,
            "result": result,
        },
    )

    return {
        "action_id": action.id,
        "execution_status": "executed",
        "result": result,
    }


async def confirm_reschedule_rsvp(
    db: Session,
    *,
    action_record_id: str,
    force: bool = False,
) -> dict[str, Any]:
    """Check attendee RSVP replies (or force-confirm) and execute the calendar reschedule."""
    action = db.query(RecoveryAction).filter(RecoveryAction.id == action_record_id).first()
    if action is None:
        raise ValueError(f"RecoveryAction '{action_record_id}' not found.")
    if action.action_type != "reschedule_event":
        raise PermissionError("RSVP confirmation only applies to reschedule_event actions.")
    if action.execution_status == "executed":
        raise PermissionError("Reschedule action was already executed.")
    if action.execution_status != "awaiting_rsvp":
        raise PermissionError("Action is not awaiting attendee RSVP.")

    analysis = db.query(Analysis).filter(Analysis.id == action.analysis_id).first()
    sim_mode = analysis.simulation_mode if analysis else False
    schedule = ScheduleAssessment.model_validate(
        (analysis.schedule_assessment if analysis and analysis.schedule_assessment else {"impacted_events": []})
    )
    ev_match = next(
        (e for e in schedule.impacted_events if e.event_id == action.event_id),
        None,
    )
    ev_title = ev_match.title if ev_match else "Meeting"

    prev_res = action.execution_result or {}
    rsvp_email = prev_res.get("rsvp_email") or {}
    thread_id = str(rsvp_email.get("thread_id") or "")
    rec_list: list[str] = list(prev_res.get("attendees") or [])

    rsvp_check: dict[str, Any] = {"agreed": force, "declined": False, "replies": [], "forced": force}
    if not force:
        rsvp_check = GmailDraftClient().check_thread_rsvp_replies(thread_id)
        if rsvp_check.get("declined"):
            prev_res["rsvp_check"] = rsvp_check
            action.execution_result = prev_res
            db.commit()
            return {
                "ok": True,
                "rescheduled": False,
                "execution_status": action.execution_status,
                "rsvp_check": rsvp_check,
                "message": "An attendee declined the proposed reschedule time.",
            }
        if not rsvp_check.get("agreed"):
            prev_res["rsvp_check"] = rsvp_check
            action.execution_result = prev_res
            db.commit()
            return {
                "ok": True,
                "rescheduled": False,
                "execution_status": action.execution_status,
                "rsvp_check": rsvp_check,
                "message": rsvp_check.get("note") or "No attendee RSVP agreement reply found yet.",
            }

    params = action.parameters or {}
    new_start = str(params.get("new_start_time", ""))
    new_end = str(params.get("new_end_time", ""))
    result = GoogleCalendarClient().reschedule_event(
        event_id=str(action.event_id or ""),
        new_start_iso=new_start,
        new_end_iso=new_end,
    )
    if result.get("ok") and result.get("mode") == "live":
        for em in (result.get("attendees") or []):
            if em and em not in rec_list:
                rec_list.append(em)
        if rec_list:
            email_res = GmailDraftClient().send_email(
                recipient=", ".join(rec_list),
                subject=f"Meeting Rescheduled: {ev_title}",
                body=(
                    f"Hi,\n\n"
                    f"Thank you for confirming. '{ev_title}' has been rescheduled to {new_start} - {new_end}.\n\n"
                    f"Calendar link: {result.get('html_link') or 'Updated on Google Calendar'}\n\n"
                    f"Sent via DayShield (attendee-confirmed)."
                ),
            )
            result["email_notification"] = email_res

    result["rsvp_check"] = rsvp_check
    action.execution_status = "executed"
    action.execution_result = result
    db.commit()

    record_audit(
        db,
        analysis_id=action.analysis_id,
        actor="executor",
        event_type="reschedule_rsvp_confirmed",
        simulation_mode=sim_mode,
        details={
            "action_record_id": action.id,
            "action_type": action.action_type,
            "forced": force,
            "result": result,
        },
    )

    return {
        "ok": True,
        "rescheduled": True,
        "action_id": action.id,
        "execution_status": "executed",
        "rsvp_check": rsvp_check,
        "result": result,
    }
