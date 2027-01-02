"""Translate natural-language property queries into validated PropertySearch filters."""

from datetime import date
from typing import Any

from pydantic import ValidationError

from app.schemas.ai_search import AISearchResponse
from app.schemas.property_listing import PropertySearch
from app.services.ai_service import generate_json

AI_SEARCH_RESPONSE_SCHEMA: dict[str, Any] = {
    "type": "OBJECT",
    "properties": {
        "city": {"type": "STRING", "nullable": True},
        "offer_type": {
            "type": "STRING",
            "enum": ["short_stay", "long_term", "sale"],
            "nullable": True,
        },
        "currency": {
            "type": "STRING",
            "enum": ["EUR", "GBP", "USD"],
            "nullable": True,
        },
        "min_price_cents": {"type": "INTEGER", "nullable": True},
        "max_price_cents": {"type": "INTEGER", "nullable": True},
        "min_area_sqm": {"type": "INTEGER", "nullable": True},
        "max_area_sqm": {"type": "INTEGER", "nullable": True},
        "rooms": {"type": "INTEGER", "nullable": True},
        "check_in": {"type": "STRING", "nullable": True},
        "check_out": {"type": "STRING", "nullable": True},
        "guests": {"type": "INTEGER", "nullable": True},
        "sort": {
            "type": "STRING",
            "enum": ["newest", "price_asc", "price_desc", "area_desc"],
            "nullable": True,
        },
        "property_type": {
            "type": "STRING",
            "enum": ["apartment", "house"],
            "nullable": True,
        },
        "neighborhood": {"type": "STRING", "nullable": True},
        "floor": {"type": "INTEGER", "nullable": True},
        "heating": {
            "type": "STRING",
            "enum": [
                "district",
                "electric",
                "gas",
                "heat_pump",
                "solid_fuel",
                "other",
            ],
            "nullable": True,
        },
        "furnishing": {
            "type": "STRING",
            "enum": ["furnished", "partial", "unfurnished"],
            "nullable": True,
        },
        "has_elevator": {"type": "BOOLEAN", "nullable": True},
        "has_parking": {"type": "BOOLEAN", "nullable": True},
        "has_terrace": {"type": "BOOLEAN", "nullable": True},
        "applied_summary": {"type": "STRING"},
    },
    "required": ["applied_summary"],
}


def _parse_iso_date(value: Any) -> date | None:
    if isinstance(value, date):
        return value
    if isinstance(value, str) and value.strip():
        try:
            return date.fromisoformat(value.strip())
        except ValueError:
            return None
    return None


def normalize_search_payload(raw: dict[str, Any]) -> PropertySearch:
    """Normalize LLM output so cross-field PropertySearch validators always succeed."""
    data: dict[str, Any] = {}

    city = raw.get("city")
    if isinstance(city, str) and city.strip():
        data["city"] = city.strip()[:100]

    offer_type = raw.get("offer_type")
    if offer_type in ("short_stay", "long_term", "sale"):
        data["offer_type"] = offer_type

    currency = raw.get("currency")
    if currency in ("EUR", "GBP", "USD"):
        data["currency"] = currency

    for int_field, low, high in (
        ("min_price_cents", 0, 1000000000000),
        ("max_price_cents", 0, 1000000000000),
        ("min_area_sqm", 1, 100000),
        ("max_area_sqm", 1, 100000),
        ("rooms", 0, 100),
        ("guests", 1, 100),
        ("floor", -2, 200),
    ):
        val = raw.get(int_field)
        if isinstance(val, int) and not isinstance(val, bool) and low <= val <= high:
            data[int_field] = val

    sort = raw.get("sort")
    if sort in ("newest", "price_asc", "price_desc", "area_desc"):
        data["sort"] = sort

    if raw.get("property_type") in ("apartment", "house"):
        data["property_type"] = raw["property_type"]

    neighborhood = raw.get("neighborhood")
    if isinstance(neighborhood, str) and neighborhood.strip():
        data["neighborhood"] = neighborhood.strip()[:100]

    if raw.get("heating") in (
        "district",
        "electric",
        "gas",
        "heat_pump",
        "solid_fuel",
        "other",
    ):
        data["heating"] = raw["heating"]

    if raw.get("furnishing") in ("furnished", "partial", "unfurnished"):
        data["furnishing"] = raw["furnishing"]

    for bool_field in ("has_elevator", "has_parking", "has_terrace"):
        if isinstance(raw.get(bool_field), bool):
            data[bool_field] = raw[bool_field]

    check_in = _parse_iso_date(raw.get("check_in"))
    check_out = _parse_iso_date(raw.get("check_out"))
    guests = data.get("guests")

    # Availability search requires short_stay, check_in, check_out (1-90 nights),
    # and guests.
    if (
        data.get("offer_type") == "short_stay"
        and check_in is not None
        and check_out is not None
        and guests is not None
        and 1 <= (check_out - check_in).days <= 90
    ):
        data["check_in"] = check_in
        data["check_out"] = check_out
    else:
        data.pop("guests", None)

    # Swap inverted min/max bounds instead of failing validation.
    for low_key, high_key in (
        ("min_price_cents", "max_price_cents"),
        ("min_area_sqm", "max_area_sqm"),
    ):
        if low_key in data and high_key in data and data[low_key] > data[high_key]:
            data[low_key], data[high_key] = data[high_key], data[low_key]

    # Price filters and price_* sorting require both offer_type and currency.
    has_price_filter = (
        "min_price_cents" in data
        or "max_price_cents" in data
        or str(data.get("sort", "")).startswith("price_")
    )
    if has_price_filter:
        if "offer_type" not in data:
            data.pop("min_price_cents", None)
            data.pop("max_price_cents", None)
            if str(data.get("sort", "")).startswith("price_"):
                data["sort"] = "newest"
        elif "currency" not in data:
            data["currency"] = "EUR"

    try:
        return PropertySearch.model_validate(data)
    except ValidationError:
        return PropertySearch()


async def parse_natural_language_search(query: str) -> AISearchResponse:
    """Parse a natural-language search query into property filters."""
    today = date.today().isoformat()
    system_prompt = (
        "You convert real-estate and short-stay property search queries into "
        "structured JSON filters. "
        f"Today's date is {today}. "
        "Rules: "
        "1. Convert prices into integer cents (multiply amount by 100, "
        "e.g. 700 EUR -> 70000). "
        "2. Use offer_type='short_stay' for nightly stays/vacations/weekends, "
        "'long_term' for monthly rentals, "
        "and 'sale' for buying. "
        "3. Only set check_in and check_out (YYYY-MM-DD) and guests when "
        "offer_type is 'short_stay'. "
        "4. Only include fields clearly implied by the query; "
        "leave everything else null. "
        "5. Provide a concise English applied_summary describing the extracted filters."
    )
    raw = await generate_json(
        system_prompt=system_prompt,
        user_prompt=query,
        response_schema=AI_SEARCH_RESPONSE_SCHEMA,
    )
    filters = normalize_search_payload(raw)
    summary = raw.get("applied_summary")
    applied_summary = (
        summary.strip()
        if isinstance(summary, str) and summary.strip()
        else "Applied AI search filters."
    )
    return AISearchResponse(filters=filters, applied_summary=applied_summary)
