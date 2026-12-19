# Reading Boost — poetry rollout

**Status:** first poetry wave live · 19 Reading Boost games total (including Midsummer)

## Coverage

The catalogue contains **588 poetry works**. Rolling out means publishing only
works that pass both the rights gate and the text-integrity gate.

| Status | Works | Reading Boost |
|---|---:|---|
| Rights recorded and no audit flags | **552** | 12 live; 540 eligible for the next poetry wave |
| Rights recorded but flagged for text review | 36 | not published |
| Rights `unknown` + flagged | 0 | — |

The 2026-12-19 rights review clears 544 previously unknown poetry records for
the US public domain. South Africa's life-plus-50 term additionally clears
*The Collected Poems of Roy Campbell, Volume 1* in South Africa (Campbell d.
1957). It remains text-flagged for its duplicate unit titles, so it is not
yet eligible to launch. The three South Africa-only clearances are Roy
Campbell's collected poems, *Cold Stone Jug*, and the Oom Schalk Lourens
story text in *The Complete Oom Schalk Lourens Stories*; none is asserted as a
US clearance. See [`rights-review.json`](rights-review.json).

## Wave 1 — original poetry pilots

- *Gitanjali*
- *The Golden Threshold*
- *Harlem Shadows*
- *Prufrock and Other Observations*
- *Sonnets from the Portuguese*
- *The Waste Land*

## Wave 2 — remaining rights-cleared poetry

- *Flint and Feather* — E. Pauline Johnson
- *Constab Ballads* — Claude McKay
- *The Madman: His Parables and Poems* — Kahlil Gibran
- *Poems on Various Subjects, Religious and Moral* — Phillis Wheatley
- *Paradise Lost* — John Milton
- *Spoon River Anthology* — Edgar Lee Masters

Every wave-2 work has the same four-tier ladder: **Notice → Interpret →
Analyze → Synthesize**. `Spoon River Anthology` brings 247 sections into one
prompt book; its fourth stage deliberately crosses from the town roll-call to
one woman's epitaph.

## Gate for the next poetry batch

1. **Rights recorded** from the corpus record or a documented source. The
   evidence-backed US status is recorded in [`rights-review.json`](rights-review.json).
2. **No unresolved audit flag**: no duplicate title/text, Gutenberg boilerplate,
   mojibake, oversized or duplicate first-line issue.
3. **Reader-verified anchor** for every target line and an auto-saved note for
   every stage.
4. **All 4 stages clickable**, phone prompt sheet works, refresh resume keeps
   both the stage and found lines, and reduced motion remains static.
5. `npm run check:reading-boost` must pass before deployment.

The next poetry wave has **540 eligible works** after rights and flag gates.
The remaining 36 flagged poetry records need text review first. A generated
draft is not a launch.
