# Deploy houseasy.io on Hostinger VPS (dual app)

Separate site from levolight.com on the same VPS (`187.7.21.12`).

**GitHub monorepo:** `shermanlao/HOUSEASY` contains `apps/search` and `apps/rental`. Production still uses two directories on the VPS (below); map each deploy to the matching app folder when you pull from the monorepo.

## Architecture

| Path / URL | App | Process | Port |
|------------|-----|---------|------|
| `/`, `/listings`, `/post`, `/admin/listing-posts`, `/market-data`, … | PropertySearching | PM2 `houseasy-search` | `127.0.0.1:3001` |
| `/rental`, `/rental/login`, … | RentalEasy (`basePath: /rental`) | PM2 `houseasy-rental` | `127.0.0.1:3002` |

Both apps use the same house favicon (`favicon.ico`, `icon.ico`, `apple-icon.png` in each app’s `src/app`). Search pages are served from `/favicon.ico`; rental pages from `/rental/favicon.ico`.

- Search app path: `/var/www/houseasy-search` ← monorepo `apps/search`
- Rental app path: `/var/www/houseasy-app` ← monorepo `apps/rental`
- PM2 reference: [../ecosystem.config.js](../ecosystem.config.js)
- Bare git (legacy on VPS): `/var/git/houseasy.git`, `/var/git/houseasy-search.git`
- Do **not** change levolight.com (`/etc/nginx/sites-available/levo`, port `3000`)

## Environment

### RentalEasy (`/var/www/houseasy-app/.env`)

```env
DATABASE_URL="postgresql://houseasy:PASSWORD@127.0.0.1:5432/houseasy?schema=public"
JWT_SECRET="long-random-string"
COOKIE_SECURE="true"
SEARCH_ADMIN_TOKEN="shared-secret-with-search-app"
SEARCH_API_URL="http://127.0.0.1:3001"
VISITOR_INGEST_TOKEN="shared-secret-with-search-app"
PORT=3002
HOSTNAME=127.0.0.1
NODE_ENV=production
```

`COOKIE_SECURE` must be `true` with HTTPS enabled so login session cookies are accepted by the browser.

### PropertySearching (`/var/www/houseasy-search/.env`)

```env
DATABASE_URL="file:./prod.db"
PORT=3001
HOSTNAME=127.0.0.1
NODE_ENV=production
JWT_SECRET="same-as-rental-app"
SEARCH_ADMIN_TOKEN="shared-secret-with-rental-app"
RENTAL_VISITOR_INGEST_URL="http://127.0.0.1:3002/rental/api/visitor-ingest"
VISITOR_INGEST_TOKEN="shared-secret-with-rental-app"
```

## Nginx (HTTPS)

HTTP (80) redirects to HTTPS; ACME challenges remain at `/.well-known/acme-challenge/`.  
Certificate: Let's Encrypt (`/etc/letsencrypt/live/houseasy.io/`), auto-renew via Certbot.

On the **443** server block, `/rental` must be declared before `/`. See [nginx-houseasy.io.example.conf](nginx-houseasy.io.example.conf).

Backup before edits:

```bash
cp /etc/nginx/sites-available/houseasy.io /etc/nginx/sites-available/houseasy.io.bak.$(date +%Y%m%d-%H%M%S)
nginx -t && systemctl reload nginx
```

## Version page

Admins open `/rental/admin/deploy` for RentalEasy only. Versions sit on the left; Put up and Restart sit in the center. Put up pulls `main`, builds, and restarts. The server uses its existing git access, so the page does not ask for a token. LEVO is not on this page. See [../apps/rental/docs/DEPLOY-PANEL.md](../apps/rental/docs/DEPLOY-PANEL.md).

Cursor chat can still run `/push-vps` to commit this repo and deploy RentalEasy only. That does not deploy LEVO or restart `houseasy-search`.

## Deploy / update RentalEasy

```powershell
$env:GIT_SSH_COMMAND = 'ssh -i "C:/Users/user/.ssh/id_ed25519_levo" -o BatchMode=yes'
git -c safe.directory=* push houseasy-vps main
```

On VPS:

```bash
cd /var/www/houseasy-app
git pull
npm install
npx prisma migrate deploy
npm run build
pm2 restart houseasy-rental
```

After pulling lease/IA changes, `migrate deploy` applies `20251208000000_lease_and_ia` (adds `Lease`, `Payment`, `Statement.leaseId`, tenant IA fields). Existing statements keep `leaseId` null until you create leases and edit statements; **new** statements require a lease on the same room.

## Deploy / update PropertySearching

```powershell
$env:GIT_SSH_COMMAND = 'ssh -i "C:/Users/user/.ssh/id_ed25519_levo" -o BatchMode=yes'
git push houseasy-search-vps main
```

On VPS:

```bash
cd /var/www/houseasy-search
git pull
npm install
npx prisma db push
npm run db:seed
npm run build
pm2 restart houseasy-search
```

`db:push` creates `listing_posts` / `listing_reports` when deploying user free-listing posts; `db:seed` ensures `data_sources` includes `houseasy_user`. No new env vars beyond existing `JWT_SECRET` (admin moderation at `/admin/listing-posts`).

## Verify

```bash
curl -sI https://houseasy.io/
curl -sI https://houseasy.io/rental/login
curl -sI http://houseasy.io/   # expect 301 → https
curl -sI -H 'Host: levolight.com' http://127.0.0.1/
```
