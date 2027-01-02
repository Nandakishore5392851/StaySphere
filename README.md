# StaySphere

**A place to stay. A space to call home.**

StaySphere is a property marketplace for short stays, long-term rentals and apartment/house sales. It combines property discovery, owner publishing tools, private inquiries, nightly reservations and an original hourly booking platform.

> StaySphere is under active development and is not yet ready for unrestricted public commercial use. See [current status](#current-status).

## Features

### Property marketplace

- Search properties by city, offer type, price, area, exact room count and property details.
- Sort and compare listings, save properties and share search links or listing URLs.
- Save named searches locally or to an account, with optional matching-listing alerts.
- Search an optional privacy-controlled map and use shareable, URL-persisted filters.
- Upload up to 12 photos per listing, select a cover and manage a full-screen gallery.
- Publish or withdraw listings, preview drafts and manage property completeness hints.

### Nightly stays

- Owners configure capacity, booking windows, minimum/maximum nights, timezone, preparation gaps and seasonal rates.
- Guests check availability, receive itemized quotes and confirm whole-apartment reservations.
- PostgreSQL locking protects overlapping bookings and concurrent confirmation attempts.
- Guests cancel, request date changes and leave verified reviews after checkout.
- Owners manage reservations, availability blocks, guest details, analytics and calendar exports.
- Confirmed stays and viewings can be downloaded as `.ics` calendar events.
- Occupancy snapshots, live feeds and calendar import/synchronization tools help owners manage external calendars.

### Rentals and sales

- Tenants send rental inquiries with move-in dates, duration and private messages.
- Buyers send sale inquiries and exchange private messages with sellers.
- Owners/sellers propose viewings; participants confirm, decline or withdraw.
- Conversations retain history and unread state, with separate inquiry inboxes for each role.
- Rental terms and purchase/rental snapshots remain attached to inquiry history.
- Viewing and stay reminders are generated in-app with personal preferences.
- Rental agreements support shared proposals, rent/deposit schedules and mutually agreed early endings.

### Accounts and moderation

- Email/password login, optional Google OAuth, email verification and password recovery.
- Customer, owner and administrator roles with controlled owner-access approval.
- Account-wide session/API-key revocation and API-key management.
- Listing reports, administrator suspension/reopen decisions and owner appeals.
- Public review ratings and moderated review/report handling.
- Redis-backed limits for authentication and write-heavy property actions.

### AI features

StaySphere includes two optional features powered by Google Gemini:

- **Smart Search** converts natural-language queries into validated property filters.
- **AI Review Summary** summarizes public verified reviews for listings with enough written feedback.

AI calls are disabled when `GEMINI_API_KEY` is absent or demo mode is active. AI responses are controlled by structured schemas, Redis-backed rate limits and English fallback/error messages.

```text
2-room apartment in Riverton for rent under 700 EUR with parking
Seaside short stay for 2 guests next month
Apartment for sale with terrace and elevator
```

Configure the optional integration:

```env
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_TIMEOUT_SECONDS=10.0
```

See [AI implementation and verification plan](AI_FEATURES_IMPLEMENTATION_PLAN.md).

## Original hourly platform

The repository retains the original hourly booking application at `/booking`, including:

- Venues, resources, hourly reservations, quotes and availability.
- Favorites, resource reviews, waitlists and customer-specific blocks.
- Promotions, add-ons, staff assignments and maintenance work orders.
- Stripe-style legacy payments and signed webhook handling.
- Waivers, media, support tickets, API keys and webhook delivery management.
- Analytics pipelines, demand forecasting and CSV exports.

Nightly properties, hourly resources and the legacy payment flow are separate inventory models.

## Preview

<img src="docs/images/property-marketplace.png" alt="StaySphere property marketplace" width="780" />

Additional screenshots show advanced search, saved listings, rental conversations, confirmed viewings, gallery browsing and rental terms in [the documentation](docs/).

## Technology

| Layer | Stack |
| --- | --- |
| Frontend | React, TypeScript, Vite |
| API | Python 3.12, FastAPI, Pydantic |
| Persistence | PostgreSQL, SQLAlchemy, Alembic |
| Jobs and cache | Celery, Redis |
| AI | Google Gemini REST API |
| Storage | S3-compatible RustFS or external S3 |
| Testing | pytest, Ruff, Vitest, ESLint, TypeScript, Playwright |
| Deployment | Docker Compose, nginx, non-root production images |

## Run locally

### Docker Compose

Requirements: Docker and Docker Compose.

Create the Docker environment file and configure the services:

```powershell
Copy-Item .env.example .env.docker
docker compose up --build
docker compose exec backend alembic upgrade head
```

- Frontend: <http://localhost:5173>
- API documentation: <http://localhost:8000/docs>
- MailHog: <http://localhost:8025>
- RustFS S3 API: <http://localhost:9000>

PostgreSQL must be available on the Docker host, as described in [.env.example](.env.example). Do not commit environment files or secrets.

### Backend

Requirements: Python 3.12, PostgreSQL and Redis.

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
alembic upgrade head
uvicorn app.main:app --reload
```

### Frontend

Requirements: Node.js 22.12 or later.

```bash
cd frontend
npm ci
npm run dev
```

The Vite development server runs at <http://localhost:5173> and proxies `/api` requests to the FastAPI server.

## Validation

```powershell
# Backend
pytest
ruff check .
ruff format --check .

# Frontend
cd frontend
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Run PostgreSQL concurrency tests with:

```powershell
$env:STAY_TEST_POSTGRES = "1"
pytest tests/test_stays.py
```

## Try it

| Page | Purpose |
| --- | --- |
| `/` | Property search |
| `/properties/{id}` | Listing details, gallery and booking/inquiry |
| `/saved` | Saved listings |
| `/owner` | Listing and booking management |
| `/owner-access` | Request owner access |
| `/admin/owner-access` | Administrator approval queue |
| `/rentals` | Tenant inquiries |
| `/owner/rentals` | Owner rental replies |
| `/sales` | Buyer inquiries |
| `/owner/sales` | Seller conversations |
| `/stays` | Guest reservations |
| `/owner/stays` | Owner reservation management |
| `/owner/analytics` | Property analytics |
| `/account/security` | Session and API-key security |
| `/help` | Customer help |
| `/booking` | Original hourly booking application |

### Publish a property

1. Register and verify email, then submit an owner-access request.
2. Wait for an administrator to approve it and sign in again.
3. Open `/owner`, create a venue and add a listing.
4. Save a draft or publish it.
5. Configure nightly booking rules if required.
6. Add photos and open the listing from the property catalog.

The catalog starts empty; no live listings are seeded automatically.

## Project structure

```text
app/                  FastAPI application
alembic/              Database migrations
frontend/src/         React and TypeScript UI
frontend/e2e/         Playwright browser tests
tests/                Backend tests
docs/                 Feature and deployment guides
deploy/               Docker and production configuration
```

## Current status

The core marketplace is implemented and tested, but public launch work remains:

- HTTPS/DNS and real host acceptance.
- Persistent production services and photo storage verification.
- Backup and restore drills.
- Monitoring and operational ownership.
- Staging release and rollback processes.
- Legal/privacy/support policies.
- Real-world payment, external calendar and provider verification.
- Final hosted session, token-storage and security acceptance.

This is a portfolio/demo project until those operational gates are closed.

## API and documentation

- FastAPI interactive documentation: `/docs`
- Health: `/health`
- Database readiness: `/ready`
- [Property marketplace guide](docs/property-marketplace.md)
- [Nightly stay guide](docs/nightly-stays.md)
- [Long-term rentals](docs/long-term-rentals.md)
- [Sales inquiries](docs/sales-inquiries.md)
- [Production profile](docs/production-profile.md)
- [Account recovery](docs/account-recovery.md)
- [Email verification](docs/email-verification.md)
- [Google login setup](GOOGLE_LOGIN_SETUP.md)

## Contributor

- **VAKA NANDA KISHORE REDDY** — <nandakishorereddy.v23@iiits.in>
