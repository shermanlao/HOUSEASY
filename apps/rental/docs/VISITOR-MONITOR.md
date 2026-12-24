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
| `entryChannel` | Channel at visit entry: Direct, 搜尋器, 社交, WhatsApp / Telegram, 其他網站 |
| `entrySourceLabel` | UTM, external referrer label, or 直接到訪 |
| `continuesVisit` | `true` for in-visit page views (UI shows 「沿用今次到訪入口」) |

**Not** logged: cookies, request bodies, full IP, or `HEAD` requests. Only **GET** HTML navigations are ingested.

## Public routes excluded

`/api/*`, `/_next/*`, static assets, and `/rental/admin/*` are not logged.

## Admin UI

- Date range: **今日**, **7 日**, **30 日** (HKT).
- Filters: app (搜尋 / 租務) and device (手機 / 電腦).
- Summary cards, daily trend (views + unique visitors), top pages, landing pages, external referrers, channel breakdown, new vs returning visitors (by `ipHash` before range).
- **新訪客 / 回訪客** are relative to the selected period start (HKT midnight): **回訪客** = unique `ipHash` that also appears in human visits **before** that start. **今日** can show returning visitors while **7 日 / 30 日** show `0` when analytics recording began inside the window (no pre-range history). **7 日** and **30 日** totals can match when the site has fewer than seven days of data.
- Daily trend buckets use HKT calendar days with `visitedAt` treated as UTC wall time in PostgreSQL (same as summary `count` filters).
- Filter or range changes show **載入中…** and clear stale numbers; auto-refresh skips overlapping fetches.
- **來源** ignores same-site `houseasy.io` referrers; prefers UTM, then external referrer, else Direct.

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
- **真人** totals also exclude Houseasy checks / Tester at read time: `src/lib/visitor-monitor-human.ts` re-applies UA rules on stored `userAgent` (so older rows stay excluded without deletes). Patterns include `Python-urllib`, `Bun/`, Playwright, bare `Mozilla/5.0`, `Houseasy-Tester` / `Houseasy-Internal` in UA, and other automation signatures already stored with `botKind` / `isBot`.
- **Houseasy Tester** (browser automation without a bot UA): send `x-houseasy-internal-visit: 1` on the page request; middleware forwards it to ingest and appends ` Houseasy-Internal/1` to the stored UA (base UA is truncated to leave room for the suffix). Plain browser sessions with a normal Chrome UA and no marker **cannot** be separated from real visitors (no account is stored on visits).
- Missing `userAgent` (`NULL` or empty at ingest) is counted as **真人** in summary cards, daily trend SQL, and recent-visit labels unless stored `botKind` / `isBot` say otherwise.
- Google `GoogleOther` / `66.249.*` is unchanged (still counted as 真人 when `botKind` is null).
- Session: `src/lib/visitor-session.ts`
- Analytics: `src/lib/visitor-analytics.ts`, aggregated queries in `src/lib/visitor-analytics-query.ts` (SQL / `groupBy`, no full-range row load)
- Ingest: `src/app/api/visitor-ingest/route.ts`
- Admin API: `src/app/api/admin/visitors/route.ts`
- UI: `src/app/admin/visitors/`
- Rental middleware: `src/middleware.ts`
- Search middleware: `apps/search/src/middleware.ts`