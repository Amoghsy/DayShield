"""Gmail API client: DRAFT CREATION ONLY (automatic sending is prohibited)."""

from __future__ import annotations

import base64
import logging
from email.message import EmailMessage
from typing import Any

from googleapiclient.discovery import build

from app.integrations.google_oauth import oauth_manager

logger = logging.getLogger("dayshield.integrations.gmail")


class GmailDraftClient:
    """Creates Gmail drafts via Gmail API v3. Never sends emails."""

    def create_draft(self, recipient: str, subject: str, body: str) -> dict[str, Any]:
        """Create a Gmail draft (or simulated draft if OAuth is not connected)."""
        creds = oauth_manager.get_credentials()
        if creds is None:
            return {
                "ok": True,
                "mode": "simulated",
                "sent": False,
                "draft_id": "sim_draft_001",
                "recipient": recipient,
                "subject": subject,
                "note": "Google OAuth not connected; simulated draft created (never sent).",
            }

        message = EmailMessage()
        message["To"] = recipient
        message["Subject"] = subject
        message.set_content(body)
        encoded = base64.urlsafe_b64encode(message.as_bytes()).decode("utf-8")

        service = build("gmail", "v1", credentials=creds, cache_discovery=False)
        draft = (
            service.users()
            .drafts()
            .create(userId="me", body={"message": {"raw": encoded}})
            .execute()
        )
        return {
            "ok": True,
            "mode": "live",
            "sent": False,
            "draft_id": draft.get("id"),
            "recipient": recipient,
            "subject": subject,
        }

    def send_email(
        self,
        recipient: str,
        subject: str,
        body: str,
        *,
        ics_invite: str | None = None,
    ) -> dict[str, Any]:
        """Send an email via Gmail API v1 (ONLY called after explicit user approval)."""
        creds = oauth_manager.get_credentials()
        if creds is None:
            return {
                "ok": True,
                "mode": "simulated",
                "sent": False,
                "message_id": "sim_msg_001",
                "recipient": recipient,
                "subject": subject,
                "note": "Google OAuth not connected; simulated send recorded.",
            }

        message = EmailMessage()
        message["To"] = recipient
        message["Subject"] = subject
        message.set_content(body)
        if ics_invite:
            message.add_alternative(
                ics_invite,
                subtype="calendar",
                params={"method": "REQUEST", "charset": "UTF-8"},
            )
            message.add_attachment(
                ics_invite.encode("utf-8"),
                maintype="text",
                subtype="calendar",
                filename="invite.ics",
                params={"method": "REQUEST"},
            )
        encoded = base64.urlsafe_b64encode(message.as_bytes()).decode("utf-8")

        service = build("gmail", "v1", credentials=creds, cache_discovery=False)
        sent_msg = (
            service.users()
            .messages()
            .send(userId="me", body={"raw": encoded})
            .execute()
        )
        return {
            "ok": True,
            "mode": "live",
            "sent": True,
            "message_id": sent_msg.get("id"),
            "thread_id": sent_msg.get("threadId"),
            "recipient": recipient,
            "subject": subject,
        }

    def check_thread_rsvp_replies(
        self,
        thread_id: str,
        event_title: str = "",
    ) -> dict[str, Any]:
        """Inspect Gmail thread replies and calendar RSVP notification emails."""
        creds = oauth_manager.get_credentials()
        if creds is None:
            return {
                "ok": True,
                "mode": "simulated",
                "agreed": False,
                "declined": False,
                "replies": [],
                "note": "Google OAuth not connected; cannot check Gmail replies.",
            }

        scopes = set(creds.scopes or [])
        has_read = any(
            s in scopes
            for s in (
                "https://www.googleapis.com/auth/gmail.readonly",
                "https://www.googleapis.com/auth/gmail.modify",
                "https://mail.google.com/",
            )
        )
        if not has_read:
            return {
                "ok": False,
                "mode": "live",
                "agreed": False,
                "declined": False,
                "replies": [],
                "note": "Missing gmail.readonly scope to read attendee RSVP replies.",
            }

        service = build("gmail", "v1", credentials=creds, cache_discovery=False)
        replies: list[dict[str, str]] = []
        agreed = False
        declined = False

        positive_words = (
            "yes", "agree", "agreed", "ok", "okay", "sure", "works",
            "fine", "confirm", "confirmed", "approve", "approved", "go ahead",
            "accepted",
        )
        negative_words = (
            "no", "nope", "can't", "cannot", "unavailable", "decline",
            "declined", "busy", "conflict", "doesn't work", "does not work",
        )

        if thread_id:
            try:
                thread = (
                    service.users()
                    .threads()
                    .get(userId="me", id=thread_id, format="metadata", metadataHeaders=["From", "Subject"])
                    .execute()
                )
                messages = thread.get("messages", [])
                # Skip messages[0] (our own outbound RSVP request)
                for msg in messages[1:]:
                    headers = {
                        h["name"].lower(): h["value"]
                        for h in msg.get("payload", {}).get("headers", [])
                        if "name" in h and "value" in h
                    }
                    sender = headers.get("from", "unknown")
                    snippet = (msg.get("snippet") or "").strip()
                    low = snippet.lower()
                    if any(w in low for w in negative_words):
                        declined = True
                    elif any(w in low for w in positive_words):
                        agreed = True
                    replies.append({"from": sender, "snippet": snippet})
            except Exception as exc:
                logger.warning("Failed to fetch Gmail RSVP thread %s: %s", thread_id, exc)

        # Also check Gmail inbox for Calendar "Accepted: <event_title>" / "Declined: <event_title>" notifications
        if not agreed and not declined and event_title:
            try:
                safe_title = event_title.replace('"', "").strip()
                q = f'("Accepted:" OR "Declined:") "{safe_title}"'
                search_res = (
                    service.users()
                    .messages()
                    .list(userId="me", q=q, maxResults=5)
                    .execute()
                )
                for item in search_res.get("messages", []):
                    msg = (
                        service.users()
                        .messages()
                        .get(userId="me", id=item["id"], format="metadata", metadataHeaders=["From", "Subject"])
                        .execute()
                    )
                    headers = {
                        h["name"].lower(): h["value"]
                        for h in msg.get("payload", {}).get("headers", [])
                        if "name" in h and "value" in h
                    }
                    subj = headers.get("subject", "")
                    sender = headers.get("from", "unknown")
                    snippet = (msg.get("snippet") or "").strip()
                    subj_low = subj.lower()
                    if subj_low.startswith("declined:"):
                        declined = True
                    elif subj_low.startswith("accepted:"):
                        agreed = True
                    replies.append({"from": sender, "subject": subj, "snippet": snippet})
            except Exception as exc:
                logger.warning("Failed to search Gmail calendar RSVP notifications: %s", exc)

        return {
            "ok": True,
            "mode": "live",
            "agreed": agreed and not declined,
            "declined": declined,
            "replies": replies,
        }

    def fetch_schedule_relevant_emails(
        self,
        *,
        simulation_enabled: bool = False,
        scenario: str = "scenario_a",
    ) -> dict[str, Any]:
        """Retrieve schedule-relevant emails when gmail.readonly is permitted.

        Never silently expands OAuth scopes. If gmail.readonly is missing or OAuth
        is disconnected, reports the missing scope clearly and returns sample data
        only in simulation mode.
        """
        if simulation_enabled and scenario == "combined":
            return {
                "ok": True,
                "data_source": "simulated",
                "oauth_read_permitted": False,
                "messages": [
                    {
                        "message_id": "sim_gmail_001",
                        "sender": "client.lead@acmecorp.com",
                        "subject": "Room & Time Note: Client Project Review",
                        "snippet": "Please try to arrive by 09:00 sharp; we can share a Meet link if delayed.",
                        "detected_signal": "meeting_change",
                        "actionable": True,
                    }
                ],
            }

        creds = oauth_manager.get_credentials()
        if creds is None:
            return {
                "ok": False,
                "data_source": "unavailable",
                "oauth_read_permitted": False,
                "missing_scope": "https://www.googleapis.com/auth/gmail.readonly",
                "messages": [],
                "note": "Google OAuth not connected.",
            }

        granted = set(creds.scopes or [])
        if "https://www.googleapis.com/auth/gmail.readonly" not in granted:
            return {
                "ok": False,
                "data_source": "unavailable",
                "oauth_read_permitted": False,
                "missing_scope": "https://www.googleapis.com/auth/gmail.readonly",
                "messages": [],
                "note": "gmail.readonly scope is not granted; cannot read inbox without user consent.",
            }

        try:
            service = build("gmail", "v1", credentials=creds, cache_discovery=False)
            resp = (
                service.users()
                .messages()
                .list(
                    userId="me",
                    q="meeting OR schedule OR rescheduled OR urgent OR deadline",
                    maxResults=5,
                )
                .execute()
            )
            msgs = resp.get("messages", [])
            parsed = []
            for m in msgs:
                detail = (
                    service.users()
                    .messages()
                    .get(userId="me", id=m["id"], format="metadata", metadataHeaders=["Subject", "From"])
                    .execute()
                )
                headers = {h["name"]: h["value"] for h in detail.get("payload", {}).get("headers", [])}
                subj = headers.get("Subject", "")
                snippet = detail.get("snippet", "")
                text_low = (subj + " " + snippet).lower()
                if any(k in text_low for k in ("rescheduled", "moved", "cancelled", "meeting")):
                    sig = "meeting_change"
                    actionable = True
                elif any(k in text_low for k in ("urgent", "asap", "deadline")):
                    sig = "deadline"
                    actionable = True
                else:
                    sig = "informational"
                    actionable = False

                parsed.append(
                    {
                        "message_id": m["id"],
                        "sender": headers.get("From", ""),
                        "subject": subj,
                        "snippet": snippet[:180],
                        "detected_signal": sig,
                        "actionable": actionable,
                    }
                )
            return {
                "ok": True,
                "data_source": "live",
                "oauth_read_permitted": True,
                "messages": parsed,
            }
        except Exception as exc:
            logger.warning("Gmail inbox read failed: %s", exc)
            return {
                "ok": False,
                "data_source": "unavailable",
                "oauth_read_permitted": True,
                "error": str(exc),
                "messages": [],
            }
