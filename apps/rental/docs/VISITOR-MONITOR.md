# Visitor monitor (admin)

Sherman and other **ADMIN** users can review public-site traffic at **`/rental/admin/visitors`**.

## Why one admin UI (RentalEasy)

- All admin tools already live under `/rental/admin/*` (users, deploy, search sync).
- Visit rows for **both** apps are stored in RentalEasy PostgreSQL (`SiteVisit`).
- PropertySearching middleware forwards search hits to `POST /rental/api/visitor-ingest` so the monitor is a single table.

## What is recorded per visit

| Field | Notes |
|-------|--------|
| `visitedAt` | Server time (displayed in Asia/Hong_Kong) |
| `app` | `search` (houseasy.io `/`) or `rental` (`/rental/...`) |
| `path` | Public URL path (e.g. `/listings`, `/rental/login`) |
| `referrer` | `Referer` header if present, truncated |
| `userAgent` | Truncated; not shown in UI list (used for bot detection) |
| `deviceHint` | e.g. `Mobile · Chrome` |
| `ipHash` | First 16 hex chars of SHA-256(salt + client IP); **not** raw IP |
| `isBot` | Heuristic from user-agent |

**Not** logged: cookies, request bodies, query strings with sensitive form data (only path; standard query params on URLs are stored as part of `path`).

## Public routes excluded

`/api/*`, `/_next/*`, static assets, and `/rental/admin/*` are not logged.

## Auth

- UI: same as other admin pages (`ADMIN` role + session cookie).
- Ingest API: `Authorization: Bearer <VISITOR_INGEST_TOKEN>` or `x-visitor-ingest-token` (falls back to `SEARCH_ADMIN_TOKEN` if `VISITOR_INGEST_TOKEN` is unset).

## VPS setup

After deploy:

1. **RentalEasy** — `npx prisma migrate deploy` (creates `SiteVisit`).
2. Set on **both** apps (or rely on `SEARCH_ADMIN_TOKEN` fallback):
   - `VISITOR_INGEST_TOKEN` (rental + search)
   - `RENTAL_VISITOR_INGEST_URL=http://127.0.0.1:3002/rental/api/visitor-ingest` (search only)
3. Rebuild and restart **both** PM2 processes (`houseasy-rental` and `houseasy-search`) so middleware is active.

## Code

- Model: `prisma/schema.prisma` → `SiteVisit`
- Ingest: `src/app/api/visitor-ingest/route.ts`
- Admin API: `src/app/api/admin/visitors/route.ts`
- UI: `src/app/admin/visitors/`
- Rental middleware: `src/middleware.ts`
- Search middleware: `apps/search/src/middleware.ts`