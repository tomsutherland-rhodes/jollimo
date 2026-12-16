# Phase 6 default decision proposal

Status: **proposal**. These are the recommended defaults for the outstanding
migration questions. The decisions marked implemented below are in the current
draft; the remaining ones need a final yes/no before a live cutover.

## Implemented in this draft

| Decision | Default | Implementation |
|---|---|---|
| Removed `araby` work | Keep it as a **withdrawn** Work/Publication/Unit; never show it on the public shelf | `003_seed_catalog.mjs`, `_legacy.mjs`, `005_migrate_domain.mjs` |
| Discourse and board notes | Map to `learning.conversation` / `learning.message`, not passage annotations | `002_support_schema.sql`, `005_migrate_domain.mjs` |
| Legacy `ap-prufrock...` publication slug | Alias to current `prufrock-and-other-observations` | `005_migrate_domain.mjs` |
| Current `outside_consent_by = self` | Store explicit `Account.consent_mode = self`; keep `consent_by` for an Account UUID | `002_support_schema.sql`, `005_migrate_domain.mjs` |
| Membership history | Keep Membership current-state and store all join/leave rows in `learning.membership_history` | `002_support_schema.sql`, `005_migrate_domain.mjs` |
| Current `events` | Map `beat`/`note` to `reading.reading_event`; leave other kinds for the next pass | `005_migrate_domain.mjs` |
| Duplicate reading rows | Keep latest `last_beat`; on a tie keep greatest seconds | `005_migrate_domain.mjs` |

Machine identity for Araby:
`work = deterministicUlid("legacy-work:araby")`; its expression, publication,
unit, asset, rights and contribution rows are seeded together. The catalogue
row has `status = withdrawn`; the shelf query does not include it.

Discourse shape:
- Conversation `kind = discourse`
- Message `kind = discourse_prompt | discourse_response | board_answer | board_comment`
- Message `state = working | done` where the source has it

## Proposed defaults for the remaining decisions

| Decision | Recommended default | Why |
|---|---|---|
| Title-only leaf requirements | Quarantine ambiguous rows; migrate only rows that resolve to a publication/unit | A bare `Chapter III` has no publication context; guessing would corrupt requirements |
| Unresolved assignment unit | Quarantine `midsummer Act I` until an ordinal/unit mapping is agreed | The assignment currently cannot be validated against its publication |
| Board-note annotation votes | Quarantine the two votes until Learning has a target vote-on-message entity | They no longer target an Annotation; silently dropping them is worse |
| Remaining event kinds | Map AI/review events to `assessment.judgment`; leave operational events in infrastructure audit | Keeps operational telemetry out of the semantic model |
| `club_scores` / `standing` | Recompute/views, not source-of-truth tables | Both are derived reputation projections |
| Selector offsets | Keep word offsets as a supported selector mode; add an explicit mode if character offsets are introduced | Current annotations and reading progress are word-anchored |
| Assessment policy versions | Export immutable policy versions with the judgment snapshot; no database policy registry for now | Reproducibility without a second configuration authority |

## Still missing before a full migration

- Catalog metadata seed for `subject`, `collection`, `lens`, `identifier` and
  their join tables.
- Code/time for the defaults above that are not implemented yet.
- A rehearsal against a real PostgreSQL shadow database restored from a
  production snapshot (the current rehearsal uses an in-memory PostgreSQL
  instance).
- Explicit approval for the one-way live cutover.

No production schema or data has been changed by this proposal.
