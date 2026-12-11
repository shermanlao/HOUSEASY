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
| `path` | Public URL pathname (e.g. `/listings`, `/rental/login`) |
| `utmSource` / `utmMedium` / `utmCampaign` | From query string on landing request only (parsed at ingest) |
| `referrer` | Raw `Referer` header if present, truncated (not shown as source when internal) |
| `userAgent` | Truncated; used for bot classification |
| `deviceHint` | e.g. `Mobile · Chrome` |
| `ipHash` | First 16 hex chars of SHA-256(salt + client IP); **not** raw IP |
| `botKind` | `null` (真人), `ai_crawler`, or `scraper` |
| `isBot` | `true` when `botKind` is set (legacy-friendly) |
| `visitSessionId` | Same id for pages in one visit (30‑minute idle timeout, same `ipHash`) |
| `entryChannel` | Category at visit entry (ingest-time; admin UI re-resolves landing rows from `referrer` / UTM) |
| `entrySourceLabel` | Ingest-time label; legacy values may read 「直接到訪」 — display maps to **冇來源** / **站內跳轉** at read time when possible |
| `continuesVisit` | `true` for in-visit page views (UI shows 「沿用今次到訪入口」) |

**Not** logged: cookies, request bodies, full IP, or `HEAD` requests. Only **GET** requests to public HTML routes (per matcher) are ingested.

### RSC / prefetch vs 瀏覽次數（Next 14 / 15）

Middleware runs **after** Next normalizes the URL (`_rsc` is stripped from `nextUrl`; see `stripInternalSearchParams` in the framework). Flight headers are not a reliable signal for “prefetch only” vs “user clicked a link” — App Router client navigations also use RSC. We **do not** skip RSC-shaped requests in middleware: doing so would undercount real in-app page changes, and the signals are usually invisible here anyway (`skipMiddlewareUrlNormalize` is not enabled).

Soft client-side navigations can therefore each produce a visit row (aligned with 「每次打開或切換頁面計一筆」). Use **不重複訪客** (`ipHash`) when interpreting traffic volume. Query strings are not stored on `SiteVisit`, so past rows cannot be reclassified as RSC vs document load.

## Public routes excluded

`/api/*`, `/_next/*`, static assets, and `/rental/admin/*` are not logged.

## Admin UI

- Date range: **今日**, **7 日**, **30 日** (HKT).
- Filters: app (搜尋 / 租務) and device (手機 / 電腦).
- Summary cards: **瀏覽次數** (human page views) vs **不重複訪客** (distinct `ipHash`, human only), plus new/returning visitors, AI 爬蟲 / 爬蟲 request counts.
- Daily trend, top pages (by views), landing pages (visit entry), external referrers, **渠道分佈** (per visit entry, by concrete source name: Google, Baidu, hostname, UTM string, **冇來源**, **站內跳轉**, etc.).
- Bot UA rules include `GoogleOther` and similar Google fetchers as 爬蟲. Stored rows are reclassified on read from `userAgent` when rules change (no DB migration required for display).
- **來源（display）** on landing rows: UTM → external referrer host/name → **站內跳轉** when `Referer` is houseasy.io → **冇來源** when neither. In-session pages show 「沿用今次到訪入口」. No migration: landing rows use stored `referrer` + UTM; old `entrySourceLabel` alone cannot recover 站內 vs 冇來源 on `continuesVisit` rows until new traffic is ingested.

## Auth

- UI: same as other admin pages (`ADMIN` role + session cookie).
- Ingest API: `Authorization: Bearer <VISITOR_INGEST_TOKEN>` or `x-visitor-ingest-token` (falls back to `SEARCH_ADMIN_TOKEN` if `VISITOR_INGEST_TOKEN` is unset).

## VPS setup

After deploy:

1. **RentalEasy** — `npx prisma migrate deploy` (see `20261210120000_site_visit_analytics`).
2. Set on **both** apps (or rely on `SEARCH_ADMIN_TOKEN` fallback):
   - `VISITOR_INGEST_TOKEN` (rental + search)
   - `RENTAL_VISITOR_INGEST_URL=http://127.0.0.1:3002/rental/api/visitor-ingest` (search only)
3. Rebuild and restart **both** PM2 processes (`houseasy-rental` and `houseasy-search`) so middleware is active.

## Code

- Model: `prisma/schema.prisma` → `SiteVisit`
- Source / channel: `src/lib/visitor-source.ts`
- Bot classes: `src/lib/visitor-bot.ts`
- Session: `src/lib/visitor-session.ts`
- Analytics: `src/lib/visitor-analytics.ts`
- Ingest: `src/app/api/visitor-ingest/route.ts`
- Admin API: `src/app/api/admin/visitors/route.ts`
- UI: `src/app/admin/visitors/`
- Rental middleware: `src/middleware.ts`
- Search middleware: `apps/search/src/middleware.ts`