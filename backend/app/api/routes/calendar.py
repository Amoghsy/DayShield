"""Calendar API routes (read-only with date filtering)."""

from __future__ import annotations

from fastapi import APIRouter, Query
from fastapi.responses import Response

from app.integrations.google_calendar import GoogleCalendarClient
from app.services.ics_generator import build_demo_ics_content, build_online_meeting_ics_content

router = APIRouter(prefix="/api/calendar", tags=["Calendar"])


@router.get("/today", summary="Get calendar events for today or a selected date (YYYY-MM-DD)")
async def get_today_calendar(
    scenario: str = "scenario_a",
    date: str | None = Query(default=None, description="Optional YYYY-MM-DD date filter"),
    days: int = Query(default=1, ge=1, le=7, description="Number of days to fetch starting from date"),
) -> dict:
    """Return calendar events via Google Calendar API or clearly labeled sample data."""
    client = GoogleCalendarClient()
    return client.get_today_events(scenario=scenario, target_date=date, days=days)


@router.get("/demo-ics", summary="Download RFC 5545 Google Calendar test events (.ics)")
async def download_demo_ics() -> Response:
    """Generate and return a downloadable .ics file relative to current Asia/Kolkata time."""
    ics_content, _ = build_demo_ics_content()
    return Response(
        content=ics_content,
        media_type="text/calendar; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="DayShield_Live_Test_Events.ics"'
        },
    )


@router.get("/online-demo-ics", summary="Download RFC 5545 Online Meeting test events (.ics)")
async def download_online_demo_ics() -> Response:
    """Generate and return a downloadable .ics file for Online Meeting delay & rescheduling."""
    ics_content, _ = build_online_meeting_ics_content()
    return Response(
        content=ics_content,
        media_type="text/calendar; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="DayShield_Online_Meeting_Test_Events.ics"'
        },
    )
