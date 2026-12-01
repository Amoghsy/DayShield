"""Location intelligence endpoints (device_gps and manual fallback)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import httpx
from fastapi import APIRouter, HTTPException, Query, status

from app.api.schemas.analysis import Coordinates
from app.services.observability_service import observability_hub

router = APIRouter(prefix="/api/location", tags=["Location"])

_CURRENT_LOCATION: dict[str, Any] | None = None


@router.get("/geocode", summary="Resolve a place name or address to coordinates via OpenStreetMap Nominatim")
async def geocode_location(
    query: str = Query(..., min_length=2, description="Place name or address, e.g. 'MSRIT Bengaluru'"),
) -> dict[str, Any]:
    """Geocode a human-readable place name into latitude/longitude (no API key required)."""
    url = "https://nominatim.openstreetmap.org/search"
    params = {"q": query, "format": "json", "limit": 1}
    headers = {"User-Agent": "DayShield-Hackathon/1.0"}
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(url, params=params, headers=headers)
            resp.raise_for_status()
            results = resp.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Geocoding service unavailable: {exc}",
        ) from exc

    if not results:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Could not find coordinates for '{query}'.",
        )

    hit = results[0]
    return {
        "ok": True,
        "latitude": float(hit["lat"]),
        "longitude": float(hit["lon"]),
        "label": hit.get("display_name", query),
    }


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
