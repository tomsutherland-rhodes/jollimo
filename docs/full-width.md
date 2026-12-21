# Full-width Jollimo

Jollimo no longer centres the page inside a fixed 1240px or 1180px column. The shell follows the viewport edge-to-edge with a fluid gutter: `clamp(12px, 2vw, 40px)`.

## What changed

- Shared Astro shell — masthead, shelf, contents, search, reader, footer: removed the 1240px caps.
- Site-wide nav: the inner bar is now 100% wide instead of 1180px.
- Reader: removed the 1180px page / 1080px layout / 680px reading-column caps. The reading column fills the remaining space and the margin-notes column grows from 300px to `clamp(300px, 22vw, 460px)`.
- Reading settings: **Full width** is now the default line-width choice. Existing v1 font/spacing preferences are kept; their old fixed line width is dropped. Narrow / Standard / Wide remain available as optional choices.
- Welcome: removed the 1240px bar/main and 880px intro caps.
- Reading Boost hub: hub and card grid fill the viewport; cards auto-fill (five columns at 1900px, still three around 1360px).
- Gateway and public reading pages: login, join, privacy, profile/home, wrapped, claims, reader-public, discussion, threads and the other public shells no longer stop at 760/1080/1120/1320px.
- The top reading-set alert also spans the page rather than topping out at 1240px.

## Measured live at 1920px

| Page | Main container | Inner area |
| :--- | ---: | ---: |
| Welcome | 1920px | — |
| Shelf | 1920px | grid 1843px |
| Reader | 1920px | reading column 1344px · margin notes 422px |
| Games hub | 1872px | grid 1872px |
| Search | 1920px | results 1843px |
| Login / privacy | 1920px | — |

Horizontal overflow is **0px** at 1920, 1360, 768 and 390px on the public Astro pages.

![Reader using the full width](fullwidth-reader.png)

![Shelf using the full width](fullwidth-shelf.png)

![Games hub using the full width](fullwidth-games.png)

![Welcome using the full width](fullwidth-welcome.png)

Also checked: [search](fullwidth-search.png) · [login](fullwidth-login.png) · [join](fullwidth-join.png) · [privacy](fullwidth-privacy.png).

## Checks

- `npm test`: **114/114**
- `node scripts/build-reader.mjs --check`: 5895 catalogue pages match, all 53175 asset references present; search included in staging/check
- Live Reading Boost QA after the change: **38/38 games** plus direct-unit deep link, Second look, phone, reduced motion and site glow
- CI: both full-width commits green
