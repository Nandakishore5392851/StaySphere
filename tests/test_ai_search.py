from datetime import date, timedelta
from unittest.mock import AsyncMock

import pytest
from fastapi.responses import JSONResponse
from httpx import ASGITransport, AsyncClient

from app.core.config import settings
from app.main import app
from app.services.ai_search_service import (
    normalize_search_payload,
    parse_natural_language_search,
)


def test_normalize_search_payload_handles_incomplete_price_and_dates():
    # Price filter without offer_type is dropped to satisfy PropertySearch validator.
    dropped = normalize_search_payload(
        {"city": "Riverton", "max_price_cents": 70000, "sort": "price_asc"}
    )
    assert dropped.city == "Riverton"
    assert dropped.max_price_cents is None
    assert dropped.sort == "newest"

    # Price filter with offer_type but missing currency defaults currency to EUR.
    defaulted = normalize_search_payload(
        {"offer_type": "long_term", "max_price_cents": 70000}
    )
    assert defaulted.offer_type == "long_term"
    assert defaulted.currency == "EUR"
    assert defaulted.max_price_cents == 70000

    # Incomplete stay dates without short_stay or guests are safely omitted.
    no_dates = normalize_search_payload(
        {"offer_type": "long_term", "check_in": "2027-01-10", "guests": 2}
    )
    assert no_dates.check_in is None
    assert no_dates.guests is None

    # Valid short_stay dates and inverted area bounds are normalized.
    tomorrow = date.today() + timedelta(days=1)
    checkout = tomorrow + timedelta(days=3)
    valid = normalize_search_payload(
        {
            "offer_type": "short_stay",
            "check_in": tomorrow.isoformat(),
            "check_out": checkout.isoformat(),
            "guests": 2,
            "min_area_sqm": 80,
            "max_area_sqm": 40,
        }
    )
    assert valid.check_in == tomorrow
    assert valid.check_out == checkout
    assert valid.min_area_sqm == 40
    assert valid.max_area_sqm == 80


@pytest.mark.asyncio
async def test_ai_parse_search_requires_configured_gemini(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")
    monkeypatch.setattr(settings, "DEMO_MODE", False)

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://testserver"
    ) as client:
        res = await client.post(
            "/properties/ai-parse-search",
            json={"query": "2 bedroom apartment in Riverton"},
        )
    assert res.status_code == 503


@pytest.mark.asyncio
async def test_ai_parse_search_success_and_validation(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(settings, "DEMO_MODE", False)
    monkeypatch.setattr(settings, "PROPERTY_RATE_LIMIT_ENABLED", False)

    mock_gen = AsyncMock(
        return_value={
            "city": "Riverton",
            "offer_type": "long_term",
            "currency": "EUR",
            "max_price_cents": 70000,
            "rooms": 2,
            "has_parking": True,
            "applied_summary": (
                "Long-term rentals in Riverton up to 700 EUR with 2 rooms and parking."
            ),
        }
    )
    monkeypatch.setattr("app.services.ai_search_service.generate_json", mock_gen)

    query = "2 room apartment in Riverton for rent under 700 EUR with parking"
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://testserver"
    ) as client:
        res = await client.post(
            "/properties/ai-parse-search",
            json={"query": query},
        )
        short = await client.post("/properties/ai-parse-search", json={"query": "hi"})

    assert res.status_code == 200
    body = res.json()
    assert body["filters"]["city"] == "Riverton"
    assert body["filters"]["offer_type"] == "long_term"
    assert body["filters"]["max_price_cents"] == 70000
    assert body["filters"]["has_parking"] is True
    assert "Riverton" in body["applied_summary"]
    assert short.status_code == 422


@pytest.mark.asyncio
async def test_ai_parse_search_rate_limit(monkeypatch):
    monkeypatch.setattr(settings, "PROPERTY_RATE_LIMIT_ENABLED", True)
    monkeypatch.setattr(settings, "APP_ENV", "test")

    limited_response = JSONResponse(
        {"detail": "Too many requests"},
        status_code=429,
        headers={"Retry-After": "12", "Cache-Control": "no-store"},
    )
    monkeypatch.setattr(
        "app.services.ai_service.enforce_budget",
        AsyncMock(return_value=limited_response),
    )

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://testserver"
    ) as client:
        res = await client.post(
            "/properties/ai-parse-search",
            json={"query": "Apartment in Northport"},
        )
    assert res.status_code == 429
    assert res.headers["Retry-After"] == "12"


@pytest.mark.asyncio
async def test_parse_natural_language_search_direct(monkeypatch):
    monkeypatch.setattr(
        "app.services.ai_search_service.generate_json",
        AsyncMock(
            return_value={"city": "Northport", "applied_summary": "City: Northport"}
        ),
    )
    result = await parse_natural_language_search("apartment in Northport")
    assert result.filters.city == "Northport"
    assert result.applied_summary == "City: Northport"
