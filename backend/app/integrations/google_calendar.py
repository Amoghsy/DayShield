"""Google Calendar API client (read-only for agents; write reserved for approved executor)."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from googleapiclient.discovery import build

from app.config import get_settings
from app.integrations.google_oauth import oauth_manager

logger = logging.getLogger("dayshield.integrations.calendar")
_EVENT_CALENDAR_MAP: dict[str, str] = {}


def _sample_today_events(scenario: str = "scenario_a") -> dict[str, Any]:
    """Return clearly labeled sample calendar data when Google OAuth is unavailable."""
    if scenario == "scenario_b":
        events = [
            {
                "event_id": "sample_evt_201",
                "title": "Internal Sprint Sync",
                "start_time": "09:00",
                "end_time": "09:45",
                "location": "Room 302 / Google Meet",
                "attendees": ["teammate1@example.com", "teammate2@example.com"],
                "has_external_attendees": False,
                "is_online": False,
                "can_join_online": True,
                "event_category": "internal_meeting",
            },
            {
                "event_id": "sample_evt_202",
                "title": "Gym & Errands",
                "start_time": "17:00",
                "end_time": "18:00",
                "location": "Local Gym",
                "attendees": [],
                "has_external_attendees": False,
                "is_online": False,
                "can_join_online": False,
                "event_category": "personal_task",
            },
        ]
    else:
        events = [
            {
                "event_id": "sample_evt_101",
                "title": "Client Project Review",
                "start_time": "09:00",
                "end_time": "10:00",
                "location": "MSRIT Innovation Lab",
                "attendees": ["client.lead@acmecorp.com", "mentor@msrit.edu"],
                "has_external_attendees": True,
                "is_online": False,
                "can_join_online": True,
                "event_category": "client_meeting",
            },
            {
                "event_id": "sample_evt_102",
                "title": "Internal Standup",
                "start_time": "10:30",
                "end_time": "11:00",
                "location": "Online",
                "attendees": ["team@dayshield.local"],
                "has_external_attendees": False,
                "is_online": True,
                "can_join_online": True,
                "event_category": "internal_meeting",
            },
        ]

    return {
        "data_source": "sample",
        "oauth_connected": False,
        "events": events,
        "free_slots": [
            {"start_time": "11:00", "end_time": "12:30", "duration_minutes": 90},
            {"start_time": "14:00", "end_time": "15:30", "duration_minutes": 90},
        ],
    }


def _compute_free_slots(
    events: list[dict[str, Any]],
    target_date: Any,
    tz: ZoneInfo,
) -> list[dict[str, Any]]:
    """Compute free >= 30-minute time slots within working hours for `target_date`."""
    settings = get_settings()
    work_start = datetime(
        target_date.year, target_date.month, target_date.day, settings.work_hours_start, 0, tzinfo=tz
    )
    work_end = datetime(
        target_date.year, target_date.month, target_date.day, settings.work_hours_end, 0, tzinfo=tz
    )
    busy: list[tuple[datetime, datetime]] = []
    for ev in events:
        try:
            st = datetime.fromisoformat(str(ev.get("start_time", "")).replace("Z", "+00:00"))
            et = datetime.fromisoformat(str(ev.get("end_time", "")).replace("Z", "+00:00"))
            if st.tzinfo is None:
                st = st.replace(tzinfo=tz)
            if et.tzinfo is None:
                et = et.replace(tzinfo=tz)
            st, et = st.astimezone(tz), et.astimezone(tz)
            if et > work_start and st < work_end:
                busy.append((max(st, work_start), min(et, work_end)))
        except ValueError:
            continue

    busy.sort(key=lambda pair: pair[0])
    slots: list[dict[str, Any]] = []
    cursor = work_start
    for st, et in busy:
        if st > cursor:
            mins = int((st - cursor).total_seconds() // 60)
            if mins >= 30:
                slots.append(
                    {
                        "start_time": cursor.strftime("%H:%M"),
                        "end_time": st.strftime("%H:%M"),
                        "duration_minutes": mins,
                    }
                )
        if et > cursor:
            cursor = et

    if work_end > cursor:
        mins = int((work_end - cursor).total_seconds() // 60)
        if mins >= 30:
            slots.append(
                {
                    "start_time": cursor.strftime("%H:%M"),
                    "end_time": work_end.strftime("%H:%M"),
                    "duration_minutes": mins,
                }
            )
    return slots


class GoogleCalendarClient:
    """Wrapper around Google Calendar API v3 with safe sample fallback."""

    def get_today_events(
        self,
        scenario: str = "scenario_a",
        target_date: str | None = None,
        days: int = 1,
    ) -> dict[str, Any]:
        """Fetch events for `target_date` (YYYY-MM-DD, default today) across calendars."""
        creds = oauth_manager.get_credentials()
        if creds is None:
            res = _sample_today_events(scenario=scenario)
            res["date"] = target_date or datetime.now(ZoneInfo(get_settings().user_timezone)).date().isoformat()
            return res

        try:
            service = build("calendar", "v3", credentials=creds, cache_discovery=False)
            tz = ZoneInfo(get_settings().user_timezone)
            if target_date:
                y, m, d = (int(x) for x in target_date.split("-"))
                start_of_day = datetime(y, m, d, 0, 0, 0, tzinfo=tz)
            else:
                now_local = datetime.now(tz)
                start_of_day = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
            end_of_day = start_of_day + timedelta(days=max(1, min(days, 7)))

            calendar_ids = ["primary"]
            try:
                cal_list = service.calendarList().list().execute()
                listed_ids = [
                    c["id"]
                    for c in cal_list.get("items", [])
                    if c.get("id") and c.get("selected", True)
                ]
                if listed_ids:
                    calendar_ids = listed_ids
            except Exception:
                calendar_ids = ["primary"]

            items: list[dict[str, Any]] = []
            seen_ids: set[str] = set()
            for cal_id in calendar_ids:
                try:
                    result = (
                        service.events()
                        .list(
                            calendarId=cal_id,
                            timeMin=start_of_day.isoformat(),
                            timeMax=end_of_day.isoformat(),
                            singleEvents=True,
                            orderBy="startTime",
                        )
                        .execute()
                    )
                    for item in result.get("items", []):
                        eid = item.get("id", "")
                        if eid and eid in seen_ids:
                            continue
                        if eid:
                            seen_ids.add(eid)
                            _EVENT_CALENDAR_MAP[eid] = cal_id
                        items.append(item)
                except Exception as cal_exc:
                    logger.warning("Failed listing events for calendar '%s': %s", cal_id, cal_exc)

            items.sort(
                key=lambda it: it.get("start", {}).get("dateTime")
                or it.get("start", {}).get("date", "")
            )
            events = []
            for item in items:
                start_raw = item.get("start", {}).get("dateTime") or item.get("start", {}).get("date", "")
                end_raw = item.get("end", {}).get("dateTime") or item.get("end", {}).get("date", "")
                attendees = [
                    a.get("email", "")
                    for a in item.get("attendees", [])
                    if a.get("email") and not a.get("self", False)
                ]
                loc_lower = (item.get("location") or "").lower()
                desc_lower = (item.get("description") or "").lower()
                has_hangout = bool(
                    item.get("hangoutLink")
                    or item.get("conferenceData")
                    or any(k in loc_lower for k in ("online", "google meet", "zoom", "teams"))
                    or any(k in desc_lower for k in ("meet.google.com", "zoom.us"))
                )
                title_lower = (item.get("summary") or "").lower()
                if "exam" in title_lower or "viva" in title_lower:
                    category = "examination"
                elif "interview" in title_lower:
                    category = "interview"
                elif "client" in title_lower or "review" in title_lower:
                    category = "client_meeting"
                elif "sync" in title_lower or "standup" in title_lower or "internal" in title_lower or "sprint" in title_lower:
                    category = "internal_meeting"
                else:
                    category = "other"

                events.append(
                    {
                        "event_id": item.get("id", ""),
                        "title": item.get("summary", "Untitled Event"),
                        "description": item.get("description", ""),
                        "start_time": start_raw,
                        "end_time": end_raw,
                        "location": item.get("location", ""),
                        "attendees": attendees,
                        "has_external_attendees": len(attendees) > 0,
                        "is_online": has_hangout and (not bool(item.get("location")) or any(k in loc_lower for k in ("online", "google meet", "zoom", "teams"))),
                        "can_join_online": has_hangout,
                        "event_category": category,
                    }
                )

            free_slots = _compute_free_slots(events, start_of_day.date(), tz)

            return {
                "data_source": "live",
                "oauth_connected": True,
                "date": start_of_day.date().isoformat(),
                "timezone": get_settings().user_timezone,
                "events": events,
                "free_slots": free_slots,
            }
        except Exception as exc:
            logger.warning("Google Calendar API call failed, falling back to sample: %s", exc)
            fallback = _sample_today_events(scenario=scenario)
            fallback["calendar_error"] = str(exc)
            return fallback

    def reschedule_event(
        self,
        event_id: str,
        new_start_iso: str,
        new_end_iso: str,
    ) -> dict[str, Any]:
        """Update event start/end time. ONLY called by approval-controlled executor."""
        creds = oauth_manager.get_credentials()
        if creds is None:
            return {
                "ok": True,
                "mode": "simulated",
                "event_id": event_id,
                "new_start": new_start_iso,
                "new_end": new_end_iso,
                "note": "Google OAuth not connected; simulated reschedule recorded.",
            }

        tz = ZoneInfo(get_settings().user_timezone)
        if "T" not in new_start_iso and len(new_start_iso) >= 5:
            today = datetime.now(tz).date()
            hh, mm = (int(x) for x in new_start_iso[:5].split(":"))
            new_start_iso = datetime(today.year, today.month, today.day, hh, mm, tzinfo=tz).isoformat()
        if "T" not in new_end_iso and len(new_end_iso) >= 5:
            today = datetime.now(tz).date()
            hh, mm = (int(x) for x in new_end_iso[:5].split(":"))
            new_end_iso = datetime(today.year, today.month, today.day, hh, mm, tzinfo=tz).isoformat()

        service = build("calendar", "v3", credentials=creds, cache_discovery=False)
        patch_body = {
            "start": {"dateTime": new_start_iso},
            "end": {"dateTime": new_end_iso},
        }
        candidate_cals: list[str] = []
        mapped_cal = _EVENT_CALENDAR_MAP.get(event_id)
        if mapped_cal:
            candidate_cals.append(mapped_cal)
        if "primary" not in candidate_cals:
            candidate_cals.append("primary")
        try:
            cal_list = service.calendarList().list().execute()
            for c in cal_list.get("items", []):
                cid = c.get("id")
                if cid and cid not in candidate_cals:
                    candidate_cals.append(cid)
        except Exception:
            pass

        updated = None
        last_err: Exception | None = None
        for cid in candidate_cals:
            try:
                updated = (
                    service.events()
                    .patch(
                        calendarId=cid,
                        eventId=event_id,
                        body=patch_body,
                        sendUpdates="all",
                    )
                    .execute()
                )
                break
            except Exception as exc:
                last_err = exc
                continue

        if updated is None:
            logger.warning("Google Calendar reschedule_event failed for %s: %s", event_id, last_err)
            return {
                "ok": False,
                "mode": "live",
                "status": "failed",
                "event_id": event_id,
                "error": str(last_err or "Event not found in connected Google Calendars"),
            }

        return {
            "ok": True,
            "mode": "live",
            "status": "rescheduled",
            "send_updates": "all",
            "event_id": updated.get("id", event_id),
            "attendees": [a.get("email") for a in (updated.get("attendees") or []) if a.get("email")],
            "html_link": updated.get("htmlLink"),
        }

    def check_event_rsvp_status(self, event_id: str) -> dict[str, Any]:
        """Check Google Calendar attendees' responseStatus (accepted/declined) for an event."""
        creds = oauth_manager.get_credentials()
        if creds is None or not event_id:
            return {
                "ok": True,
                "mode": "simulated",
                "agreed": False,
                "declined": False,
                "accepted_by": [],
                "declined_by": [],
            }

        service = build("calendar", "v3", credentials=creds, cache_discovery=False)
        candidate_cals: list[str] = []
        mapped_cal = _EVENT_CALENDAR_MAP.get(event_id)
        if mapped_cal:
            candidate_cals.append(mapped_cal)
        if "primary" not in candidate_cals:
            candidate_cals.append("primary")
        try:
            cal_list = service.calendarList().list().execute()
            for c in cal_list.get("items", []):
                cid = c.get("id")
                if cid and cid not in candidate_cals:
                    candidate_cals.append(cid)
        except Exception:
            pass

        ev = None
        for cid in candidate_cals:
            try:
                ev = service.events().get(calendarId=cid, eventId=event_id).execute()
                break
            except Exception:
                continue

        if ev is None:
            return {
                "ok": False,
                "mode": "live",
                "agreed": False,
                "declined": False,
                "accepted_by": [],
                "declined_by": [],
                "note": "Event not found on Google Calendar.",
            }

        accepted_by: list[str] = []
        declined_by: list[str] = []
        for att in ev.get("attendees", []):
            if att.get("organizer") or att.get("self"):
                continue
            email = att.get("email") or "attendee"
            resp = att.get("responseStatus")
            if resp == "accepted":
                accepted_by.append(email)
            elif resp == "declined":
                declined_by.append(email)

        return {
            "ok": True,
            "mode": "live",
            "agreed": len(accepted_by) > 0 and len(declined_by) == 0,
            "declined": len(declined_by) > 0,
            "accepted_by": accepted_by,
            "declined_by": declined_by,
        }
