# Why the AGPL notice was missing

The source/licence sentence was added to the new Astro footer only. That footer is used by reader, shelf, poet and writer pages — not by the older page shells. Those still had the older legal paragraph with no source link, or no footer at all.

That left the first page most visitors see (`/` → `/welcome`) without the notice, along with gateway pages, the games hub, search, 404 and Atlas.

## Now covered

- **Gateway pages** — `lib/gateway.mjs` doorfooter: login, join, home, privacy, console and the other server-rendered views.
- **Welcome** (`/` and `/welcome`) — `welcome/index.html` footer.
- **Games hub** (`/games`) — the hub template in `scripts/build-reading-boost-games.mjs` and the regenerated page.
- **Search** — `search/index.html` footer.
- **404** — `404.html` footer.
- **Atlas** — `site-global-nav.js` adds a `Source · AGPL-3.0-or-later` link to its header (Atlas is a full-screen canvas with no footer).

All use the same wording as the reader footer: **Source code is free under AGPL-3.0-or-later.**

## Evidence

- [Welcome footer](license-welcome-footer.png)
- [Games hub footer](license-games-footer.png)
- [Atlas desktop header](license-atlas-desktop.png)
- [Atlas phone header](license-atlas-mobile.png)

Live check after deploy: `/`, `/welcome`, `/shelf`, `/games`, `/search`, `/login`, `/join`, `/privacy`, `/poets/walt-whitman` and `/404.html` all contain the AGPL text in their HTML. Browser checks on `/atlas` at 1360px and 390px show the AGPL link in the global nav with no horizontal overflow or page errors.

`tests/release.test.mjs` now guards the licence notice on all remaining shells; unit suite **114/114**.
