"""Proactive Assistant dynamic scenario detection & approval-gated communication endpoints."""

from __future__ import annotations

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database.database import get_db
from app.integrations.gmail_client import GmailDraftClient
from app.integrations.whatsapp_client import WhatsAppClient
from app.services.audit_service import record_audit
from app.services.disruption_engine import RealtimeContextRequest, evaluate_realtime_context
from app.services.dynamic_scenario_service import detect_dynamic_scenarios

router = APIRouter(prefix="/api/assistant", tags=["Proactive Assistant"])


class DetectScenariosRequest(BaseModel):
    """Input context for dynamic scenario detection."""

    date: str | None = None
    origin_latitude: float | None = None
    origin_longitude: float | None = None
    weather_override: str | None = None


class DispatchCommunicationRequest(BaseModel):
    """Explicitly approved communication dispatch (Gmail draft/send or WhatsApp Test API)."""

    channel: Literal["gmail_draft", "gmail_send", "whatsapp_test"]
    recipient: str
    subject: str = "Possible Delay Due to Travel Disruption"
    body: str
    approved_by_user: bool = False


@router.post("/evaluate", summary="Evaluate real-time or controlled-simulation disruption context")
async def evaluate_realtime_endpoint(body: RealtimeContextRequest) -> dict:
    """Evaluate real-time location, calendar, weather, and routing/traffic evidence."""
    return await evaluate_realtime_context(body)


@router.post("/detect", summary="Dynamically detect disruptions from Calendar, Weather, OSRM, and Gmail")
async def detect_scenarios_endpoint(body: DetectScenariosRequest | None = None) -> dict:
    """Evaluate real calendar + weather + route + email context and return dynamic scenarios + draft previews."""
    req = body or DetectScenariosRequest()
    return await detect_dynamic_scenarios(
        target_date=req.date,
        origin_lat=req.origin_latitude,
        origin_lon=req.origin_longitude,
        weather_override=req.weather_override,
    )


@router.post("/dispatch", summary="Execute an explicitly approved Email or WhatsApp Test API message")
async def dispatch_approved_communication(
    body: DispatchCommunicationRequest,
    db: Session = Depends(get_db),
) -> dict:
    """Require explicit `approved_by_user=True` before creating Gmail draft, sending email, or calling WhatsApp Test API."""
    if not body.approved_by_user:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Explicit user approval (approved_by_user=true) is required before dispatching.",
        )

    if body.channel == "gmail_draft":
        res = GmailDraftClient().create_draft(body.recipient, body.subject, body.body)
    elif body.channel == "gmail_send":
        res = GmailDraftClient().send_email(body.recipient, body.subject, body.body)
    else:
        res = await WhatsAppClient().send_message(body.recipient, body.body)

    record_audit(
        db,
        analysis_id=str(uuid.uuid4()),
        actor="user_approved_dispatch",
        event_type=f"communication_{body.channel}",
        simulation_mode=(res.get("mode") in {"simulated", "test"}),
        details={"channel": body.channel, "recipient": body.recipient, "result": res},
    )
    return {"ok": res.get("ok", False), "channel": body.channel, "result": res}
