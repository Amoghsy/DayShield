"""Location intelligence endpoints (device_gps and manual fallback)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter

from app.api.schemas.analysis import Coordinates
from app.services.observability_service import observability_hub

router = APIRouter(prefix="/api/location", tags=["Location"])

_CURRENT_LOCATION: dict[str, Any] | None = None


@router.post("/update", summary="Store device GPS or manual location context")
async def update_location(coords: Coordinates) -> dict[str, Any]:
    """Validate and store the user's current origin (device_gps or manual)."""
    global _CURRENT_LOCATION
    now_iso = coords.timestamp or datetime.now(timezone.utc).isoformat()
    _CURRENT_LOCATION = {
        "latitude": coords.latitude,
        "longitude": coords.longitude,
        "label": coords.label or ("Device GPS" if coords.source == "device_gps" else "Manual Location"),
        "source": coords.source,
        "timestamp": now_iso,
        "accuracy_meters": coords.accuracy_meters,
        "stale": False,
    }
    observability_hub.publish_activity(
        event_type="location_accepted",
        actor="location_api",
        status="success",
        description=f"Location updated ({coords.source}): {_CURRENT_LOCATION['label']}",
        simulation_mode=False,
    )
    return {"ok": True, "location": _CURRENT_LOCATION}


@router.get("/current", summary="Get the latest stored user location")
async def get_current_location() -> dict[str, Any]:
    """Return latest stored location or clearly report unavailable state."""
    if _CURRENT_LOCATION is None:
        observability_hub.publish_activity(
            event_type="location_unavailable",
            actor="location_api",
            status="pending",
            description="No user location provided yet.",
            simulation_mode=False,
        )
        return {"available": False, "location": None, "note": "No device GPS or manual location set."}
    return {"available": True, "location": _CURRENT_LOCATION}
