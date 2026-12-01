"""WhatsApp client supporting Test API mode and Meta WhatsApp Cloud API."""

from __future__ import annotations

import os
import urllib.parse
from typing import Any

import httpx


def _is_test_mode() -> bool:
    return os.getenv("WHATSAPP_TEST_MODE", "true").strip().lower() in {"1", "true", "yes", "on"}


class WhatsAppClient:
    """Send WhatsApp notifications using Test API mode or Meta Cloud API."""

    def __init__(self) -> None:
        self.test_mode = _is_test_mode()
        self.access_token = os.getenv("WHATSAPP_ACCESS_TOKEN", "").strip()
        self.phone_number_id = os.getenv("WHATSAPP_PHONE_NUMBER_ID", "").strip()
        self.api_version = os.getenv("WHATSAPP_API_VERSION", "v20.0").strip() or "v20.0"

    @staticmethod
    def build_wa_me_link(recipient: str, message_body: str) -> str:
        """Build a safe click-to-chat wa.me fallback URL."""
        digits = "".join(ch for ch in recipient if ch.isdigit())
        encoded = urllib.parse.quote(message_body)
        if digits:
            return f"https://wa.me/{digits}?text={encoded}"
        return f"https://wa.me/?text={encoded}"

    async def send_message(self, recipient: str, message_body: str) -> dict[str, Any]:
        """Send a WhatsApp message in test mode or via Meta WhatsApp Cloud API."""
        clean_recipient = recipient.strip()
        wa_me_link = self.build_wa_me_link(clean_recipient, message_body)

        if self.test_mode or not (self.access_token and self.phone_number_id):
            return {
                "ok": True,
                "mode": "test",
                "status": "sent_test_mode",
                "recipient": clean_recipient,
                "message_body": message_body,
                "wa_me_link": wa_me_link,
                "note": "WhatsApp Test API mode active; no live message was sent.",
            }

        url = f"https://graph.facebook.com/{self.api_version}/{self.phone_number_id}/messages"
        headers = {
            "Authorization": f"Bearer {self.access_token}",
            "Content-Type": "application/json",
        }
        payload = {
            "messaging_product": "whatsapp",
            "to": clean_recipient,
            "type": "text",
            "text": {"body": message_body},
        }
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(url, headers=headers, json=payload)
                data = resp.json() if resp.content else {}
                if resp.status_code >= 400:
                    return {
                        "ok": False,
                        "mode": "live",
                        "status": "failed",
                        "recipient": clean_recipient,
                        "error": data.get("error", {}).get("message", f"HTTP {resp.status_code}"),
                        "wa_me_link": wa_me_link,
                    }
                return {
                    "ok": True,
                    "mode": "live",
                    "status": "sent",
                    "recipient": clean_recipient,
                    "message_id": (data.get("messages") or [{}])[0].get("id"),
                    "wa_me_link": wa_me_link,
                }
        except Exception as exc:
            return {
                "ok": False,
                "mode": "live",
                "status": "failed",
                "recipient": clean_recipient,
                "error": str(exc),
                "wa_me_link": wa_me_link,
            }
