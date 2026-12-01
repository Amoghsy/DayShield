"""Voice-enabled chatbot endpoint for DayShield."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.database import get_db
from app.services.chatbot_service import (
    ChatMessageRequest,
    TranscribeRequest,
    handle_chat_message,
    transcribe_audio,
)

router = APIRouter(prefix="/api/chatbot", tags=["Voice Chatbot"])


@router.post("/message", summary="Send a voice-transcribed or typed message to the DayShield assistant")
async def chatbot_message(
    body: ChatMessageRequest,
    db: Session = Depends(get_db),
) -> dict:
    """Answer calendar/day-plan questions and handle approval-gated action commands."""
    return await handle_chat_message(db, body)


@router.post("/transcribe", summary="Transcribe recorded browser audio via Gemini fallback")
async def chatbot_transcribe(body: TranscribeRequest) -> dict:
    """Fallback STT when browser SpeechRecognition hits a network error."""
    return await transcribe_audio(body)
