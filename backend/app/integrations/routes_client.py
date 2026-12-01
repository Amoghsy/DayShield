"""Routing adapter backed by OSRM (OpenStreetMap route estimates, no API key required)."""

from __future__ import annotations

from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from app.config import get_settings
from app.integrations.osrm_client import OSRMClient


class RoutesClient:
    """Routing adapter using OSRM for baseline and alternative route estimates."""

    def __init__(self, timeout: float = 8.0) -> None:
        self.timeout = timeout

    async def get_routes(
        self,
        origin_lat: float,
        origin_lon: float,
        dest_lat: float,
        dest_lon: float,
        alternatives: bool = True,
    ) -> dict[str, Any]:
        """Compute baseline and alternative routes via OSRM."""
        settings = get_settings()
        fetched_at = datetime.now(ZoneInfo(settings.user_timezone)).isoformat()

        osrm_res = await OSRMClient(timeout=self.timeout).get_routes(
            origin_lat, origin_lon, dest_lat, dest_lon, alternatives=alternatives
        )
        if not osrm_res.get("ok"):
            return {
                "ok": False,
                "provider": "osrm",
                "data_source": "estimated",
                "traffic_data_available": False,
                "fetched_at": fetched_at,
                "baseline_travel_minutes": None,
                "current_estimated_travel_minutes": None,
                "traffic_delay_minutes": None,
                "routes": [],
                "error": osrm_res.get("error", "OSRM routing service unavailable"),
                "limitation": "OSRM routing unavailable; live traffic incidents are not supported.",
            }

        primary = osrm_res["primary_route"]
        return {
            "ok": True,
            "provider": "osrm",
            "data_source": "estimated",
            "traffic_data_available": False,
            "fetched_at": fetched_at,
            "baseline_travel_minutes": primary["duration_minutes"],
            "current_estimated_travel_minutes": primary["duration_minutes"],
            "traffic_delay_minutes": None,
            "primary_route": primary,
            "routes": osrm_res.get("routes", []),
            "disclaimer": osrm_res.get("disclaimer"),
            "limitation": "OSRM provides route-estimate duration only; live traffic incidents are unavailable.",
        }
