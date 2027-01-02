"""Shared Google Gemini REST client for structured JSON AI features."""

import json
import logging
from typing import Any

import httpx
from fastapi import HTTPException
from starlette.requests import Request

from app.core.auth_rate_limit import bucket_key, enforce_budget
from app.core.config import settings

logger = logging.getLogger(__name__)

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"


def is_ai_available() -> bool:
    """Return True when Gemini is configured and demo mode is disabled."""
    return bool(settings.GEMINI_API_KEY.strip()) and not settings.DEMO_MODE


async def enforce_ai_rate_limit(
    request: Request,
    action: str,
    limit: int,
    seconds: int,
) -> None:
    """Enforce Redis-backed IP rate limits for AI endpoints when active."""
    if settings.APP_ENV != "production" and not settings.PROPERTY_RATE_LIMIT_ENABLED:
        return
    host = request.client.host if request.client else "unknown"
    limited = await enforce_budget(
        bucket_key(action, host),
        limit,
        seconds,
        property_action=True,
    )
    if limited is not None:
        detail = (
            "Too many AI requests. Please wait before trying again."
            if limited.status_code == 429
            else "AI rate limiter is temporarily unavailable. Please try again later."
        )
        raise HTTPException(
            status_code=limited.status_code,
            detail=detail,
            headers=dict(limited.headers),
        )


async def generate_json(
    system_prompt: str,
    user_prompt: str,
    response_schema: dict[str, Any],
) -> dict[str, Any]:
    """Call Gemini generateContent with structured JSON output."""
    if not is_ai_available():
        raise HTTPException(
            status_code=503,
            detail="AI assistant is not configured",
        )

    url = f"{GEMINI_API_BASE}/{settings.GEMINI_MODEL}:generateContent"
    payload = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "responseSchema": response_schema,
            "temperature": 0.1,
        },
    }
    headers = {
        "Content-Type": "application/json",
        "x-goog-api-key": settings.GEMINI_API_KEY.strip(),
    }

    try:
        async with httpx.AsyncClient(timeout=settings.GEMINI_TIMEOUT_SECONDS) as client:
            response = await client.post(url, json=payload, headers=headers)
    except httpx.TimeoutException as exc:
        logger.warning(
            "Gemini request timed out after %.1fs", settings.GEMINI_TIMEOUT_SECONDS
        )
        raise HTTPException(
            status_code=503,
            detail="AI service temporarily unavailable",
        ) from exc
    except httpx.RequestError as exc:
        logger.warning("Gemini request failed: %s", type(exc).__name__)
        raise HTTPException(
            status_code=503,
            detail="AI service temporarily unavailable",
        ) from exc

    if response.status_code == 429:
        raise HTTPException(
            status_code=429,
            detail="AI quota temporarily exceeded. Please try again shortly.",
        )

    if response.status_code >= 400:
        logger.warning("Gemini returned HTTP %s", response.status_code)
        raise HTTPException(
            status_code=503,
            detail="AI service temporarily unavailable",
        )

    try:
        data = response.json()
        text = data["candidates"][0]["content"]["parts"][0]["text"]
        parsed = json.loads(text)
    except (KeyError, IndexError, TypeError, ValueError) as exc:
        logger.warning(
            "Gemini returned unexpected JSON payload: %s", type(exc).__name__
        )
        raise HTTPException(
            status_code=503,
            detail="AI service temporarily unavailable",
        ) from exc

    if not isinstance(parsed, dict):
        raise HTTPException(
            status_code=503,
            detail="AI service temporarily unavailable",
        )
    return parsed
