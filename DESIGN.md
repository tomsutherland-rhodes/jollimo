# DESIGN — Jollimo

The visual system, and the decisions behind it. A change that contradicts this file is a decision to be argued, not a
style to be corrected.

## Surfaces and themes

**Paper is the default. Lamp is the reading theme.** A saved `jollimo-theme` value of `dark` or `lamp` applies on
reading and account pages: shelf, search, reader, Reading Boost, book/poet/writer, privacy, profile, messages,
standing, club board, discourse, circles, claims, social desk, reports and join tokens.

**Paper-only surfaces:** Welcome, the Reading Boost hub `/games/`, Sign in, Join, Reader home (including the wrapped
month view), and the first-Club `/console` desk. These keep the warm paper palette and never render half-Lamp. Atlas
and Atlas system are always dark by design; the print edition is always paper.

The reading-room family uses Paper `#f3ede1` / ink `#232019` / muted `#6b6256` / brass `#82541f` with Avenir Next for
interface text and Iowan Old Style for reading text and display. Lamp there is `#14110d` / `#f1e7d5` / `#a08e74` /
`#d6a95f`.

The gateway/account family uses Paper `#f3ede1` on screen, ink `#232019`, with Space Grotesk as the desk interface voice
and Georgia for editorial display. Its token values and charcoal (`#181510` / `#ebe2d2` / `#b6a990` / `#d2ad68`) are
the account-desk implementation of the same warm-paper / warm-charcoal idea. Do not mix one family's tokens into the
other's hard-coded surface; use the family's own tokens.

Accent brass is for rules and display ornament. Dark brass on light paper must not be used for small text. On a light
panel use the theme's `--muted` / `--ink-soft`; on a dark panel use its `--muted` / `--brass`. Dark-mode filled
buttons use dark ink on the brass fill (as `.pill.on` does), never cream on brass.

## Type

- Reading prose: 19px with 1.68 line height; verse 1.42. Reading-room interface body may be 16px Iowan; the gateway
  desk is 17px Space Grotesk. These are separate voices, not interchangeable defaults.
- Display: editorial serif (Iowan Old Style or Georgia by shell); account leaderboards and club boards may use the bold
  Space Grotesk heading. Welcome and print are the only Bodoni MT surfaces. Atlas's visual title is its canvas; its H1
  is an accessible kicker.
- **Functional text has an 11px floor.** Labels, kickers, buttons, footers, table cells and cover metadata. This is
  enforced in the source stylesheets and inline CSS. Do not add a smaller label; use spacing, not a 7px font, for density.
- Small caps and letter spacing are for ornament and navigation. They do not license sub-11px functional text.
- Keep a heading in the family for its surface role. A page never needs a third unrelated display face.

## Rules and colour

- Hairlines are quiet: `rgba(35,32,25,.15)` in Paper, `#3a3327` in Lamp; never a grey bar.
- Text contrast target is WCAG AA (4.5:1 for normal text, 3:1 for large text) in both themes. Do not use `--faint`,
  `--catalogue-accent` or `--brass` as small text; use the semantic ink/muted token for the current theme.
- Accent violet is for action or genre ornament, never a large area of text background. If violet is a control's fill,
  its label must pass contrast on that fill.
- The shelf cover genre stripe and rule may keep the accent; the cover kicker and foot text use `--ink-soft`.
- No horizontal overflow at 1440 or 390. Full-width is the direction: viewport gutters are fluid
  (`clamp(12px, 2vw, 40px)`), not a centred 1240px page cap.
- A full-width reading card still sets a book-sized **70ch** measure for prose. The card fills the window; the words
  do not run the full width of a desktop monitor.

## The page

- Verse keeps its line breaks. Annotations never sit between lines. A saved note is a marker at the line end and the note
  itself in the margin. On narrow screens the margin hides and the marker opens the note in a sheet.
- Plays: each line is a heading, a speaker, a stage direction or verse, and the spacing says which.
- The text of a poem is never edited for typography. Em-dashes, capitals and spelling belong to the edition.
- The floating weekly score badge is shared by both renderers. Its disc uses the current theme's paper/card surface and
  its number uses the current ink. It is for signed-in readers only: the anonymous payload is `guest: true, rating:
  null`, so no deceptive `0.0 / 10` appears to a visitor. The public shelf hides it; on reader pages with the
  annotation rail it is hidden too, because it overlays the composer.
- Signed-out readers get a **Sign in to annotate** call to action instead of an editable composer. The server-rendered
  form is hidden by default and only revealed after `/me` confirms a reader; word-click and selection annotation entry
  points are disabled for guests.
- The annotation rail scrolls with the page. It is not a sticky inner scroller: one viewport, one scrollbar.
- Primary mobile controls have a 44×44px hit area: alert bell, action buttons, pills, nav links, arrows. Compact visual
  padding may stay; the hit box must not.

## Working rules

- Theme decisions are encoded in `theme.js` and the gateway `page()` bootstrap. The two lists above are the source of
  truth: a Paper-only route is forced to `data-theme="paper"` even when the saved preference is Lamp.
- Update the generated build after editing `rebuild-src` (`node scripts/build-reader.mjs --stage`). Reading Boost hub
  styles come from `scripts/build-reading-boost-games.mjs`; run that builder after editing its template.
- Verify with `npm test`. The live style audit lives in
  [`docs/STYLE-CONSISTENCY-AUDIT-2026-12-23.md`](docs/STYLE-CONSISTENCY-AUDIT-2026-12-23.md); it records the 136-render
  matrix (34 routes × 2 viewports × 2 themes) and the post-fix result.
- One live rulebook: this file. Older detector notes are evidence, not a second constitution.
