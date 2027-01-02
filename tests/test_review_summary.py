from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException

from app.core.config import settings
from app.models.property_review import PropertyReview
from app.services.property_review_service import (
    PropertyReviewService,
    review_summary_cache_key,
)
from tests import test_stays
from tests.test_property_reviews import completed, review_data

service = test_stays.service


@pytest.fixture
def reviews(service):
    PropertyReview.__table__.create(service.repository.db.add.__self__.get_bind())
    return PropertyReviewService(service.repository.db)


@pytest.mark.asyncio
async def test_review_summary_insufficient_reviews_skips_llm(reviews, monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(settings, "DEMO_MODE", False)
    monkeypatch.setattr(
        "app.services.property_review_service.get_cache",
        AsyncMock(return_value=None),
    )
    mock_llm = AsyncMock()
    monkeypatch.setattr("app.services.property_review_service.generate_json", mock_llm)

    summary = await reviews.summarize_public(1)
    assert summary["status"] == "insufficient_reviews"
    assert summary["review_count"] == 0
    assert summary["cached"] is False
    mock_llm.assert_not_called()


@pytest.mark.asyncio
async def test_review_summary_unpublished_raises_404(reviews):
    with pytest.raises(HTTPException) as exc:
        await reviews.summarize_public(999999)
    assert exc.value.status_code == 404


@pytest.mark.asyncio
async def test_review_summary_caches_and_invalidates_on_create(
    service, reviews, monkeypatch
):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(settings, "DEMO_MODE", False)

    fake_redis: dict[str, dict] = {}

    async def fake_get_cache(key: str):
        return fake_redis.get(key)

    async def fake_set_cache(key: str, value: dict, ttl_seconds: int | None = None):
        fake_redis[key] = value

    async def fake_delete_cache(key: str):
        fake_redis.pop(key, None)

    monkeypatch.setattr(
        "app.services.property_review_service.get_cache", fake_get_cache
    )
    monkeypatch.setattr(
        "app.services.property_review_service.set_cache", fake_set_cache
    )
    monkeypatch.setattr(
        "app.services.property_review_service.delete_cache", fake_delete_cache
    )

    mock_llm = AsyncMock(
        return_value={
            "summary": "Guests loved the location and cleanliness.",
            "pros": ["Great location", "Very clean"],
            "cons": [],
        }
    )
    monkeypatch.setattr("app.services.property_review_service.generate_json", mock_llm)

    for rating, comment in (
        (5, "Great apartment in the city center, super clean."),
        (5, "Quiet building and smooth check-in process."),
        (4, "Comfortable bed and good Wi-Fi connection."),
    ):
        stay = await completed(service)
        await reviews.create(
            stay.id,
            review_data(rating=rating, comment=comment),
            test_stays.GUEST,
        )

    first = await reviews.summarize_public(1)
    assert first["status"] == "ready"
    assert first["cached"] is False
    assert first["review_count"] == 3
    assert first["pros"] == ["Great location", "Very clean"]
    assert mock_llm.call_count == 1
    assert review_summary_cache_key(1) in fake_redis

    # Second call must hit Redis cache without calling Gemini again.
    second = await reviews.summarize_public(1)
    assert second["cached"] is True
    assert second["summary"] == first["summary"]
    assert mock_llm.call_count == 1

    # Creating a 4th review must invalidate the cached summary.
    fourth = await completed(service)
    await reviews.create(
        fourth.id,
        review_data(rating=5, comment="Everything was spotless and host was helpful."),
        test_stays.GUEST,
    )
    assert review_summary_cache_key(1) not in fake_redis
