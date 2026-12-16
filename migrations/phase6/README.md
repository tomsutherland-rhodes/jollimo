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

- `002_support_schema.sql` — runs after 001 and adds the support entities that
  carry current reading/classroom features into the same ontology:
  - `reading`: definitions and votes, annotation votes/lifts/traces, structure
    marks, leaf requirements/state, reading game content and annotation-vote
    review
  - `learning`: circle texts, handouts, conversation participants and message/
    conversation context
  - field extensions for accounts, annotations, notifications and intertext
    links

- `migration-map.json` — maps every current `door` table to a target table or
  an explicit disposition (`mapped`, `partial`, `derived`, `infrastructure`).
  It also lists the remaining migration-program decisions.

- `003_seed_catalog.mjs` — catalog seed from the frozen
  `migrations/phase0/ids.json` sidecar and the local catalogue/book sources.
  Dry-run by default; `--apply` requires `PHASE6_DATABASE_URL` pointing at a
  shadow database.

- `004_export_snapshot.mjs` — read-only exporter for the domain source tables.
  It omits authentication secrets and writes a private temporary snapshot; the
  snapshot is not committed.

- `005_migrate_domain.mjs` — maps a snapshot into reading, learning and
  assessment. Dry-run reports counts and unresolved rows; `--apply` requires a
  shadow database with 001 + 002 and the catalog already seeded.

## Current shape

- 41 current `door` tables are accounted for.
- Current map: 17 mapped, 13 partial, 2 derived, 9 infrastructure.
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
- Catalog seed rehearsal: 721 works, 151 agents, 721 expressions, 721
  publications, 721 rights statements, 5,039 assets, 5,039 units, 721
  contributions, 619 publication events and 1,442 slug aliases.
- Domain rehearsal migrated:
  - 153 accounts, 43 clubs, 125 memberships
  - 630 annotations/selectors, 32 checkpoint responses
  - 69 definitions, 12 definition votes
  - 12 annotation votes, 4 annotation-vote reviews
  - 311 leaf states, 89 leaf requirements
  - 16 game-content rows, 3 intertext links
  - 383 notifications, 158 attention events
  - 14 assignments
  - 71 conversations, 164 participants, 77 messages
  - 74 assessment judgments (message-safety audits)

The rehearsal caught and fixed a real ordering issue: self-referencing
annotation thread/parent links are now inserted unlinked and attached after all
annotations exist.

## Quarantined or unresolved in the current snapshot

The program reports rather than invents these rows:

- **104 notes and 1 checkpoint** reference units that no longer resolve,
  mostly the removed `araby` work.
- **9 discourse notes** (`discourse_prompt`, `discourse_working`,
  `discourse_done`) are not yet modelled by the target; Conversation/Message is
  a natural home but was not changed without a decision.
- **85 definitions, 2 votes, 3 assignments, 15 reading rows, 2 claims and 2
  verdicts** also depend on removed or unresolved units.
- **84 leaf requirements** use ambiguous or stale title-only unit references;
  **19** duplicate target `(unit, leaf)` keys.
- **93 section-membership history rows** collapse because the target
  Membership has `UNIQUE(club_id, account_id)`.
- **12 reading rows** duplicate the target `(account, unit, leaf)` key.
- Current accounts use the literal `outside_consent_by = self`; target
  `Account.consent_by` only stores Account UUIDs.

## What still needs decisions before cutover

- removed-work/orphan policy: quarantine or represent withdrawn catalogue works
- how to model discourse prompts/responses
- where `outside_consent_by = self` belongs
- whether membership history needs its own event entity
- how to repair title-only leaf requirements and unresolved assignment units
- how current `events` split across ReadingEvent, Judgment and audit
- whether derived `club_scores` / `standing` are materialized or views
- word-offset vs character-offset selector mode
- whether assessment policies live in exports or a database registry

Catalog metadata not yet seeded: `subject`, `collection`, `lens`, `identifier`
and their join tables.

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
go-ahead plus decisions on the quarantined data.
