"""Meta WhatsApp Cloud API client (test mode, approval-gated only)."""

from __future__ import annotations

import logging
import re
from typing import Any

import httpx

from app.config import get_settings

logger = logging.getLogger("dayshield.integrations.whatsapp")

E164_REGEX = re.compile(r"^\+?[1-9]\d{7,14}$")


class WhatsAppClient:
    """Client for Meta WhatsApp Cloud API. Never sends without explicit approval."""

    def __init__(self, timeout: float = 8.0) -> None:
        self.timeout = timeout

    @staticmethod
    def validate_recipient(phone: str) -> bool:
        """Validate E.164 phone number format."""
        return bool(E164_REGEX.match(phone.strip()))

    @staticmethod
    def format_disruption_summary(
        *,
        schedule_date: str,
        affected_titles: list[str],
        disruption_reason: str,
        recommended_action: str,
    ) -> str:
        """Format a concise WhatsApp summary with approval options."""
        events_str = ", ".join(affected_titles) if affected_titles else "Upcoming events"
        return (
            f"DayShield Alert ({schedule_date}):\n"
            f"Affected: {events_str}\n"
            f"Reason: {disruption_reason}\n"
            f"Recommended: {recommended_action}\n"
            f"Reply APPROVE or REJECT in DayShield."
        )

    async def send_message(self, recipient: str, message_body: str) -> dict[str, Any]:
        """Send a WhatsApp text message via Meta Cloud API (or test-mode simulation)."""
        if not self.validate_recipient(recipient):
            return {
                "ok": False,
                "delivery_status": "failed",
                "error": f"Invalid WhatsApp recipient '{recipient}'. Expected E.164 format.",
            }

        settings = get_settings()
        if settings.whatsapp_test_mode or not (
            settings.whatsapp_access_token and settings.whatsapp_phone_number_id
        ):
            return {
                "ok": True,
                "delivery_status": "sent_test_mode",
                "mode": "test",
                "recipient": recipient,
                "message_id": "wamid.test.dayshield.001",
                "body_preview": message_body[:160],
            }

        url = (
            f"https://graph.facebook.com/{settings.whatsapp_api_version}/"
            f"{settings.whatsapp_phone_number_id}/messages"
        )
        headers = {
            "Authorization": f"Bearer {settings.whatsapp_access_token}",
            "Content-Type": "application/json",
        }
        payload = {
            "messaging_product": "whatsapp",
            "to": recipient.lstrip("+"),
            "type": "text",
            "text": {"body": message_body},
        }
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                resp = await client.post(url, headers=headers, json=payload)
                resp.raise_for_status()
                data = resp.json()
            return {
                "ok": True,
                "delivery_status": "sent",
                "mode": "live",
                "recipient": recipient,
                "provider_response": data,
            }
        except (httpx.HTTPError, ValueError) as exc:
            logger.warning("WhatsApp delivery failed: %s", exc)
            return {
                "ok": False,
                "delivery_status": "failed",
                "error": f"WhatsApp API error: {exc}",
            }
