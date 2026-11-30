# DESIGN — Jollimo

The visual system, and the decisions behind it. A change that contradicts this file is a decision to be argued, not a
style to be corrected.

## The surface

Paper, not screen. Warm stock `#f4ecdc`, ink `#14120e`, muted `#5b5245`. No gradients on a page ground, no dark mode,
no `prefers-color-scheme`. The reading column is the page; everything else is margin.

## Type

- Body: 19px, 1.68 line height for prose, 1.42 for verse.
- Display: the system serif at `clamp(34px, 5.6vw, 62px)`, tracking -0.022em.
- **Functional text has an 11px floor.** Labels, kickers, buttons, footers, table cells. Raised from 9–10.5px after the
  detector found 72 violations on the shelf alone.
- Small caps and letterspacing are for ornament and for navigation, never to make functional text smaller.

## Rules and colour

- Every rule is a hairline: `rgba(20,18,14,.12–.14)`. Never a grey bar.
- **Brass as text is `#8a6226`** (4.64:1 on paper). The lighter `#a87f42` is for hairlines and ornament only, because it
  measures 3.09:1 and fails AA as text.
- Accent violet `#4b3a86` for action, never for large areas.

## The page

- Verse keeps its line breaks. Annotations never sit between lines. A saved note is a marker at the line end and the note
  itself in the margin. On narrow screens the margin hides and the marker opens the note in a sheet.
- Plays: each line is a heading, a speaker, a stage direction or verse, and the spacing says which.
- The text of a poem is never edited for typography. Em-dashes, capitals and spelling belong to the edition.

## Accepted findings, with reasons

The Impeccable detector is run against live pages. These findings are accepted deliberately:

| finding | reason |
|---|---|
| `cream-palette` | The paperwhite skin is the product. It is not a default; it is the reading surface, chosen and tested |
| `hero-eyebrow-chip` | The kicker above a title (`Emily Dickinson · 1891`) is attribution, not decoration |
| `unbalanced-heading` | A title that wraps two lines at display size is a typographic outcome, not a defect |
| `em-dash-overuse` | The em-dashes are Dickinson's. Editing them would change the text, and the text is certified by hash |
| `side-tab` | The 1px inset stripe on a jacket is the cover's edge, and it is what makes a card read as a book rather than a tile |

## The gate

`node verify-build.mjs` refuses a build whose shipped scripts differ from their source. Legibility is checked by the
detector against the deployed pages, not the source, because contrast and size are properties of the rendered page.

Last run, 1 December 2026:

- shelf: 75 findings → **2**, both accepted above
- book page: 15 findings → **5**, four accepted above and one fixed (the source label)
