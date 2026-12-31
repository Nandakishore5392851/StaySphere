# StaySphere AI Features Implementation & Verification Plan (Gemini Free Tier)

This document is the complete implementation specification for adding two lightweight, read-only AI features to **StaySphere** using the **Google Gemini REST API (free tier)** over `httpx` (already in `requirements.txt`, so no new Python SDK is required):

1. **Feature #1 — Natural-Language Search-to-Filters (`POST /properties/ai-parse-search`)**
2. **Feature #3 — Property Review Summarizer with Redis Caching (`GET /properties/{property_id}/reviews/summary`)**

---

## 1. Configuration & Shared Gemini Client

### Files to Modify / Create
- `app/core/config.py`
- `.env.example`, `.env.demo.example`, `.env.production.example`
- `app/services/ai_service.py` *(new)*

### Environment & Settings (`app/core/config.py`)
Add these optional settings to `Settings`:

```python
GEMINI_API_KEY: str = Field(default="", repr=False)
GEMINI_MODEL: str = "gemini-3.5-flash-lite"
GEMINI_TIMEOUT_SECONDS: float = Field(default=10.0, ge=1.0, le=30.0)
```

- **Keep `GEMINI_API_KEY` optional** (empty string default) so existing CI, `pytest` suite, and `DEMO_MODE=True` continue working without external credentials.
- Document `GEMINI_API_KEY`, `GEMINI_MODEL`, and `GEMINI_TIMEOUT_SECONDS` in `.env.example` (leave `GEMINI_API_KEY=` blank in `.env.demo.example` and `.env.production.example`).

### Shared Gemini Service (`app/services/ai_service.py`)
Use `httpx.AsyncClient` against the Gemini REST endpoint:
- **Endpoint:** `https://generativelanguage.googleapis.com/v1beta/models/{settings.GEMINI_MODEL}:generateContent`
- **Auth header:** `x-goog-api-key: {settings.GEMINI_API_KEY}`
- **Helper functions:**
  - `is_ai_available() -> bool`: returns `bool(settings.GEMINI_API_KEY.strip()) and not settings.DEMO_MODE`.
  - `async def generate_json(system_prompt: str, user_prompt: str, response_schema: dict) -> dict`:
    - If `not is_ai_available()`, raise `HTTPException(status_code=503, detail="AI assistant is not configured")`.
    - Send JSON payload with:
      - `system_instruction`: `{"parts": [{"text": system_prompt}]}`
      - `contents`: `[{"role": "user", "parts": [{"text": user_prompt}]}]`
      - `generationConfig`:
        - `"responseMimeType": "application/json"`
        - `"responseSchema": response_schema`
        - `"temperature": 0.1`
    - Enforce `timeout=settings.GEMINI_TIMEOUT_SECONDS`.
    - **Free-tier & error handling:**
      - If Gemini returns `429` (free-tier RPM/RPD quota hit), raise `HTTPException(status_code=429, detail="AI quota temporarily exceeded. Please try again shortly.")`.
      - On `httpx.TimeoutException`, `httpx.RequestError`, non-200 upstream status, or invalid JSON in `candidates[0].content.parts[0].text`, log a redacted warning (never log `GEMINI_API_KEY`) and raise `HTTPException(status_code=503, detail="AI service temporarily unavailable")`.

---

## 2. Feature #1: Natural-Language Search-to-Filters

### Goal
Allow visitors to type a natural-language query (e.g., *"2-bedroom apartment in Riverton for rent under 700 EUR with parking and pets allowed"*) and translate it into validated `PropertySearch` parameters that populate the existing property search UI and URL filters.

### Files to Modify / Create
- `app/schemas/ai_search.py` *(new)*
- `app/services/ai_search_service.py` *(new)*
- `app/api/routers/property_listings.py`
- `app/core/property_rate_limit.py` (or a dedicated IP budget helper using `enforce_budget` + `bucket_key` from `app/core/auth_rate_limit.py`)
- `frontend/src/...` (property search page + API client)

### Schemas (`app/schemas/ai_search.py`)
```python
class AISearchRequest(BaseModel):
    query: str = Field(min_length=3, max_length=300)

class AISearchResponse(BaseModel):
    filters: PropertySearch
    applied_summary: str
```

### Service (`app/services/ai_search_service.py`)
1. Pass today's ISO date (`date.today().isoformat()`) in the system prompt so relative dates (e.g. *"next weekend"*, *"tomorrow for 3 nights"*) resolve accurately.
2. Restrict Gemini's `responseSchema` to fields that exist in `PropertySearch` (`app/schemas/property_listing.py`) and `PropertyDetails` (`app/schemas/property_details.py`):
   - `city` (string), `offer_type` (`"short_stay" | "long_term" | "sale"`), `currency` (`"EUR" | "GBP" | "USD"`), `min_price_cents` (integer), `max_price_cents` (integer), `min_area_sqm` (integer), `max_area_sqm` (integer), `rooms` (integer), `check_in` (`YYYY-MM-DD`), `check_out` (`YYYY-MM-DD`), `guests` (integer), `sort` (`"newest" | "price_asc" | "price_desc" | "area_desc"`), plus `PropertyDetails` fields (e.g. `parking`, `elevator`, `terrace`, `furnished`, `property_type`).
   - Also return `applied_summary` (a short English summary of what was understood).
3. **Critical Normalization Before `PropertySearch.model_validate()`:**
   `PropertySearch.valid_ranges()` enforces strict cross-field rules. Normalize the LLM output before constructing `PropertySearch`:
   - **Price / Sort rule:** `min_price_cents`, `max_price_cents`, or `sort` starting with `"price_"` **require** both `offer_type` and `currency` to be non-null.
     - If price bounds are present and `currency` is missing, default `currency = "EUR"` if `offer_type` is known; if `offer_type` is still `None`, drop `min_price_cents`, `max_price_cents`, and reset `sort = "newest"`.
   - **Stay availability rule:** If any of `check_in`, `check_out`, `guests` is present, `PropertySearch` requires `offer_type == "short_stay"`, all three fields present, and `1 <= (check_out - check_in).days <= 90`. If incomplete or out of range, drop `check_in`, `check_out`, and `guests`.
   - **Min/Max bounds:** If `min_price_cents > max_price_cents` or `min_area_sqm > max_area_sqm`, swap or drop the conflicting bound.
   - Force `limit=20, offset=0, map_only=False`.

### Endpoint & Rate Limiting (`app/api/routers/property_listings.py`)
- `POST /properties/ai-parse-search` → `AISearchResponse`
- Public endpoint (matches `GET /properties`).
- Protect with a Redis IP rate limit (e.g., 20 requests / 60s per IP using `enforce_budget(bucket_key("ai-search", host), 20, 60, property_action=True)`) when `APP_ENV == "production"` or `PROPERTY_RATE_LIMIT_ENABLED=True`.

### Frontend Integration
- Add a **Smart Search** input above the existing filter bar on the properties page.
- On submit, call `POST /properties/ai-parse-search`, convert non-null `filters` into URL query parameters (reusing StaySphere's existing URL-persisted search state), and trigger `GET /properties`.
- Show inline feedback for `429` (rate limit) and `503` (AI unavailable) without wiping the user's current filters.

---

## 3. Feature #3: Property Review Summarizer (with Redis Caching)

### Goal
Summarize guest reviews for a published `short_stay` property into a concise overview + pros/cons, cached in Redis (`app/core/cache.py`) and automatically invalidated when a new review is submitted.

### Files to Modify / Create
- `app/schemas/property_review.py`
- `app/services/property_review_service.py`
- `app/api/routers/property_reviews.py`
- `frontend/src/...` (listing detail page reviews section)

### Schema (`app/schemas/property_review.py`)
```python
class PropertyReviewSummaryRead(BaseModel):
    property_id: int
    review_count: int
    summary: str | None = None
    pros: list[str] = Field(default_factory=list)
    cons: list[str] = Field(default_factory=list)
    cached: bool = False
    status: Literal["ready", "insufficient_reviews", "unavailable"]
```

### Service & Redis Caching (`app/services/property_review_service.py`)
1. Define cache key helper: `review_summary_cache_key(property_id: int) -> str`:
   `f"property_review_summary:{property_id}:v1"`
2. Add `async def summarize_public(self, property_id: int, client_host: str = "unknown") -> dict`:
   - Validate listing exists, `is_published == True`, and `offer_type == "short_stay"` (otherwise raise `HTTPException(404, "Nightly listing not found")`, matching `public()`).
   - Check Redis first via `await get_cache(key)`. If found, return `{**cached_payload, "cached": True}`.
   - Query total review count and up to 30 most recent reviews with non-empty comments.
   - If `review_count < 3` or fewer than 2 non-empty comments exist:
     return `status="insufficient_reviews"`, `summary=None`, `pros=[]`, `cons=[]`, `cached=False` **without calling Gemini**.
   - If `not is_ai_available()`:
     return `status="unavailable"`, `summary=None`, `pros=[]`, `cons=[]`, `cached=False`.
   - Enforce a Redis IP rate limit on cache miss (e.g. 15 misses / 60s per IP) so bots cannot trigger repeated LLM calls.
   - Call `ai_service.generate_json(...)` with a `responseSchema` requiring:
     - `summary`: 2–3 sentence objective summary in English
     - `pros`: up to 3 short bullet strings
     - `cons`: up to 3 short bullet strings (empty list if none)
   - Store result in Redis via `await set_cache(key, payload, ttl_seconds=86400)` (24 hours) and return `{**payload, "cached": False}`.
3. **Cache Invalidation:**
   - In `PropertyReviewService.create()` (right after `await self.db.commit()`), call:
     `await delete_cache(review_summary_cache_key(stay.property_id))`

### Endpoint (`app/api/routers/property_reviews.py`)
- `GET /properties/{property_id}/reviews/summary` → `PropertyReviewSummaryRead`

### Frontend Integration
- On the listing detail page (for `short_stay` listings with `total >= 3` reviews), add a compact **"AI review summary"** button/card above the paginated review list.
- Fetch `GET /properties/{id}/reviews/summary` lazily (only when opened or when reviews load), and render `summary`, `pros`, and `cons` when `status === "ready"`.

---

## 4. Verification Plan (Automated & Live Checks)

### A. Backend Automated Tests (`pytest`)
Create `tests/test_ai_search.py` and `tests/test_review_summary.py` mocking `httpx` / `ai_service` (so CI never needs a real `GEMINI_API_KEY`):

1. **`tests/test_ai_search.py`:**
   - Unconfigured (`GEMINI_API_KEY=""`) or `DEMO_MODE=True` → `POST /properties/ai-parse-search` returns `503`.
   - Valid Gemini JSON response → returns `200` with validated `PropertySearch` fields.
   - Incomplete LLM output (e.g., `max_price_cents` without `currency`, or `check_in` without `check_out`) → normalized safely without `422`.
   - Query `< 3` chars → `422`.
   - Mocked Gemini `429` → returns `429`; mocked timeout → returns `503`.
   - Redis rate limit enabled (`PROPERTY_RATE_LIMIT_ENABLED=True`) → exceeding budget returns `429` with `Retry-After`.

2. **`tests/test_review_summary.py`:**
   - Unpublished or non-`short_stay` property → `404`.
   - Fewer than 3 reviews → `status == "insufficient_reviews"` and Gemini is **not** called.
   - `>= 3` reviews:
     - First `GET` calls Gemini once, returns `status == "ready"`, `cached == False`.
     - Second `GET` returns `cached == True` and Gemini is **not** called a second time.
   - Calling `PropertyReviewService.create()` deletes the Redis cache key, so the next `GET` recomputes (`cached == False`).

3. **Full Backend Regression:**
   - Run `ruff check .`
   - Run `pytest` (all 108+ existing tests plus new AI tests must pass).

### B. Frontend Automated Checks
- Add unit tests for Smart Search filter-to-URL mapping and the Review Summary component (`ready`, `insufficient_reviews`, `429`, `503` states).
- Run in `frontend/`:
  - `npm run lint`
  - `npm test`
  - `npm run build`
  - `npm run test:e2e` (Playwright tests with mocked `/properties/ai-parse-search` and `/properties/{id}/reviews/summary` routes).

### C. Live End-to-End Smoke Test (With Free Gemini API Key)
1. Start Postgres and Redis (`docker compose up -d`).
2. Add your free key from Google AI Studio to `.env`:
   ```env
   GEMINI_API_KEY=your-free-gemini-key
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```
3. Start the backend: `uvicorn app.main:app --reload`
4. Test **Smart Search**:
   ```bash
   curl -X POST http://localhost:8000/properties/ai-parse-search \
     -H "Content-Type: application/json" \
     -d '{"query": "2 bedroom apartment in Riverton for rent under 700 EUR"}'
   ```
   Confirm `200 OK` with valid `PropertySearch` JSON (`city: "Riverton"`, `offer_type: "long_term"`, `currency: "EUR"`, `max_price_cents: 70000`, `rooms: 2`).
5. Test **Review Summary**:
   - Call `GET http://localhost:8000/properties/{id}/reviews/summary` on a published `short_stay` listing with ≥ 3 reviews.
   - Confirm first call returns `"cached": false` and `"status": "ready"`, and second call returns `"cached": true` instantaneously.
