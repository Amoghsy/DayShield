"""Weather endpoints backed by Open-Meteo (live) and manual override."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.integrations.weather_client import WeatherClient
from app.services.observability_service import observability_hub

router = APIRouter(prefix="/api/weather", tags=["Weather"])

_MANUAL_WEATHER: dict[str, Any] | None = None


class ManualWeatherRequest(BaseModel):
    """Manual weather override payload for testing."""

    condition: str = "Moderate rain"


@router.get("/current", summary="Get live Open-Meteo weather (or active manual override)")
async def get_current_weather(
    latitude: float = Query(default=12.9716, ge=-90, le=90),
    longitude: float = Query(default=77.5946, ge=-180, le=180),
    use_live: bool = Query(default=True, description="If true, clear manual override and fetch Open-Meteo"),
) -> dict[str, Any]:
    """Fetch live Open-Meteo weather for the given coordinates."""
    global _MANUAL_WEATHER
    if use_live:
        _MANUAL_WEATHER = None
    elif _MANUAL_WEATHER is not None:
        return _MANUAL_WEATHER

    res = await WeatherClient().get_current_weather(latitude, longitude)
    observability_hub.publish_activity(
        event_type="weather_updated",
        actor="open_meteo",
        status="success" if res.get("ok") else "failed",
        description=f"Weather: {res.get('summary', 'Unavailable')}",
        simulation_mode=False,
    )
    return res


@router.post("/manual", summary="Set a manual weather condition for testing")
async def set_manual_weather(body: ManualWeatherRequest) -> dict[str, Any]:
    """Set a clearly labeled manual/simulated weather condition."""
    global _MANUAL_WEATHER
    _MANUAL_WEATHER = {
        "ok": True,
        "data_source": "manual",
        "condition": body.condition,
        "summary": f"{body.condition} (manual override)",
    }
    observability_hub.publish_activity(
        event_type="weather_updated",
        actor="manual_override",
        status="success",
        description=f"Manual weather set: {body.condition}",
        simulation_mode=True,
    )
    return _MANUAL_WEATHER
