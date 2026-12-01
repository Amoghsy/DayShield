"""Weather client supporting Open-Meteo (default, no API key) and optional OpenWeatherMap."""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

import httpx

from app.config import get_settings

logger = logging.getLogger("dayshield.integrations.weather")

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
OPENWEATHER_URL = "https://api.openweathermap.org/data/2.5/weather"

WMO_WEATHER_CODES: dict[int, str] = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    61: "Light rain",
    63: "Moderate rain",
    65: "Heavy rain",
    71: "Light snow",
    80: "Light rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    95: "Thunderstorm",
}


def assess_weather_risk(
    condition: str,
    precipitation_mm: float | None = 0.0,
    wind_speed_kmh: float | None = 0.0,
    visibility_m: float | None = None,
) -> tuple[str, str]:
    """Evaluate travel weather risk from observed evidence without inventing delay minutes."""
    cond = (condition or "").lower()
    precip = float(precipitation_mm or 0.0)
    wind = float(wind_speed_kmh or 0.0)

    if any(k in cond for k in ("thunderstorm", "violent", "storm")) or precip >= 10.0 or wind >= 50.0:
        return (
            "severe",
            f"Severe weather evidence: {condition}, precipitation={precip}mm, wind={wind}km/h.",
        )
    if any(k in cond for k in ("heavy rain", "fog")) or precip >= 4.0 or (visibility_m is not None and visibility_m < 1000):
        return (
            "high",
            f"High weather travel risk: {condition}, precipitation={precip}mm"
            + (f", visibility={visibility_m}m." if visibility_m is not None else "."),
        )
    if any(k in cond for k in ("rain", "drizzle", "showers")) or precip > 0.2:
        return (
            "moderate",
            f"Moderate precipitation risk: {condition}, precipitation={precip}mm (no automatic traffic delay assumed).",
        )
    return ("low", f"Clear/normal travel weather: {condition}.")


class WeatherClient:
    """Async client for current weather and short-term forecast (OpenWeatherMap optional, Open-Meteo default)."""

    def __init__(self, base_url: str = OPEN_METEO_URL, timeout: float = 8.0) -> None:
        self.base_url = base_url
        self.timeout = timeout

    async def get_current_weather(self, latitude: float, longitude: float) -> dict[str, Any]:
        """Fetch current weather conditions from OpenWeatherMap (if configured) or Open-Meteo."""
        settings = get_settings()
        fetched_at = datetime.now(ZoneInfo(settings.user_timezone)).isoformat()

        if settings.openweather_api_key:
            try:
                async with httpx.AsyncClient(timeout=self.timeout) as client:
                    resp = await client.get(
                        OPENWEATHER_URL,
                        params={
                            "lat": latitude,
                            "lon": longitude,
                            "appid": settings.openweather_api_key,
                            "units": "metric",
                        },
                    )
                    resp.raise_for_status()
                    ow = resp.json()
                condition = (ow.get("weather") or [{}])[0].get("description", "Clear").capitalize()
                temp = ow.get("main", {}).get("temp")
                precip = float((ow.get("rain") or {}).get("1h", 0.0))
                wind_kmh = round(float(ow.get("wind", {}).get("speed", 0.0)) * 3.6, 1)
                vis_m = ow.get("visibility")
                risk, evidence = assess_weather_risk(condition, precip, wind_kmh, vis_m)
                return {
                    "ok": True,
                    "provider": "openweathermap",
                    "data_source": "live",
                    "fetched_at": fetched_at,
                    "condition": condition,
                    "temperature_c": temp,
                    "precipitation_mm": precip,
                    "wind_speed_kmh": wind_kmh,
                    "visibility_m": vis_m,
                    "weather_risk": risk,
                    "weather_evidence": evidence,
                    "summary": f"{condition}, {temp}°C (precip {precip} mm)",
                }
            except (httpx.HTTPError, ValueError, KeyError) as exc:
                logger.warning("OpenWeatherMap failed, falling back to Open-Meteo: %s", exc)

        params = {
            "latitude": latitude,
            "longitude": longitude,
            "current": "temperature_2m,precipitation,weather_code,wind_speed_10m",
        }
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                resp = await client.get(self.base_url, params=params)
                resp.raise_for_status()
                data = resp.json()

            current = data.get("current", {})
            code = int(current.get("weather_code", 0))
            condition = WMO_WEATHER_CODES.get(code, f"Weather code {code}")
            temp = current.get("temperature_2m")
            precip = current.get("precipitation", 0.0)
            wind = current.get("wind_speed_10m")
            risk, evidence = assess_weather_risk(condition, precip, wind)

            return {
                "ok": True,
                "provider": "open_meteo",
                "data_source": "live",
                "fetched_at": fetched_at,
                "condition": condition,
                "temperature_c": temp,
                "precipitation_mm": precip,
                "wind_speed_kmh": wind,
                "visibility_m": None,
                "weather_risk": risk,
                "weather_evidence": evidence,
                "summary": f"{condition}, {temp}°C (precip {precip} mm)",
            }
        except (httpx.HTTPError, ValueError, KeyError) as exc:
            logger.warning("Open-Meteo current weather failed: %s", exc)
            return {
                "ok": False,
                "provider": "open_meteo",
                "data_source": "live",
                "fetched_at": fetched_at,
                "error": f"Open-Meteo unavailable: {exc}",
                "condition": "Unknown",
                "weather_risk": "unknown",
                "weather_evidence": f"Weather provider error: {exc}",
                "summary": "Weather data unavailable",
            }

    async def get_weather_forecast(self, latitude: float, longitude: float) -> dict[str, Any]:
        """Fetch today's hourly precipitation probability & weather codes from Open-Meteo."""
        params = {
            "latitude": latitude,
            "longitude": longitude,
            "hourly": "precipitation_probability,weather_code,temperature_2m",
            "forecast_days": 1,
        }
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                resp = await client.get(self.base_url, params=params)
                resp.raise_for_status()
                data = resp.json()

            hourly = data.get("hourly", {})
            times = hourly.get("time", [])[:8]
            probs = hourly.get("precipitation_probability", [])[:8]
            codes = hourly.get("weather_code", [])[:8]
            temps = hourly.get("temperature_2m", [])[:8]

            slots = [
                {
                    "time": t,
                    "precipitation_probability": p,
                    "condition": WMO_WEATHER_CODES.get(int(c), f"Code {c}"),
                    "temperature_c": temp,
                }
                for t, p, c, temp in zip(times, probs, codes, temps)
            ]

            return {
                "ok": True,
                "data_source": "live",
                "hourly_forecast": slots,
            }
        except (httpx.HTTPError, ValueError, KeyError) as exc:
            logger.warning("Open-Meteo forecast failed: %s", exc)
            return {
                "ok": False,
                "data_source": "live",
                "error": f"Open-Meteo forecast unavailable: {exc}",
                "hourly_forecast": [],
            }
