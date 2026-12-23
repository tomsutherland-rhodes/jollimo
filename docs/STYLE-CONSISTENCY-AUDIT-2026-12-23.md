# Jollimo — style consistency audit

**Run:** 23 December 2026, 20:25–20:36 Asia/Shanghai  
**Audited commit:** `8b7d3ee445` (live `jollimo.com`)  
**Scope:** public, Reader and Club Lead surfaces  
**Verdict:** the editorial voice is recognisable and the width work holds; the system is **not one consistent theme or one type system** yet. The most visible problems are incomplete Lamp coverage, the Paper score widget and very small/low-contrast shelf metadata.

## How this was run

- **136 live renders**: 34 routes/states × desktop **1440×900** and mobile **390×844** × Paper and Lamp (`jollimo-theme=paper|dark`).
- Three signed-in roles: guest, verifier Reader, verifier Club Lead. Club Lead pages were sampled in the verifier’s sparse room, so populated states are not covered.
- Every render recorded: response, final URL, title, H1/H2, computed body and token colours, body font/size/line-height, main container widths, horizontal overflow, visible action targets under 44px, and direct text contrast against solid backgrounds. A viewport screenshot was taken for each sample.
- **Not in scope:** the operator-only desks; hover/focus/open-dialog states; every one of the 5,000+ generated reader pages; populated teacher classes; the full print preview. Contrast is an automated screen, not a formal WCAG audit: it skips text over gradients and images and counts repeated element instances, not unique phrases.

**Evidence:** [Paper desktop contact sheet](style-audit-2026-12-23/contact-paper-desktop.png) · [Lamp desktop contact sheet](style-audit-2026-12-23/contact-lamp-desktop.png) · [Lamp reader home](style-audit-2026-12-23/lamp-reader-home.png) · [Lamp sign-in](style-audit-2026-12-23/lamp-sign-in.png) · [Paper reader messages with the score widget](style-audit-2026-12-23/paper-reader-messages-score-widget.png) · [Lamp shelf](style-audit-2026-12-23/lamp-shelf.png)

## What held up

- **No horizontal overflow** in any of the 136 samples at 1440 or 390.
- The **standard reader, Reading Boost reader, shelf, search, book index, poet and writer pages** switch cleanly between Paper and Lamp and share the same reading-room tokens.
- The **full-width direction** holds in the samples; there is no leftover centred 1240px cap on the main reading surfaces.
- Most dark-capable account pages (profile, messages, standing, circles, claims, discourse, social desk) use a consistent warm-charcoal Lamp palette and readable serif headings.
- The standard reader and the boost reader are visually close for type, panel width and paper surface.

## Findings, highest impact first

### 1. HIGH — Lamp is only a partial theme

Selecting Lamp changes the computed body palette on **24 of 34 audited states**. Ten do not change: **seven light-surface states ignore the saved Lamp preference**, while Atlas and Atlas system are always dark and the print edition is always paper by design.

Light-locked despite a saved Lamp preference:

| Surface | What happens in Lamp |
|---|---|
| Welcome `/welcome` | No `data-theme`; stays warm paper. |
| Reading Boost hub `/games/` | No `data-theme`; stays light. |
| Reader home `/home` and `/home?month=` (“wrapped”) | `data-theme=dark` is present, but `home-desk.mjs` forces the Paper palette with `html[data-theme] body.home-paper-body`. |
| Sign in `/login` and Join `/join` | `data-theme=dark` is present; body remains `rgb(243,237,225)` / `rgb(35,32,25)`, while some dark tokens apply. |
| Club Lead console `/console` (first-Club state) | `data-theme=dark`; body remains light. |
| Atlas, Atlas system, print edition | Always dark (Atlas) or always paper (print) by design; not counted as accidental. |

This is not only a preference mismatch: on `/login` and `/join` in Lamp, text such as “Join”, “Club lead”, “New reader?” and “Forgot your code?” computes at **1.98:1** (dark brass on the light panel). Reader home in Lamp computes the violet “Browse the shelf →” pill at **1.83:1** on its dark card, and “Download share card” at **2.03:1**. The Club Lead console stays completely light in Lamp.

**Decision required:** either (a) make Lamp a true site-wide theme, starting with sign-in, join, reader home and console; or (b) declare those Paper-only surfaces and stop applying dark token colours inside them. Today they are a hybrid of both.

### 2. HIGH — the floating weekly score badge disappears on several Paper pages

On Paper `/profile`, `/messages`, `/standing`, `/club-board`, `/discourse`, `/clubs`, `/claims` and the 404, the fixed week-score badge in the bottom-right renders as a nearly black disc with dark text. Measured:

- `0.0`: **1.03:1**, `rgb(27,25,22)` on `rgb(33,27,20)`;
- `/10`: **2.49:1**, muted ink on the same dark fallback.

On Lamp `/home` and the wrapped month the same badge goes the other way: gold `0.0` on a light `rgb(251,247,238)` disc, **1.98:1**. On `/messages` it is readable in the Lamp sample and unreadable in Paper; on the modern Astro reader it is readable in both.

The shared `reading-score.js` is right; the two CSS copies of the widget disagree. `theme.css` (the legacy/gateway stylesheet) styles the inner disc with dark fallbacks (`#211b14`, `#a08e74`), but several gateway pages do not define `--paper-card`, while Paper’s alternate tokens/surfaces differ. The same widget is separately maintained in `rebuild-src/src/styles/global.css`.

**Fix first:** one canonical widget stylesheet and complete Paper defaults. This is a small CSS change with the widest visible payoff.

### 3. HIGH — the 11px functional-text floor is not holding

`DESIGN.md` says functional text has an 11px floor and cites the fix of 72 undersized labels on the shelf. In the live render:

| Page (Paper, desktop) | Visible direct-text elements below 11px |
|---|---:|
| Shelf | **776 of 1,038** (mostly `.cover-kicker`, `.cover-author`, `.cover-foot` at ~7px) |
| Reading Boost hub | 90 of 280 |
| Home / wrapped | 65 of 146 |
| Reader | 51 of 1,993 |
| Claims | 50 of 69 |
| Welcome | 24 of 87 |
| Login | 21 of 43 |
| Join | 22 of 46 |

The reader count is small relative to its text volume, but the shelf and hub are overwhelmingly label-sized. This is both a style inconsistency and a legibility problem. Either bring the functional labels to the documented floor, or explicitly revise the floor with a separate rule for cover metadata — the current document is not describing the live product.

### 4. HIGH — shelf cover metadata fails contrast in both themes

The automated scan flags **254 repeated text instances on Paper** and **506 on Lamp** on the shelf (per viewport; the same counts repeat at mobile):

- Paper `.cover-kicker` / `.cover-foot`: `rgb(95,125,104)` on `rgb(251,247,238)` = **4.25:1** at 7–7.5px.
- Lamp `.cover-kicker` / `.cover-foot`: `rgb(124,91,158)` on `rgb(33,27,20)` = **3.12:1** at 7–7.5px.

These are small functional labels (genre, date, poem count), not decorative prose. They are the single largest source of contrast flags in the matrix. Raise the text colour and/or size; do not rely on the palette accent for small text.

### 5. MEDIUM — two palette and type systems still run side by side

Computed Paper values in the same viewport:

| Family | Surface background / ink | Where |
|---|---|---|
| Modern reading-room tokens | `rgb(243,237,225)` / `rgb(35,32,25)` | shelf, search, reader, book index, poet, writer, welcome, sign-in, join, reader home, boost hub, console |
| Gateway/warm-paper family | `rgb(244,236,220)` / `rgb(27,25,22)` | privacy, profile, messages, standing, club board, discourse, circles, claims, reports, social, tokens |
| 404 exception | `rgb(243,236,220)` / `rgb(23,25,27)` | 404 |
| Print exception | `rgb(231,222,208)` / `rgb(35,32,25)` | print edition |

The computed CSS variables on the two main shell families also differ:

| Variable | Modern reading-room (Paper) | Gateway (Paper) |
|---|---|---|
| `--paper` | `#f3ede1` | `#f4ecdc` |
| `--ink` | `#232019` | `#1b1916` |
| `--muted` | `#6b6256` | `#5f5a51` |
| `--brass` | `#82541f` | `#8a6226` |
| `--sans` | `Avenir Next`, Avenir, Helvetica Neue… | `Segoe UI` in Welcome; `Space Grotesk` on the gateway desk |

**Body copy is not one voice:** 21 desktop Paper pages compute to Space Grotesk 17px/27.2px; eight reading surfaces to Iowan Old Style 16px; Welcome to Segoe UI 16px; Atlas to ui-sans-serif 16px. 

The serif/sans distinction may be intentional — the reading room can have an editorial serif body while the desk has a UI voice. If so, write it down as a surface rule. At present the same components and tokens cross the boundary, which is how the score-widget bug happened.

### 6. MEDIUM — heading voice is fragmented

Desktop Paper H1 families/weights:

- Iowan Old Style 400: shelf 96px, search 78px, reader 58px, book/poet/writer 82px, sign-in/join/home 76px, boost hub 110px, console 88px, reports 58px, 404 44px.
- Georgia 400: profile/messages/social/circles 38px, claims 54.4px.
- Space Grotesk 700: standing and club boards 34px.
- Bodoni MT 400: Welcome 84px, print 45.3px.
- ui-sans-serif 600 9px: Atlas’s small visible H1s (the visual title is canvas).

A varied display scale is fine; **four unrelated display faces and a switch from editorial serif to bold sans** is the difference between hierarchy and separate products. Choose two roles — e.g. editorial display + desk heading — and document where each applies. Add the missing H1 on both Discourse views (they currently have none).

### 7. MEDIUM — primary touch targets are still below 44px

Using the 44×44px benchmark from the Pocket checklist, every mobile page has at least one non-inline interactive control below 44px in one dimension. Some are narrow global-nav links (23–42px wide but 44px tall); the more consequential examples are:

- alerts bell **60×26** on many signed-in pages;
- Reader home **Continue reading** **143×38**, **Browse the shelf** **164×30**;
- Welcome **Read →** **97×39**;
- Reader **ESL on** **49×26**;
- Club board **Take a snapshot** **174×40**;
- Console **Create Club** **109×37**;
- top-right account links at 24–42px wide.

The desktop look is deliberate and compact; on mobile these are primary actions and should get a 44px-high hit area (extra padding is enough). Inline prose links were excluded from this target check.

### 8. MEDIUM — the written design system is stale and unenforceable

`DESIGN.md` still says **“no dark mode, no `prefers-color-scheme`”**, “no gradients”, a `clamp(34px, 5.6vw, 62px)` display scale and cites a 624px reading column. None is true of the current live site. It also names `node audit-all.mjs --strict` and `verify-build.mjs`, neither of which is in this checkout, so the old audit gate cannot be reproduced from the repository.

This is a consistency problem upstream of CSS: new work cannot tell whether modern tokens or the old constitution win. Update `DESIGN.md` to the accepted Paper/Lamp and full-width decisions, or move it explicitly to historical status beside `ONTOLOGY.md`; keep one live rulebook and one runnable audit.

### 9. LOW — remaining contrast failures

Outside the three headline cases:

- Lamp button text `.act` is cream on gold at **2.03:1** on Circles, Join tokens and the Club Lead Club board; the primary fixed `60×26` alert button is another frequent tiny target.
- Lamp empty-state text is **3.56:1** on reader messages (`You are not in a group yet.`, `Choose someone to write to.`) and circles.
- Lamp `Name` / `What is it for?` labels in Circles are **3.11:1**.
- Paper profile annotation metadata `.on-meta` is **2.53:1** (`rgb(169,154,130)` on `rgb(250,245,234)`, 8px).
- Sign-in/join helper copy is **3.47:1** in both themes; in Lamp their secondary links are **1.98:1**.
- Print toolbar has minor low-contrast helper text (2.78–4.49:1); it is screen-only, so lower impact.

These come from the same two causes as #1–#5: dark tokens on light surfaces, and faint tokens used for 7–11px metadata.

## Recommended order

1. **Fix the score widget** in `theme.css` + `global.css` with complete Paper and Lamp variable fallbacks. Re-check the affected routes above in both themes and at both viewports.
2. **Resolve the theme split:** at minimum fix sign-in/join so a saved Lamp preference cannot produce light-on-light links; then choose whether reader home and console are Paper-only or fully Lamp, and make that explicit.
3. **Fix shelf cover metadata:** raise the text contrast and either meet the 11px floor or write a new explicit exception; bring the boost hub labels along with it.
4. **Consolidate tokens/type roles:** one Paper palette, one Lamp palette, one sans stack, and a short heading scale. Keep intentional desktop/teacher density as documented exceptions.
5. **Raise mobile hit areas** for bell, primary pills/buttons and nav links.
6. **Update `DESIGN.md` and add a runnable style gate** checking computed theme, text floor, contrast and touch targets on the core route set. Until then, treat this report as the snapshot, not a CI guarantee.

## Coverage list

**Guest (15):** Welcome, Shelf, Search, standard Reader, Reading Boost Reader, Book index, Reading Boost hub, Poet page (A. B. Paterson), Writer page (Shakespeare), Sign in, Join, Privacy, Atlas, Atlas system (England), 404.

**Reader (10):** home, profile, messages, standing, wrapped month, club-board, discourse, circles, claims, print edition.

**Club Lead (9):** console, console reports, social desk, messages, club-board, discourse, circles, join tokens, claims.

Each in Paper and Lamp at 1440×900 and 390×844. The audit was read-only; no Jollimo content or configuration was changed.

## Resolution — fixed and re-run on live

The findings above are the original audit snapshot. The live site was changed in response and re-rendered across the
same **136 samples** after deployment:

| Check after fixes | Final live run |
|---|---:|
| Samples with horizontal overflow | **0** |
| Samples with visible direct text below 11px | **0** |
| Samples with automated solid-background contrast flags | **0** |
| Samples with page errors | **0** |

- **Lamp is now an explicit theme scope, not a half-applied one.** Paper-only surfaces are forced to
  `data-theme="paper"` by both the gateway bootstrap and `theme.js`; the tested dark-preference samples for Welcome,
  Reading Boost hub, Sign in, Join, Reader home, Wrapped, console and print stay intentionally Paper. Reading and
  account surfaces still switch to Lamp. The list is recorded in `DESIGN.md`.
- **The floating score badge** now uses the current theme’s paper/card and ink, with separate accessible positive and
  negative caption colours in both themes. The previously unreadable Paper cases measure cleanly in the final run.
- **The type floor is enforced**: all explicit CSS/inline font-size and font-shorthand values below 11px were raised,
  including generated Reading Boost, print (pt equivalents), static Welcome and the reader scripts. Tests now guard it.
- **Shelf metadata, dark buttons, empty states, login helper text, metadata and print ink** now use the readable
  semantic colours for their theme. No automated contrast flags remain in the tested matrix.
- **Mobile hit areas** now cover the bell, primary buttons and pills, login/first-Club controls, footers, reader tools,
  breadcrumbs, search inputs, filters, alphabet buttons and print links. Remaining geometry-only flags are the Welcome
  carousel dots (their hit area is a 44px pseudo-element around the small visible dot) and native checkboxes inside
  larger labels. All substantive controls named in the audit were increased.
- **The two visual voices are deliberate** — reading-room Iowan/Avenir/paper and gateway Space Grotesk/Georgia desk —
  and the heading face belongs to the surface role. `DESIGN.md` now describes the current palette, the two roles, Lamp
  coverage, the type floor, touch rule and full-width direction instead of the obsolete “no dark mode” constitution.

The audit harness was temporary and its raw screenshots/metrics remain in the session’s temp directory. The durable
checks are the updated [DESIGN.md](../DESIGN.md), `tests/style-consistency.test.mjs`, the existing generated-build and
release audits, and `npm test` (123 passing at the time of the fix).
