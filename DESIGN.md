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


## The detector, and the triage of 1 December 2026

Impeccable is installed for this project (`.dsh/skills`), and `node audit-all.mjs --strict` scans every static surface
with the local engine. The run fails when a page cannot be scanned, because a failed scan read as clean is worse than no
scan at all.

### Fixed, because they were real

| finding | what it was | fix |
|---|---|---|
| `undersized-ui-text` | 72 labels on the shelf at 9–10.5px, 6 on the poet pages, controls and the source label on book pages | an 11px floor for all functional text |
| `low-contrast` | brass as text measured 3.09:1 on paper | text brass darkened to `#8a6226`, 4.64:1; the light brass stays for hairlines |
| `line-length` (the hash) | the sha256 line ran ~90 characters | label and fingerprint on separate lines |
| `straggler` (join copy) | one word alone on a line | sentences shortened |

### Accepted, with the evidence

| finding | why it stays |
|---|---|
| `cream-palette` | the paperwhite skin is the product, not a default |
| `hero-eyebrow-chip`, `kicker-above-heading` | the line above a title is attribution — poet, dates, section |
| `side-tab` | the 1px inset stripe is the jacket's edge, so a card reads as a book |
| `em-dash-overuse` | the em-dashes are Dickinson's, and the text is certified by hash |
| `unbalanced-heading` | a display title wrapping two lines is typography |
| `overused-font` | Space Grotesk is the brand face, self-hosted, and it is the interface voice against the serif text |
| `wide-tracking` on `p.dateline` | 0.12em on a small-caps metadata line is a label convention, not body prose |
| `line-length` on `p.opening` | **measured, not assumed.** The reading column is 624px at 1280, 1600, 1920 and 2560 wide — 62 to 65 characters a line, inside the 65–75ch advice. The detector reports 144 characters on "2 of 2 rendered lines", which the rendered paragraph does not do. Recorded as a detector misread of a drop-cap paragraph |

### Not scannable locally

`/login`, `/privacy` and the 404 are served by the door function, not by static files, so a local static server cannot
scan them. They are audited against the live site when the network reaches it. The run says `UNSCANNED` and fails rather
than reporting clean.

## The gate

`node verify-build.mjs` refuses a build whose shipped scripts differ from their source. Legibility is checked by the
detector against the deployed pages, not the source, because contrast and size are properties of the rendered page.

Last run, 1 December 2026:

- shelf: 75 findings → **2**, both accepted above
- book page: 15 findings → **5**, four accepted above and one fixed (the source label)


## The whole shelf, 1 December 2026

`node audit-all.mjs --all` scans every chapter, not the covers. 197 pages, and the run fails if a page cannot be scanned.

```
audited 197 page(s) · 3 could not be scanned (door routes: /login /privacy /404)
cream-palette          194
hero-eyebrow-chip      187
wide-tracking          177
em-dash-overuse         30
line-length             27
kicker-above-heading     6
unbalanced-heading       5
side-tab                 1
blocking findings:       0
```

**Zero blocking findings across the whole shelf.** The counts above are the accepted rules, one per page, which is what
they look like when a deliberate choice is measured at scale.

### `line-length` on 27 pages, triaged

Every one is `p.opening`, the first paragraph of a chapter, which carries the drop cap. The detector's own numbers
contradict each other for the same element shape — *"~144 chars on 2 of 2 rendered lines"* on Dorian Gray, *"~91 chars on 6
of 7 rendered lines"* on Dracula — and both disagree with the rendered page. Measured directly at four viewport widths, the
reading column is **624px at 1280, 1600, 1920 and 2560**, which is **62 to 65 characters** a line, inside the 65–75ch the
rule recommends. The drop cap's float distorts the line count the detector infers from element height.

Recorded as a detector misread of drop-cap paragraphs. If it ever becomes a real measure, the column is the thing to
change, not the copy.
