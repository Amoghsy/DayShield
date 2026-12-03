"""Context-aware voice chatbot service for DayShield (Schedule Q&A + approval-gated actions)."""

from __future__ import annotations

import base64
import logging
import os
import re
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.routes.location import get_current_location
from app.config import get_settings
from app.database.models import Analysis, RecoveryAction
from app.integrations.google_calendar import GoogleCalendarClient
from app.services.approval_service import approve_action
from app.services.execution_service import execute_approved_action

logger = logging.getLogger("dayshield.chatbot")

PHONE_RE = re.compile(r"\+?\d{10,15}")
EMAIL_RE = re.compile(r"[^@\s,]+@[^@\s,]+\.[^@\s,]+")


class ChatMessageRequest(BaseModel):
    """User message (from voice STT or text) to the DayShield assistant."""

    message: str = Field(..., min_length=1, max_length=2000)
    analysis_id: str | None = None
    date: str | None = None
    approval_tokens: dict[str, str] = Field(default_factory=dict)


class TranscribeRequest(BaseModel):
    """Base64-encoded browser audio recording for Gemini STT fallback."""

    audio_base64: str = Field(..., min_length=4)
    mime_type: str = "audio/webm"


async def transcribe_audio(req: TranscribeRequest) -> dict[str, Any]:
    """Transcribe browser MediaRecorder audio using Gemini multimodal input."""
    settings = get_settings()
    api_key = settings.gemini_api_key or os.getenv("GEMINI_API_KEY", "")
    if not api_key:
        return {"ok": False, "error": "GEMINI_API_KEY is not configured for server-side voice transcription."}
    try:
        from google import genai
        from google.genai import types

        audio_bytes = base64.b64decode(req.audio_base64)
        clean_mime = (req.mime_type or "audio/webm").split(";")[0].strip() or "audio/webm"
        client = genai.Client(api_key=api_key)
        resp = client.models.generate_content(
            model=settings.gemini_model,
            contents=[
                types.Part.from_bytes(data=audio_bytes, mime_type=clean_mime),
                "Transcribe the user's spoken request into plain text only. Do not add commentary.",
            ],
            config=types.GenerateContentConfig(
                temperature=0.0,
                max_output_tokens=160,
            ),
        )
        transcript = (resp.text or "").strip()
        return {"ok": bool(transcript), "transcript": transcript}
    except Exception as exc:
        logger.warning("Gemini audio transcription failed: %s", exc)
        return {"ok": False, "error": f"Transcription failed: {exc}"}


def _format_events_summary(events: list[dict[str, Any]], free_slots: list[dict[str, Any]], source: str) -> str:
    if not events:
        return f"You have no events scheduled ({source} calendar)."
    lines = []
    for ev in events[:8]:
        st = str(ev.get("start_time", ""))
        hhmm = st.split("T", 1)[1][:5] if "T" in st else st
        loc = ev.get("location") or ("Online" if ev.get("is_online") else "No location")
        lines.append(f"{hhmm} {ev.get('title', 'Event')} ({loc})")
    slot_str = (
        ", ".join(f"{s.get('start_time')}-{s.get('end_time')}" for s in free_slots[:4])
        if free_slots
        else "none detected"
    )
    return (
        f"You have {len(events)} event(s) ({source} calendar): "
        + "; ".join(lines)
        + f". Available free slots: {slot_str}."
    )


async def _llm_schedule_answer(
    user_message: str,
    context_text: str,
) -> str | None:
    """Use Gemini to answer open-ended schedule/impact questions when configured."""
    settings = get_settings()
    api_key = settings.gemini_api_key or os.getenv("GEMINI_API_KEY", "")
    if not api_key:
        return None
    try:
        from google import genai

        client = genai.Client(api_key=api_key)
        prompt = (
            "You are DayShield, a concise voice-enabled personal assistant. "
            "Answer in 2-4 clear, spoken-friendly sentences based ONLY on the context below. "
            "Never invent events, weather, or claim an email/WhatsApp/reschedule was executed unless stated.\n\n"
            f"Context:\n{context_text}\n\nUser question: {user_message}"
        )
        resp = client.models.generate_content(
            model=settings.gemini_model,
            contents=prompt,
        )
        text = (resp.text or "").strip()
        return text or None
    except Exception as exc:
        logger.warning("Gemini chatbot answer failed, using deterministic fallback: %s", exc)
        return None


async def handle_chat_message(db: Session, req: ChatMessageRequest) -> dict[str, Any]:
    """Process a voice/text user query with calendar context and approval-gated action control."""
    settings = get_settings()
    tz = ZoneInfo(settings.user_timezone)
    now_ist = datetime.now(tz)
    target_date = req.date or now_ist.date().isoformat()
    msg_lower = req.message.lower().strip()

    cal_res = GoogleCalendarClient().get_today_events(target_date=target_date, days=2)
    events = cal_res.get("events", [])
    free_slots = cal_res.get("free_slots", [])
    cal_source = cal_res.get("data_source", "sample")

    analysis: Analysis | None = None
    actions: list[RecoveryAction] = []
    if req.analysis_id:
        analysis = db.query(Analysis).filter(Analysis.id == req.analysis_id).first()
    else:
        analysis = db.query(Analysis).order_by(Analysis.created_at.desc()).first()

    if analysis:
        actions = (
            db.query(RecoveryAction)
            .filter(RecoveryAction.analysis_id == analysis.id)
            .order_by(RecoveryAction.created_at.asc())
            .all()
        )

    issued_tokens: dict[str, str] = {}
    executed_results: list[dict[str, Any]] = []

    # Check explicit user commands for approval or execution of agent-proposed actions
    wants_approve = any(k in msg_lower for k in ("approve", "aprove", "confirm"))
    wants_execute = any(k in msg_lower for k in ("send", "execute", "reschedule", "run approved", "run all"))
    target_type: str | None = None
    if "whatsapp" in msg_lower:
        target_type = "send_whatsapp"
    elif "email" in msg_lower or "mail" in msg_lower:
        target_type = "send_email"
    elif "reschedule" in msg_lower or "move" in msg_lower:
        target_type = "reschedule_event"

    if target_type and not actions:
        return {
            "reply": "No active analysis or proposed actions found yet. Please run Live Analysis or Controlled Simulation first.",
            "intent": target_type,
            "data_sources": {"calendar": cal_source},
            "issued_tokens": {},
            "executed_results": [],
            "proposed_actions": [],
        }

    # Execute all already-approved actions when user says e.g. "execute all approved"
    if not target_type and wants_execute and ("approved" in msg_lower or "aproved" in msg_lower or "all" in msg_lower) and actions:
        pending_exec = [a for a in actions if a.approval_status == "approved" and a.execution_status != "executed"]
        if not pending_exec:
            return {
                "reply": "There are no approved, unexecuted actions ready to run. Approve an action first.",
                "intent": "execute_all",
                "data_sources": {"calendar": cal_source},
                "issued_tokens": {},
                "executed_results": [],
                "proposed_actions": [_serialize_action(a) for a in actions],
            }
        for act in pending_exec:
            tok = req.approval_tokens.get(act.id)
            if not tok:
                tok = approve_action(db, act.id)["approval_token"]
                issued_tokens[act.id] = tok
            exec_res = await execute_approved_action(db, action_record_id=act.id, approval_token=tok)
            executed_results.append(exec_res)
            db.refresh(act)
        return {
            "reply": f"Done. Executed {len(executed_results)} approved action(s).",
            "intent": "execute_all",
            "data_sources": {"calendar": cal_source},
            "issued_tokens": issued_tokens,
            "executed_results": executed_results,
            "proposed_actions": [_serialize_action(a) for a in actions],
        }

    if target_type and actions:
        matching = [
            a for a in actions
            if a.action_type == target_type
            or (target_type == "send_email" and a.action_type == "create_email_draft")
        ]
        if not matching:
            return {
                "reply": f"There is no proposed {target_type} action in the current analysis. Run an analysis first.",
                "intent": target_type,
                "data_sources": {"calendar": cal_source},
                "issued_tokens": {},
                "executed_results": [],
                "proposed_actions": [_serialize_action(a) for a in actions],
            }

        actionable = [a for a in matching if a.execution_status != "executed" and a.approval_status != "rejected"]
        act = actionable[0] if actionable else matching[0]
        if act.execution_status == "executed":
            return {
                "reply": f"The proposed {act.action_type} action was already executed.",
                "intent": target_type,
                "data_sources": {"calendar": cal_source},
                "issued_tokens": {},
                "executed_results": [],
                "proposed_actions": [_serialize_action(a) for a in actions],
            }

        phone_match = PHONE_RE.search(req.message)
        email_matches = EMAIL_RE.findall(req.message)
        recipient_override: str | None = None
        if act.action_type == "send_whatsapp" and phone_match:
            recipient_override = phone_match.group(0)
        elif act.action_type in ("send_email", "create_email_draft") and email_matches:
            recipient_override = ", ".join(email_matches)

        current_rec = str((act.parameters or {}).get("recipient", "")).strip()
        if act.action_type in ("send_email", "create_email_draft") and not recipient_override and (
            act.validation_status != "valid" or not current_rec or current_rec == "client@example.com"
        ):
            return {
                "reply": (
                    "Please tell me the recipient email address to send this email to "
                    "(for example: 'approve and send email to catmog98931@gmail.com')."
                ),
                "intent": target_type,
                "data_sources": {"calendar": cal_source},
                "issued_tokens": {},
                "executed_results": [],
                "proposed_actions": [_serialize_action(a) for a in actions],
            }

        # Approve if requested (or if user supplied an email/phone override for a pending/invalid action)
        token = req.approval_tokens.get(act.id)
        try:
            if (wants_approve or recipient_override) and act.approval_status == "pending":
                if act.action_type == "send_whatsapp" and not recipient_override and not current_rec:
                    return {
                        "reply": "Please include a recipient phone number (for example, +919876543210) or enter it in the Approval Center before approving WhatsApp.",
                        "intent": "send_whatsapp",
                        "data_sources": {"calendar": cal_source},
                        "issued_tokens": {},
                        "executed_results": [],
                        "proposed_actions": [_serialize_action(a) for a in actions],
                    }
                app_res = approve_action(db, act.id, recipient=recipient_override)
                token = app_res["approval_token"]
                issued_tokens[act.id] = token
                db.refresh(act)

            # Execute ONLY if already approved AND user asked to send/execute
            if wants_execute and act.approval_status == "approved" and act.execution_status != "executed":
                if not token or recipient_override:
                    app_res = approve_action(db, act.id, recipient=recipient_override)
                    token = app_res["approval_token"]
                    issued_tokens[act.id] = token
                exec_res = await execute_approved_action(
                    db,
                    action_record_id=act.id,
                    approval_token=token,
                )
                executed_results.append(exec_res)
                db.refresh(act)
                status_word = (exec_res.get("result") or {}).get("status") or exec_res.get("execution_status")
                return {
                    "reply": f"Done. Executed {act.action_type} ({status_word}).",
                    "intent": target_type,
                    "data_sources": {"calendar": cal_source},
                    "issued_tokens": issued_tokens,
                    "executed_results": executed_results,
                    "proposed_actions": [_serialize_action(a) for a in actions],
                }
        except (ValueError, PermissionError) as exc:
            return {
                "reply": f"Could not complete {act.action_type}: {exc}",
                "intent": target_type,
                "data_sources": {"calendar": cal_source},
                "issued_tokens": issued_tokens,
                "executed_results": [],
                "proposed_actions": [_serialize_action(a) for a in actions],
            }

        if act.approval_status == "pending":
            return {
                "reply": (
                    f"I found a proposed {act.action_type} action: {act.description}. "
                    "It requires your explicit approval first. Say 'approve' or click Approve in the Approval Center."
                ),
                "intent": target_type,
                "data_sources": {"calendar": cal_source},
                "issued_tokens": issued_tokens,
                "executed_results": [],
                "proposed_actions": [_serialize_action(a) for a in actions],
            }

        if issued_tokens:
            return {
                "reply": f"Approved {act.action_type}. Say 'execute' or click Execute Approved to run it.",
                "intent": target_type,
                "data_sources": {"calendar": cal_source},
                "issued_tokens": issued_tokens,
                "executed_results": [],
                "proposed_actions": [_serialize_action(a) for a in actions],
            }

    # Schedule / full-day impact Q&A
    summary_text = _format_events_summary(events, free_slots, cal_source)

    loc_resp = await get_current_location()
    current_loc = loc_resp.get("location") if isinstance(loc_resp, dict) and loc_resp.get("available") else None
    req_payload = (analysis.request_payload or {}) if analysis else {}
    origin_data = current_loc or req_payload.get("origin")
    dest_data = req_payload.get("destination")

    location_parts: list[str] = []
    if isinstance(origin_data, dict) and origin_data.get("latitude") is not None:
        origin_label = origin_data.get("label") or origin_data.get("source") or "User location"
        location_parts.append(
            f"User starting location (origin): {origin_label} "
            f"({float(origin_data['latitude']):.4f}, {float(origin_data['longitude']):.4f}, "
            f"source={origin_data.get('source', 'unknown')})."
        )
    else:
        location_parts.append("User starting location (origin): not set yet.")

    if isinstance(dest_data, dict) and dest_data.get("latitude") is not None:
        dest_label = dest_data.get("label") or "Destination"
        location_parts.append(
            f"Destination: {dest_label} "
            f"({float(dest_data['latitude']):.4f}, {float(dest_data['longitude']):.4f})."
        )

    if analysis and analysis.commute_assessment:
        ca = analysis.commute_assessment
        eta = ca.get("estimated_travel_minutes") or ca.get("estimated_duration_minutes")
        status_val = ca.get("status") or ca.get("risk_level")
        location_parts.append(
            f"Latest commute assessment: ETA {eta}m, "
            f"delay {ca.get('delay_minutes')}m, status {status_val}."
        )

    location_summary = " ".join(location_parts)
    plan_summary = ""
    if analysis and analysis.recovery_plan:
        plan_summary = f" Latest recovery plan: {analysis.recovery_plan.get('summary', '')}"
    context_text = (
        f"Current IST time: {now_ist.strftime('%Y-%m-%d %H:%M')}. "
        f"{location_summary} "
        f"{summary_text}{plan_summary} "
        f"Pending/approved proposals: {len(actions)}."
    )

    intent = "impact_analysis" if any(k in msg_lower for k in ("affect", "impact", "whole day", "plan", "delay")) else "schedule_qa"
    llm_reply = await _llm_schedule_answer(req.message, context_text)
    if llm_reply:
        reply = llm_reply
    elif any(k in msg_lower for k in ("starting location", "start location", "my location", "origin", "where am i")):
        reply = location_summary
    else:
        reply = (
            f"{location_summary} {summary_text}"
            + (f" {plan_summary}" if plan_summary else " Run Live Analysis or Controlled Simulation to evaluate commute impact and recovery options.")
        )

    return {
        "reply": reply,
        "intent": intent,
        "data_sources": {"calendar": cal_source},
        "issued_tokens": issued_tokens,
        "executed_results": executed_results,
        "proposed_actions": [_serialize_action(a) for a in actions],
    }


def _serialize_action(a: RecoveryAction) -> dict[str, Any]:
    return {
        "id": a.id,
        "action_type": a.action_type,
        "description": a.description,
        "validation_status": a.validation_status,
        "approval_status": a.approval_status,
        "execution_status": a.execution_status,
        "parameters": a.parameters or {},
    }
