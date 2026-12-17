# Rental site shell (Houseasy visual alignment)

Rental pages share the **search** app chrome so houseasy.io feels like one product:

| Layer | Component | Notes |
|-------|-----------|--------|
| Header | `SiteHeader` | Brand and public nav use **site-root** anchors (`/`, `/listings`, …), not `/rental/...`. Account icon on the right (`RentalSiteAuthLink`). |
| Sub-nav | `RentalSubNav` | Shown on logged-in rental pages only (hidden on `/rental/login`). 首頁 uses Next `Link` `href="/"` under `basePath` (`/rental/`). Other links same. Current section: bold + slate underline. |
| Login layout | `rental-main--login` + `.login-panel` | Centered card; global reset uses `:where(*)` so layout margins are not overridden. |
| Main | `RentalChrome` | `max-w-6xl`, `px-4`, `py-8`, background `#f8fafc`. |
| Footer | `SiteFooter` | Same disclaimer and links as search; 聯絡我們 posts to `/api/contact-messages` on the search app. |

Global styles: `src/app/globals.css` (Tailwind v4 + legacy `.btn`, `.card`, `.table` classes). Primary actions use **slate-900**, not blue.

Print HTML (`src/lib/documents/**`) is unchanged.