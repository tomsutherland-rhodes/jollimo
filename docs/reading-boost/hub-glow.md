# Reading Boost hub — glow up

**Live:** https://jollimo.com/games/ · **Builder:** `scripts/build-reading-boost-games.mjs`

## What changed

- Dark violet-and-gold poster hero, with a giant live **171 lines to find** watermark
- Four-pass ladder card: Notice → Interpret → Analyze → Synthesize
- At-a-glance stats: 38 prompt books · 171 lines · 4 depths
- A short starter CTA, a random prompt-book button, and the Boost Board link
- Search by title or author, plus All / Poetry / Plays / Prose filters with counts
- Numbered cards with author, genre chip, line/section counts and per-card accent washes
- Closing “No grades. No marks. Just the line you kept.” outro
- New `meta description`; existing reading content, scripts and analytics untouched

## Live QA

- 38 cards present, 38 revealed after scroll
- Filters: **12 poetry · 4 plays · 22 prose · 38 all**
- Search `hurston` → 1 of 38; nonsense search shows the empty state; reset restores 38
- Filter + Surprise me → landed on a prose game (`/games/franklin-polly-baker/`)
- Desktop 1440px and mobile 390px screenshots; **zero horizontal overflow**
- Tests: **111/111**; release audit passed

![Reading Boost hub glow](hub-glow.png)
![Reading Boost hub mobile glow](hub-glow-mobile.png)
