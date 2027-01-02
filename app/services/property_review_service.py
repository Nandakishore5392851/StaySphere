import logging

from fastapi import HTTPException
from redis.exceptions import RedisError
from sqlalchemy import func, select

from app.core.cache import delete_cache, get_cache, set_cache
from app.models.property_listing import PropertyListing
from app.models.property_review import PropertyReview
from app.models.venue import Venue
from app.repositories.stay_repository import StayRepository
from app.services.ai_service import (
    enforce_ai_rate_limit,
    generate_json,
    is_ai_available,
)
from app.services.stay_service import StayService

logger = logging.getLogger(__name__)

REVIEW_SUMMARY_CACHE_TTL_SECONDS = 86400
MIN_REVIEWS_FOR_SUMMARY = 3
REVIEW_SUMMARY_RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "summary": {"type": "STRING"},
        "pros": {"type": "ARRAY", "items": {"type": "STRING"}},
        "cons": {"type": "ARRAY", "items": {"type": "STRING"}},
    },
    "required": ["summary", "pros", "cons"],
}


def review_summary_cache_key(property_id: int) -> str:
    return f"property_review_summary:{property_id}:v1"


class PropertyReviewService:
    def __init__(self, db):
        self.db = db

    async def owned_stay(self, stay_id, user, lock=False):
        stay = await StayRepository(self.db).get(stay_id, lock=lock)
        if stay is None or stay.user_id != user.id:
            raise HTTPException(404, "Stay not found")
        return stay

    async def mine(self, stay_id, user):
        await self.owned_stay(stay_id, user)
        return await self.db.scalar(
            select(PropertyReview).where(PropertyReview.stay_id == stay_id)
        )

    async def create(self, stay_id, data, user):
        # Same stay lock as cancellation; concurrent retries serialize here.
        stay = await self.owned_stay(stay_id, user, lock=True)
        previous = await self.db.scalar(
            select(PropertyReview).where(PropertyReview.stay_id == stay_id)
        )
        if previous:
            if (previous.rating, previous.comment) != (data.rating, data.comment):
                raise HTTPException(409, "This stay already has a review")
            return previous
        if stay.status != "confirmed" or stay.check_out >= StayService.today(
            stay.timezone
        ):
            raise HTTPException(400, "Reviews open the day after checkout")
        owner_id = await self.db.scalar(
            select(Venue.owner_id).where(Venue.id == stay.venue_id)
        )
        if owner_id == user.id:
            raise HTTPException(400, "You cannot review your own property")
        review = PropertyReview(
            stay_id=stay.id, property_id=stay.property_id, **data.model_dump()
        )
        self.db.add(review)
        await self.db.commit()
        await self.db.refresh(review)
        try:
            await delete_cache(review_summary_cache_key(stay.property_id))
        except (RedisError, OSError):
            logger.warning(
                "Failed to invalidate review summary cache for property %s",
                stay.property_id,
            )
        return review

    async def public(self, property_id, offset=0, limit=10):
        listing = await self.db.get(PropertyListing, property_id)
        if (
            listing is None
            or not listing.is_published
            or listing.offer_type != "short_stay"
        ):
            raise HTTPException(404, "Nightly listing not found")
        query = select(PropertyReview).where(PropertyReview.property_id == property_id)
        aggregate = (
            await self.db.execute(
                select(
                    func.count(PropertyReview.id), func.avg(PropertyReview.rating)
                ).where(PropertyReview.property_id == property_id)
            )
        ).one()
        items = await self.db.scalars(
            query.order_by(PropertyReview.created_at.desc(), PropertyReview.id.desc())
            .offset(offset)
            .limit(limit)
        )
        return dict(
            items=list(items.all()),
            total=aggregate[0],
            average_rating=round(aggregate[1], 2) if aggregate[1] is not None else None,
            has_next=offset + limit < aggregate[0],
        )

    async def summarize_public(self, property_id: int, request=None) -> dict:
        listing = await self.db.get(PropertyListing, property_id)
        if (
            listing is None
            or not listing.is_published
            or listing.offer_type != "short_stay"
        ):
            raise HTTPException(404, "Nightly listing not found")

        cache_key = review_summary_cache_key(property_id)
        try:
            cached_payload = await get_cache(cache_key)
        except (RedisError, OSError):
            cached_payload = None
        if isinstance(cached_payload, dict):
            return {**cached_payload, "cached": True}

        total = (
            await self.db.scalar(
                select(func.count(PropertyReview.id)).where(
                    PropertyReview.property_id == property_id
                )
            )
            or 0
        )
        rows = (
            await self.db.execute(
                select(PropertyReview.rating, PropertyReview.comment)
                .where(PropertyReview.property_id == property_id)
                .order_by(PropertyReview.created_at.desc(), PropertyReview.id.desc())
                .limit(30)
            )
        ).all()
        usable = [
            (rating, comment.strip())
            for rating, comment in rows
            if isinstance(comment, str) and comment.strip()
        ]

        if total < MIN_REVIEWS_FOR_SUMMARY or len(usable) < 2:
            return dict(
                property_id=property_id,
                review_count=total,
                summary=None,
                pros=[],
                cons=[],
                cached=False,
                status="insufficient_reviews",
            )

        if not is_ai_available():
            return dict(
                property_id=property_id,
                review_count=total,
                summary=None,
                pros=[],
                cons=[],
                cached=False,
                status="unavailable",
            )

        if request is not None:
            await enforce_ai_rate_limit(
                request, action="ai-review-summary", limit=15, seconds=60
            )

        formatted_reviews = "\n".join(
            f"- Rating {rating}/5: {comment[:400]}" for rating, comment in usable
        )
        system_prompt = (
            "You summarize verified guest reviews for a short-stay apartment listing. "
            "Respond in clear, neutral English. "
            "Return a concise 2-3 sentence summary, up to 3 short pros, "
            "and up to 3 short cons "
            "(empty list if no clear cons are mentioned). Do not invent facts."
        )
        raw = await generate_json(
            system_prompt=system_prompt,
            user_prompt=f"Guest reviews ({total} total):\n{formatted_reviews}",
            response_schema=REVIEW_SUMMARY_RESPONSE_SCHEMA,
        )
        summary_text = raw.get("summary")
        pros = [
            str(item).strip() for item in (raw.get("pros") or []) if str(item).strip()
        ][:3]
        cons = [
            str(item).strip() for item in (raw.get("cons") or []) if str(item).strip()
        ][:3]

        payload = dict(
            property_id=property_id,
            review_count=total,
            summary=summary_text.strip()
            if isinstance(summary_text, str) and summary_text.strip()
            else None,
            pros=pros,
            cons=cons,
            cached=False,
            status="ready",
        )
        try:
            await set_cache(
                cache_key, payload, ttl_seconds=REVIEW_SUMMARY_CACHE_TTL_SECONDS
            )
        except (RedisError, OSError):
            logger.warning(
                "Failed to cache review summary for property %s", property_id
            )
        return payload
