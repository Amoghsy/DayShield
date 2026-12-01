"""Pydantic schemas for Full-Day Multi-Event Schedule, Journeys, and Cascading Recovery."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field


class LocationPoint(BaseModel):
    """Geographic location with source and freshness metadata."""

    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    label: str = ""
    source: Literal["gps", "manual", "event", "unknown"] = "manual"
    updated_at: datetime | None = None


EventStatus = Literal[
    "on_time",
    "at_risk",
    "infeasible",
    "overlapping",
    "needs_reschedule",
    "unchanged",
]


class DayEvent(BaseModel):
    """A single calendar or manual event in the user's full-day timeline."""

    event_id: str
    title: str
    start_time: str  # ISO 8601 datetime string
    end_time: str    # ISO 8601 datetime string
    timezone: str = "Asia/Kolkata"
    location: str = ""
    location_point: LocationPoint | None = None
    is_online: bool = False
    is_fixed: bool = False
    flexibility: Literal["fixed", "semi_flexible", "flexible"] = "flexible"
    priority_score: int = Field(default=50, ge=0, le=100)
    priority_tier: Literal["critical", "high", "medium", "low"] = "medium"
    prep_buffer_minutes: int = Field(default=0, ge=0)
    travel_buffer_minutes: int = Field(default=5, ge=0)
    source: Literal["manual", "google_calendar", "sample"] = "manual"
    attendees: list[str] = Field(default_factory=list)
    notes: str = ""
    status: EventStatus = "unchanged"
    predicted_arrival_time: str | None = None
    minutes_late: int = Field(default=0, ge=0)
    conflict_with: list[str] = Field(default_factory=list)


class JourneySegment(BaseModel):
    """Journey between two consecutive in-person events (or current location -> first event)."""

    journey_id: str
    from_event_id: str | None = None
    to_event_id: str
    origin_label: str
    destination_label: str
    distance_km: float | None = None
    baseline_duration_minutes: int | None = None
    estimated_duration_minutes: int | None = None
    traffic_delay_minutes: int = 0
    weather_condition: str = "Unknown"
    weather_delay_minutes: int = 0
    data_source: Literal["live", "estimated", "simulated", "unavailable"] = "estimated"
    weather_stale: bool = False
    traffic_available: bool = False
    required_departure_time: str | None = None
    available_gap_minutes: int | None = None
    feasible: bool = True
    feasibility_reason: str = ""
    cascade_impact_event_ids: list[str] = Field(default_factory=list)


class DisruptionInput(BaseModel):
    """A disruption event affecting a journey or calendar commitment."""

    disruption_id: str
    source_type: Literal[
        "traffic", "weather", "overrun", "cancellation", "route_unavailable", "manual"
    ]
    affected_event_id: str | None = None
    delay_minutes: int = Field(default=0, ge=0)
    weather_condition: str | None = None
    notes: str = ""
    resolved: bool = False


class MovedEventProposal(BaseModel):
    """Proposed reschedule for a flexible event (never committed without approval)."""

    event_id: str
    title: str
    original_start: str
    original_end: str
    proposed_start: str
    proposed_end: str
    reason: str


class RecoveryOption(BaseModel):
    """A full-day recovery plan option with trade-offs."""

    option_id: str
    label: str
    score: float
    total_lateness_minutes: int
    moved_events: list[MovedEventProposal] = Field(default_factory=list)
    protected_event_ids: list[str] = Field(default_factory=list)
    downstream_warnings: list[str] = Field(default_factory=list)
    trade_offs: str = ""
    requires_approval: bool = True


class FullDayItineraryRequest(BaseModel):
    """Request to build or evaluate a full-day itinerary."""

    current_location: LocationPoint | None = None
    gps_permission_denied: bool = False
    include_google_calendar: bool = False
    manual_events: list[DayEvent] = Field(default_factory=list)


class FullDayItineraryResponse(BaseModel):
    """Complete full-day schedule, journeys, conflicts, and recovery options."""

    itinerary_id: str
    schedule_date: str
    timezone: str
    current_location: LocationPoint | None = None
    events: list[DayEvent]
    journeys: list[JourneySegment]
    disruptions: list[DisruptionInput] = Field(default_factory=list)
    conflicts: list[str] = Field(default_factory=list)
    recovery_options: list[RecoveryOption] = Field(default_factory=list)
    recommended_option_id: str | None = None
    approval_status: Literal["pending", "approved", "rejected"] = "pending"
    execution_status: Literal["not_executed", "partial_failure", "executed"] = "not_executed"
    original_snapshot: list[DayEvent] = Field(default_factory=list)


class PlanApprovalRequest(BaseModel):
    """Approve or reject a proposed recovery option."""

    option_id: str
    decision: Literal["approved", "rejected"]
    reason: str = ""
    notify_whatsapp_to: str | None = None


class PlanExecuteRequest(BaseModel):
    """Execute an approved recovery option (and optional WhatsApp notification)."""

    option_id: str
    notify_whatsapp_to: str | None = None
