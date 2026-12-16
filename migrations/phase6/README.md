# Phase 6 — single-ontology target migration

**Status:** draft, not applied. No production schema or data has been changed.

This directory is the migration artifact for making
[docs/ONTOLOGY-V2.md](../../docs/ONTOLOGY-V2.md) the live data model instead of
a sidecar specification.

## Files

- `001_target_schema.sql` — creates the four semantic schemas:
  - `catalog` — 17 tables
  - `reading` — 10 tables
  - `learning` — 10 tables
  - `assessment` — 2 tables

  It includes the `assessment.judgment` / `judgment_review` ledger from
  ONTOLOGY-V2 §7 and a first-class `reading.checkpoint_response`.

- `002_support_schema.sql` — runs after 001 and adds current reading/classroom
  support:
  - `reading`: definitions and votes, annotation votes/lifts/traces, structure
    marks, leaf requirements/state, game content and annotation-vote review
  - `learning`: circle texts, handouts, conversation participants, message
    context and message kind/state
  - field extensions for accounts, annotations, notifications and intertext
    links

- `migration-map.json` — maps every current `door` table to a target table or
  an explicit disposition (`mapped`, `partial`, `derived`, `infrastructure`).
  It also lists resolved and remaining migration decisions.

- `003_seed_catalog.mjs` — catalog seed from the frozen
  `migrations/phase0/ids.json` sidecar and local catalogue/book sources,
  including the withdrawn legacy Araby identity. Dry-run by default; `--apply`
  requires `PHASE6_DATABASE_URL` pointing at a shadow database.

- `004_export_snapshot.mjs` — read-only exporter for the domain source tables.
  It omits authentication secrets and writes a private temporary snapshot; the
  snapshot is not committed.

- `005_migrate_domain.mjs` — maps a snapshot into reading, learning and
  assessment. Includes Araby referent resolution and discourse/board mapping.
  Dry-run reports counts and unresolved rows; `--apply` requires a shadow
  database with 001 + 002 and the catalog already seeded.

- `_legacy.mjs` — the withdrawn Araby identity shared by the catalog seed and
  domain resolver.

## Current shape

- 41 current `door` tables are accounted for.
- Current map: 21 mapped, 9 partial, 2 derived, 9 infrastructure.
- **No current table is left without a target or disposition.**
- 52 target tables exist across the four schemas after 001 + 002.

Auth, sessions, devices, enrolment/seat tokens, push transport, settings and
operator workflows remain infrastructure and are not redefined by this
ontology migration. `settings` contains secrets and must not be migrated into
semantic tables or assessment snapshots.

## Rehearsal evidence

All runs used a fresh in-memory PostgreSQL instance and a temporary source
snapshot; no production database was written.

- `001 + 002` created 52 tables.
- Catalog seed rehearsal: 722 works, 151 agents, 722 expressions, 722
  publications, 722 rights statements, 5,040 assets, 5,040 units, 722
  contributions, 620 publication events, 1,444 slug aliases.
- Domain rehearsal migrated:
  - 153 accounts, 43 clubs, 125 memberships
  - 730 annotations/selectors, 33 checkpoint responses
  - 154 definitions, 72 definition votes
  - 12 annotation votes, 4 annotation-vote reviews
  - 326 leaf states, 90 leaf requirements
  - 16 game-content rows, 3 intertext links
  - 383 notifications, 158 attention events
  - 16 assignments, 2 claims, 2 verdicts
  - 80 conversations, 176 participants, 90 messages
  - 74 assessment judgments (message-safety audits)

The rehearsal caught and fixed a self-referencing FK ordering issue: annotation
thread/parent links are inserted unlinked and attached afterward.

## Decided in this draft

- **Removed Araby** is retained as a withdrawn Work/Publication/Unit. Legacy
  annotations, definitions, reading progress, claims and verdicts keep their
  referents; it is not shown on the public shelf.
- **Discourse and board notes** map to `learning.conversation` and
  `learning.message`:
  - Conversation `kind = discourse`
  - Message `kind = discourse_prompt | discourse_response | board_answer | board_comment`
  - Message `state = working | done` where present
  - The current snapshot has 9 discourse prompts and 4 board notes.
- The `ap-prufrock-and-other-observations` legacy book slug maps to the current
  `prufrock-and-other-observations` publication.

## What remains unresolved in the current snapshot

The program reports rather than invents these rows:

- **83 leaf requirements** use ambiguous or stale title-only unit references;
  **19** duplicate target `(unit, leaf)` keys.
- **12 reading rows** duplicate the target `(account, unit, leaf)` key.
- **93 section-membership history rows** collapse because the target Membership
  has `UNIQUE(club_id, account_id)`.
- **One assignment** uses `midsummer Act I`, which does not resolve to a unit.
- **Two annotation votes** target board notes, which now become Learning
  messages; there is no target vote-on-message entity.
- Current accounts use the literal `outside_consent_by = self`; target
  `Account.consent_by` only stores Account UUIDs.

## What still needs decisions before cutover

- where `outside_consent_by = self` belongs
- whether membership history needs its own event entity
- how to repair title-only leaf requirements and unresolved assignment units
- how current `events` split across ReadingEvent, Judgment and audit
- whether derived `club_scores` / `standing` are materialized or views
- whether board-note votes need a target vote-on-message entity
- word-offset vs character-offset selector mode
- whether assessment policies live in exports or a database registry

Catalog metadata not yet seeded: `subject`, `collection`, `lens`, `identifier`
and their join tables.

See `DECISIONS.md` for the default decision proposal covering these open items.

## Validation done

- `001_target_schema.sql` loaded into fresh in-memory PostgreSQL: all 39 tables.
- `001 + 002` loaded: all 52 tables.
- `migration-map.json` parsed and checked against the current 41 `door` table
  names; all tables are listed, with no extras.
- `003_seed_catalog.mjs` dry-run and in-memory rehearsal matched.
- `004_export_snapshot.mjs` exported the current source snapshot (temporary,
  not committed).
- `005_migrate_domain.mjs` dry-run and in-memory rehearsal completed with zero
  SQL failures; target row counts matched the plan.

This is not a production apply and does not prove a final lossless cutover.
Applying it to the live database is a one-way door and requires an explicit
go-ahead plus decisions on the remaining quarantined data.
