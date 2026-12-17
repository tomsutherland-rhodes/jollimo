# Reader annotation taxonomy

**Status:** implemented and applied to production on 2026-12-17. Feature commit
`879b4a70ba` is live. This is reader annotation only; there is no marking,
rubric, grade, or final-state model in Jollimo.

## Vocabulary

The shared registry is `lib/annotation-taxonomy.mjs`. It carries the Hulu
literary annotation taxonomy's first two families:

- `literature`: character, setting, plot, conflict, theme, narration,
  structure_form, foreshadowing, figurative_language, imagery, sound_devices,
  symbolism, irony, motif, allusion, tone, mood, diction, syntax, lineation,
  context
- `argument`: thesis, commentary, line_of_reasoning, organisation,
  sophistication

A reader selects a family and may optionally select one of its subtypes. A
family without a subtype is valid. Legacy Jollimo lens tags (Character, Setting,
Theme, Imagery, Tone, Interpretation, Pacing, etc.) remain valid as flat tags
with no subtype. Where there is a clear equivalent, `LEGACY_LENS_ALIASES`
records the mapping for future use without rewriting history.

## Reader experience

- The reader composer and selection popover now show an annotation family
  selector plus a subtype selector.
- Text from a new literature/argument annotation displays as
  `Literature · Theme` or `Argument · Thesis`; legacy annotations display as
  before.
- The public field, note cards, own-annotation view and reader-view projections
  carry the subtype.
- Reader annotations remain shared/reviewed through the existing Club field
  workflow; no marking or grading was added.

## Server contract

`POST /note` accepts `tag` and optional `subtype`. It validates:

- `tag` is a known legacy tag or an annotation family;
- a subtype is only accepted for its own family;
- the annotation still goes through the existing save/review/share flow.

New `subtype` values are stored in `door.notes.subtype`; legacy rows have null.

## Migration (prepared, not applied)

`scripts/migrations/2026-12-17-reader-annotation-subtypes.sql` adds:

- `door.notes.subtype`
- `literature` and `argument` to the controlled tag constraint
- a pair constraint limiting subtypes to their family

Applying it to production requires the usual snapshot and explicit go-ahead.
The target migration in `migrations/phase6/` has the matching
`reading.annotation.subtype` column.

## Future families

Hulu's `structure`, `pov`, `tense`, `language` and `feedback` families are
intentionally deferred; `literature` and `argument` are the first reader pass.
`language` in particular should be designed alongside Jollimo's ESL/glossary
model rather than copied blindly.

## Checks

- `tests/annotation-taxonomy.test.mjs` covers the exact literature/argument
  vocabulary, legacy aliases, optional-subtype validation and the migration
  shape.
- `npm test` covers the existing social/annotation contract.
- `scripts/build-reader.mjs --check` verifies the generated reader pages and
  staged client assets.
