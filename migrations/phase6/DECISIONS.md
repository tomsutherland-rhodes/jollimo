# Phase 6 default decision proposal

Status: **proposal**. These are the recommended defaults for the outstanding
migration questions. The Araby and discourse decisions are implemented in the
current draft; the others need a final yes/no before a live cutover.

## Implemented in this draft

| Decision | Default | Implementation |
|---|---|---|
| Removed `araby` work | Keep it as a **withdrawn** Work/Publication/Unit; never show it on the public shelf | `003_seed_catalog.mjs`, `_legacy.mjs`, `005_migrate_domain.mjs` |
| Discourse and board notes | Map to `learning.conversation` / `learning.message`, not passage annotations | `002_support_schema.sql`, `005_migrate_domain.mjs` |
| Legacy `ap-prufrock...` publication slug | Alias to current `prufrock-and-other-observations` | `005_migrate_domain.mjs` |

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
| `outside_consent_by = self` | Add `Account.consent_mode` (`self \| guardian \| school \| unknown`) and keep `consent_by` for an Account UUID; stop storing the literal `self` as a foreign key | Preserves the current semantics without pretending `self` is an Account |
| Membership history | Keep target Membership current-state and add a separate membership-history/event table for joins and leaves | The target's unique `(club_id, account_id)` cannot carry 93 historical rows without data loss |
| Title-only leaf requirements | Quarantine ambiguous rows; migrate only rows that resolve to a publication/unit | A bare `Chapter III` has no publication context; guessing would corrupt requirements |
| Duplicate reading rows | Keep the latest `last_beat`/greatest seconds per `(account, unit, leaf)`; record the dropped rows | Target leaf state has one row per key; no reliable history in the aggregate source |
| Unresolved assignment unit | Quarantine `midsummer Act I` until an ordinal/unit mapping is agreed | The assignment currently cannot be validated against its publication |
| Board-note annotation votes | Quarantine the two votes until Learning has a target vote-on-message entity | They no longer target an Annotation; silently dropping them is worse |
| Current `events` | Split by kind: reading beats to `reading.reading_event`, AI/review events to `assessment.judgment`, rest to infrastructure audit | Keeps operational telemetry out of the semantic model |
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
