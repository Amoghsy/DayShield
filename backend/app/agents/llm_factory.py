"""LLM factory configuring Gemini with automatic HTTP retry on transient 503/429 errors."""

from __future__ import annotations

from google.adk.models.base_llm import BaseLlm
from google.adk.models.google_llm import Gemini
from google.genai import types

from app.config import get_settings


def resolve_llm(model: str | BaseLlm | None = None) -> BaseLlm:
    """Return a BaseLlm instance (wrapping model strings in Gemini with retry_options)."""
    if isinstance(model, BaseLlm):
        return model

    settings = get_settings()
    model_name = model or settings.gemini_model
    return Gemini(
        model=model_name,
        retry_options=types.HttpRetryOptions(
            attempts=5,
            initial_delay=1.0,
            max_delay=10.0,
            exp_base=2.0,
            http_status_codes=[429, 500, 502, 503, 504],
        ),
    )
