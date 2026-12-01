"""User preferences and personal context management."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field


class ContactInfo(BaseModel):
    """Important contact for email/WhatsApp communications."""

    name: str
    email: str = ""
    phone: str = ""
    role: str = "contact"


class UserPreferences(BaseModel):
    """Configurable personal assistant preferences."""

    user_name: str = "Amogh"
    home_label: str = "Home (Bengaluru)"
    home_latitude: float = Field(default=12.9716, ge=-90, le=90)
    home_longitude: float = Field(default=77.5946, ge=-180, le=180)
    frequent_destination_label: str = "College / Office (Bengaluru)"
    frequent_destination_latitude: float = Field(default=13.0306, ge=-90, le=90)
    frequent_destination_longitude: float = Field(default=77.5649, ge=-180, le=180)
    transport_mode: Literal["driving", "two_wheeler", "transit", "walking"] = "driving"
    normal_travel_buffer_minutes: int = Field(default=15, ge=0, le=120)
    preferred_departure_time: str = "08:00"
    important_contacts: list[ContactInfo] = Field(
        default_factory=lambda: [
            ContactInfo(
                name="Professor / Mentor",
                email="catmog98931@gmail.com",
                phone="+919876543210",
                role="professor",
            )
        ]
    )


_PREFERENCES_STATE = UserPreferences()


def get_preferences() -> UserPreferences:
    """Return current user preferences."""
    return _PREFERENCES_STATE


def update_preferences(new_prefs: UserPreferences) -> UserPreferences:
    """Update and return user preferences."""
    global _PREFERENCES_STATE
    _PREFERENCES_STATE = new_prefs
    return _PREFERENCES_STATE
