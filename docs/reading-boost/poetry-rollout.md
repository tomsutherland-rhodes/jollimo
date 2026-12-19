# Reading Boost — poetry rollout

**Status:** first poetry wave live · 19 Reading Boost games total (including Midsummer)

## Coverage

The catalogue contains **588 poetry works**. Rolling out means publishing only
works that pass both the rights gate and the text-integrity gate.

| Status | Works | Reading Boost |
|---|---:|---|
| Rights recorded and no audit flags | **12** | all 12 live |
| Rights recorded but flagged for text review | 32 | not published |
| Rights still `unknown` | 544 | not published |

The 544 rights-unknown works include large Dickinson and Frost groups. They
are not rejected as public domain or copyrighted; they simply have no recorded
status in the corpus and must not be given one by guesswork.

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

1. **Rights recorded** from the corpus record or a documented source. Do not
   promote `unknown` by assumption.
2. **No unresolved audit flag**: no duplicate title/text, Gutenberg boilerplate,
   mojibake, oversized or duplicate first-line issue.
3. **Reader-verified anchor** for every target line and an auto-saved note for
   every stage.
4. **All 4 stages clickable**, phone prompt sheet works, refresh resume keeps
   both the stage and found lines, and reduced motion remains static.
5. `npm run check:reading-boost` must pass before deployment.

The rollout is intentionally one gate at a time: the next work is to resolve
the 32 flagged poetry records and begin a documented rights review for the
544 `rights: unknown` records. A generated draft is not a launch.
