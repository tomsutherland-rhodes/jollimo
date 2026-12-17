# Phase 6 migration decisions

Status: **target schema and data are applied; read/write cutover is pending.**
The target is a real PostgreSQL shadow-tested copy of the source snapshot; the
live application still reads and writes `door`.

## Implemented

| Decision | Default | Implementation |
|---|---|---|
| Removed `araby` work | Keep it as a **withdrawn** Work/Publication/Unit; never show it on the public shelf | `003_seed_catalog.mjs`, `_legacy.mjs`, `005_migrate_domain.mjs` |
| Discourse and board notes | Map to `learning.conversation` / `learning.message`, not passage annotations | `002_support_schema.sql`, `005_migrate_domain.mjs` |
| Legacy `ap-prufrock...` publication slug | Alias to current `prufrock-and-other-observations` | `005_migrate_domain.mjs` |
| Current `outside_consent_by = self` | Store explicit `Account.consent_mode = self`; keep `consent_by` for an Account UUID | `002_support_schema.sql`, `005_migrate_domain.mjs` |
| Membership history | Keep Membership current-state and store all join/leave rows in `learning.membership_history` | `002_support_schema.sql`, `005_migrate_domain.mjs` |
| Reading events | Map `beat`/`note` to `reading.reading_event`; leave operational kinds in infrastructure audit | `005_migrate_domain.mjs` |
| AI/review events | Map Qwen/review/checkpoint/flag proposals to `assessment.judgment` when their subject exists | `005_migrate_domain.mjs` |
| Duplicate reading rows | Keep latest `last_beat`; on a tie keep greatest seconds | `005_migrate_domain.mjs` |
| Leaf requirements | Resolve by publication-scoped title or group word totals; quarantine the 4 malformed `midsummer::::Act II` rows | `005_migrate_domain.mjs` |
| Assignment span | Resolve `midsummer Act I` to the Act I scene range | `005_migrate_domain.mjs` |
| Board-note votes | Store in `learning.message_vote` | `002_support_schema.sql`, `005_migrate_domain.mjs` |
| Catalog metadata | Seed subjects, collections, lenses and Project Gutenberg identifiers | `003_seed_catalog.mjs` |
| Target access | Grant `service_role`; expose target schemas to PostgREST; keep anon/authenticated out | `006_expose_target.sql` |
| Shadow rehearsal | Use `jollimo_phase6_shadow` on the same PostgreSQL server with a production snapshot | migration runbook |

Machine identity for Araby:
`work = deterministicUlid("legacy-work:araby")`; its expression, publication,
unit, asset, rights and contribution rows are seeded together. The catalogue
row has `status = withdrawn`; the shelf query does not include it.

Discourse shape:
- Conversation `kind = discourse`
- Message `kind = discourse_prompt | discourse_response | board_answer | board_comment`
- Message `state = working | done` where the source has it

## Decided defaults for remaining questions

| Decision | Default | State |
|---|---|---|
| Four malformed `midsummer::::Act II` leaf requirements | Quarantine; do not guess a target unit | Applied (reported, not migrated) |
| Duplicate leaf-requirement and reading rows | Keep the collapse policy unless a later requirement demands history | Applied |
| `club_scores` | Recompute/views, not a source-of-truth table | Decision made; target view still to implement with cutover |
| `standing` | Preserve the current decaying field projection as a target support table | Applied in `reading.standing` (3 rows) |
| Selector offsets | Keep word offsets as a supported selector mode; add an explicit mode only for character offsets | Applied in target selectors |
| Assessment policy versions | Export immutable policy versions with the judgment snapshot; no database policy registry for now | Decision made; export wiring still to implement |
| Operational events | Leave in infrastructure audit; semantic AI/review events go to `assessment.judgment` | Applied for mapped event kinds |

## Still missing before a full cutover

- App data-adapter work: target reads, deterministic-ULID ID mapping, target
  writes and route parity checks.
- A final resync strategy (freeze snapshot or dual-write) so the target is not
  stale at the switch.
- Target view/recompute path for `club_scores` (`standing` is preserved).
- Production cutover rehearsal, explicit cutover approval and rollback plan.

No live SQL reads or writes have been moved from `door` to the target.
