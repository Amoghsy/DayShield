"""Calendar API routes (read-only with date filtering)."""

from __future__ import annotations

from fastapi import APIRouter, Query

from app.integrations.google_calendar import GoogleCalendarClient

router = APIRouter(prefix="/api/calendar", tags=["Calendar"])


@router.get("/today", summary="Get calendar events for today or a selected date (YYYY-MM-DD)")
async def get_today_calendar(
    scenario: str = "scenario_a",
    date: str | None = Query(default=None, description="Optional YYYY-MM-DD date filter"),
) -> dict:
    """Return calendar events via Google Calendar API or clearly labeled sample data."""
    client = GoogleCalendarClient()
    return client.get_today_events(scenario=scenario, target_date=date)
