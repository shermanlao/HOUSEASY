# HOUSEASY (houseasy.io)

Git monorepo for the live [houseasy.io](https://houseasy.io) stack: a public property-search site and a post-login rental-management app, composed behind Nginx on one Hostinger VPS.

## Product flow

| Phase | User experience | App | Package |
|-------|-----------------|-----|---------|
| **Before login** | Browse listings, market data, property details at `/` | PropertySearching | `apps/search` (`property-searching`) |
| **After login** | RentalEasy UX under `/rental` (leases, statements, receipts, admin) | RentalEasy | `apps/rental` (`rentaleasy`, `basePath: /rental`) |

The rental app’s nav **首頁** links to `https://houseasy.io/` (search), not `/rental`.

## Live architecture (production)

Nginx on the VPS terminates HTTPS and proxies by path ( **`/rental` must be defined before `/`** ):

| URL path | PM2 process | Listen | Deploy directory on VPS |
|----------|-------------|--------|-------------------------|
| `/`, `/listings`, … | `houseasy-search` | `127.0.0.1:3001` | `/var/www/houseasy-search` |
| `/rental`, `/rental/login`, … | `houseasy-rental` | `127.0.0.1:3002` | `/var/www/houseasy-app` |

Example location rules: [docs/nginx-houseasy.io.example.conf](docs/nginx-houseasy.io.example.conf). Full VPS notes (env vars, PM2, verify curls): [docs/DEPLOY-VPS-HOSTINGER.md](docs/DEPLOY-VPS-HOSTINGER.md).

```
                    ┌─────────────────────────────────────┐
  HTTPS houseasy.io │            Nginx                     │
                    └──────────┬──────────────┬───────────┘
                               │              │
                    /rental    │              │  /
                               ▼              ▼
                    ┌──────────────┐  ┌──────────────┐
                    │ houseasy-    │  │ houseasy-    │
                    │ rental :3002 │  │ search :3001 │
                    │ RentalEasy   │  │ Property     │
                    │              │  │ Searching    │
                    └──────────────┘  └──────────────┘
```

**Do not change** levolight.com on the same host (`/etc/nginx/sites-available/levo`, port `3000`).

Production today still uses **two working copies** on the VPS (`houseasy-search` and `houseasy-app`). This repository is the **combined source of truth** on GitHub; wiring a single monorepo deploy to both paths is a follow-up operational task.

## Repository layout

```
apps/
  search/   # PropertySearching (live tree; was not on GitHub before)
  rental/   # RentalEasy (same lineage as former repo root)
docs/       # Monorepo deployment & Nginx
```

Per-app READMEs and doc indexes:

- [apps/search/README.md](apps/search/README.md) · [apps/search/markdown_index.md](apps/search/markdown_index.md)
- [apps/rental/README.md](apps/rental/README.md) · [apps/rental/docs/markdown_index.md](apps/rental/docs/markdown_index.md)

## Local build (each app is independent)

```bash
cd apps/search && npm install && npm run build
cd apps/rental && npm install && npm run build
```

Dev servers default to port `3000`; for a layout closer to production, run search on `3001` and rental on `3002` (see app `.env.example` files). Rental expects `SEARCH_API_URL` pointing at the search app when using admin search sync.

Optional convenience from the repo root:

```bash
npm run build:search
npm run build:rental
```

Use only `.env.example` as templates—never commit secrets.

## Private RentalEasy fork (leases)

Tenancy-agreement / **`/leases`** work exists in the private repo `shermanlao/RentalEasy` and has **not** been merged into the VPS live tree. Porting that into `apps/rental` is intentional follow-up work; this monorepo matches what is deployed today.

## Document index

See [docs/markdown_index.md](docs/markdown_index.md).