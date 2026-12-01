"""User preferences API endpoints."""

from __future__ import annotations

from fastapi import APIRouter

from app.services.preferences_service import (
    UserPreferences,
    get_preferences,
    update_preferences,
)

router = APIRouter(prefix="/api/preferences", tags=["Preferences"])


@router.get("", response_model=UserPreferences, summary="Get user location & communication preferences")
async def read_preferences() -> UserPreferences:
    """Return configured home/destination, transport mode, buffers, and contacts."""
    return get_preferences()


@router.put("", response_model=UserPreferences, summary="Update user preferences")
async def save_preferences(body: UserPreferences) -> UserPreferences:
    """Update user preferences."""
    return update_preferences(body)
