"""RFC 5545 Google Calendar (.ics) generator for DayShield live & simulation testing."""

from __future__ import annotations

from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

TZ_NAME = "Asia/Kolkata"
DEMO_ICS_PATH = Path(__file__).resolve().parents[2] / "demo_data" / "DayShield_Live_Test_Events.ics"
ONLINE_DEMO_ICS_PATH = Path(__file__).resolve().parents[2] / "demo_data" / "DayShield_Online_Meeting_Test_Events.ics"


def _escape_ics_text(text: str) -> str:
    """Escape special characters per RFC 5545 Section 3.3.11."""
    return (
        text.replace("\\", "\\\\")
        .replace(";", "\\;")
        .replace(",", "\\,")
        .replace("\r\n", "\\n")
        .replace("\n", "\\n")
    )


def _fmt_local(dt: datetime) -> str:
    return dt.strftime("%Y%m%dT%H%M%S")


def _fmt_utc(dt: datetime) -> str:
    return dt.astimezone(ZoneInfo("UTC")).strftime("%Y%m%dT%H%M%SZ")


def build_demo_ics_content(now_ist: datetime | None = None) -> tuple[str, str]:
    """Build an RFC 5545 .ics string relative to current Asia/Kolkata time.

    Returns (ics_content, schedule_date_iso).
    """
    tz = ZoneInfo(TZ_NAME)
    now = now_ist.astimezone(tz) if now_ist else datetime.now(tz)

    # If current time is late evening/night (>= 19:00), schedule a full actionable test day tomorrow.
    if now.hour >= 19:
        base_date = (now + timedelta(days=1)).date()
        first_start = datetime(base_date.year, base_date.month, base_date.day, 9, 0, tzinfo=tz)
    else:
        base_date = now.date()
        # Round up to next 15-minute mark + 45 mins so the first event is actionable
        minute_block = ((now.minute // 15) + 1) * 15
        rounded = now.replace(minute=0, second=0, microsecond=0) + timedelta(minutes=minute_block)
        first_start = rounded + timedelta(minutes=45)

    dtstamp = _fmt_utc(now)

    events = [
        {
            "uid": "dayshield-demo-lecture-001@dayshield.local",
            "start": first_start,
            "end": first_start + timedelta(minutes=60),
            "summary": "College Lecture: Distributed Systems [Demo]",
            "location": "Demo Venue: MSRIT Lecture Hall Complex, Bengaluru (replace with your destination)",
            "description": (
                "DayShield Test Event 1 (Fixed Lecture). "
                "Note: Calendar provides event context only; weather & route estimates come from live providers or controlled simulation."
            ),
        },
        {
            "uid": "dayshield-demo-project-002@dayshield.local",
            "start": first_start + timedelta(minutes=75),
            "end": first_start + timedelta(minutes=135),
            "summary": "Project Team Meeting [Demo]",
            "location": "Demo Venue: MSRIT Innovation Lab, Bengaluru (replace with your destination)",
            "description": (
                "DayShield Test Event 2 (Physical Meeting). "
                "15-minute travel gap after Lecture to test commute buffer and delay detection."
            ),
        },
        {
            "uid": "dayshield-demo-appointment-003@dayshield.local",
            "start": first_start + timedelta(minutes=150),
            "end": first_start + timedelta(minutes=195),
            "summary": "Time-Sensitive Advisor Appointment (15m Buffer Required) [Demo]",
            "location": "Demo Venue: Campus Admin Block, Bengaluru (replace with your destination)",
            "description": (
                "DayShield Test Event 3 (High Priority / Time-Sensitive). "
                "Requires a 15-minute arrival buffer. Protected commitment for Recovery Agent testing."
            ),
        },
        {
            "uid": "dayshield-demo-flexible-004@dayshield.local",
            "start": first_start + timedelta(minutes=300),
            "end": first_start + timedelta(minutes=390),
            "summary": "Flexible Project Work Block [Demo - Reschedulable]",
            "location": "Demo Venue: Study / Co-Working Space (replace with your destination)",
            "description": (
                "DayShield Test Event 4 (Flexible Task). "
                "Can be rescheduled by the Recovery Agent into a conflict-free slot."
            ),
        },
        {
            "uid": "dayshield-demo-review-005@dayshield.local",
            "start": first_start + timedelta(minutes=375),
            "end": first_start + timedelta(minutes=435),
            "summary": "Mentor & Client Review Sync [Demo]",
            "location": "Demo Venue: Conference Room B / Google Meet (replace with your destination)",
            "description": (
                "DayShield Test Event 5 (Subsequent Meeting). "
                "Intentionally overlaps the Flexible Project Work Block by 15 minutes to test conflict + recovery planning."
            ),
        },
    ]

    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//DayShield//Live Test Calendar//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "X-WR-CALNAME:DayShield Testing",
        "X-WR-TIMEZONE:Asia/Kolkata",
        "BEGIN:VTIMEZONE",
        "TZID:Asia/Kolkata",
        "X-LIC-LOCATION:Asia/Kolkata",
        "BEGIN:STANDARD",
        "TZOFFSETFROM:+0530",
        "TZOFFSETTO:+0530",
        "TZNAME:IST",
        "DTSTART:19700101T000000",
        "END:STANDARD",
        "END:VTIMEZONE",
    ]

    for ev in events:
        lines.extend(
            [
                "BEGIN:VEVENT",
                f"UID:{ev['uid']}",
                f"DTSTAMP:{dtstamp}",
                f"DTSTART;TZID={TZ_NAME}:{_fmt_local(ev['start'])}",
                f"DTEND;TZID={TZ_NAME}:{_fmt_local(ev['end'])}",
                f"SUMMARY:{_escape_ics_text(ev['summary'])}",
                f"LOCATION:{_escape_ics_text(ev['location'])}",
                f"DESCRIPTION:{_escape_ics_text(ev['description'])}",
                "STATUS:CONFIRMED",
                "END:VEVENT",
            ]
        )

    lines.append("END:VCALENDAR")
    return "\r\n".join(lines) + "\r\n", base_date.isoformat()


def write_demo_ics_file(path: Path = DEMO_ICS_PATH) -> tuple[Path, str]:
    """Generate and save the .ics file to disk, returning (path, schedule_date_iso)."""
    content, schedule_date = build_demo_ics_content()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content.encode("utf-8"))
    return path, schedule_date


def build_online_meeting_ics_content(now_ist: datetime | None = None) -> tuple[str, str]:
    """Build an RFC 5545 .ics file for Online Meeting delay starting shortly after current IST time."""
    tz = ZoneInfo(TZ_NAME)
    now = now_ist.astimezone(tz) if now_ist else datetime.now(tz)

    base_date = now.date()
    minute_block = ((now.minute // 15) + 1) * 15
    rounded = now.replace(minute=0, second=0, microsecond=0) + timedelta(minutes=minute_block)
    first_start = rounded + timedelta(minutes=15)

    dtstamp = _fmt_utc(now)

    events = [
        {
            "uid": "dayshield-online-sprint-001@dayshield.local",
            "start": first_start,
            "end": first_start + timedelta(minutes=60),
            "summary": "Online Sprint Planning (Google Meet) [Demo]",
            "location": "Online - Google Meet",
            "description": (
                "DayShield Online Meeting Test Event 1 (Reschedulable Internal Sync). "
                "When delayed, DayShield should notify all attendees (with user approval) and "
                "propose rescheduling into an available free slot (e.g. 10:00-11:00 or 12:00-14:00)."
            ),
            "attendees": [
                ("Catmog", "catmog98931@gmail.com"),
                ("Amogh", "amoghsys891@gmail.com"),
            ],
        },
        {
            "uid": "dayshield-online-arch-002@dayshield.local",
            "start": first_start + timedelta(minutes=120),
            "end": first_start + timedelta(minutes=180),
            "summary": "Online Internal Architecture Sync (Google Meet) [Demo]",
            "location": "Online - Google Meet",
            "description": (
                "DayShield Online Meeting Test Event 2 (Reschedulable Internal Sync). Leaves 10:00-11:00 and 12:00-14:00 open as free slots."
            ),
            "attendees": [
                ("Catmog", "catmog98931@gmail.com"),
                ("Amogh", "amoghsys891@gmail.com"),
            ],
        },
        {
            "uid": "dayshield-online-retro-003@dayshield.local",
            "start": first_start + timedelta(minutes=300),
            "end": first_start + timedelta(minutes=360),
            "summary": "Online Internal Team Retro Sync (Google Meet) [Demo]",
            "location": "Online - Google Meet",
            "description": (
                "DayShield Online Meeting Test Event 3 (Reschedulable Internal Sync). Leaves 15:00-17:00 open as a free slot for rescheduling."
            ),
            "attendees": [
                ("Catmog", "catmog98931@gmail.com"),
                ("Amogh", "amoghsys891@gmail.com"),
            ],
        },
    ]

    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//DayShield//Online Meeting Test Calendar//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "X-WR-CALNAME:DayShield Online Meeting Testing",
        "X-WR-TIMEZONE:Asia/Kolkata",
        "BEGIN:VTIMEZONE",
        "TZID:Asia/Kolkata",
        "X-LIC-LOCATION:Asia/Kolkata",
        "BEGIN:STANDARD",
        "TZOFFSETFROM:+0530",
        "TZOFFSETTO:+0530",
        "TZNAME:IST",
        "DTSTART:19700101T000000",
        "END:STANDARD",
        "END:VTIMEZONE",
    ]

    for ev in events:
        lines.extend(
            [
                "BEGIN:VEVENT",
                f"UID:{ev['uid']}",
                f"DTSTAMP:{dtstamp}",
                f"DTSTART;TZID={TZ_NAME}:{_fmt_local(ev['start'])}",
                f"DTEND;TZID={TZ_NAME}:{_fmt_local(ev['end'])}",
                f"SUMMARY:{_escape_ics_text(ev['summary'])}",
                f"LOCATION:{_escape_ics_text(ev['location'])}",
                f"DESCRIPTION:{_escape_ics_text(ev['description'])}",
                "STATUS:CONFIRMED",
            ]
        )
        for cname, email in ev["attendees"]:
            lines.append(f"ATTENDEE;CN={_escape_ics_text(cname)};RSVP=TRUE:mailto:{email}")
        lines.append("END:VEVENT")

    lines.append("END:VCALENDAR")
    return "\r\n".join(lines) + "\r\n", base_date.isoformat()


def write_online_meeting_ics_file(path: Path = ONLINE_DEMO_ICS_PATH) -> tuple[Path, str]:
    """Generate and save the Online Meeting .ics file to disk."""
    content, schedule_date = build_online_meeting_ics_content()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content.encode("utf-8"))
    return path, schedule_date
