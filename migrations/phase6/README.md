# Phase 6 — single-ontology target migration

**Status:** the target schema (`001` + `002`) is applied to production as 53
tables across `catalog`, `reading`, `learning` and `assessment`, and the
phase 6 catalog/domain backfill has populated them from a 2026-12-17 snapshot.
**No read/write cutover has been applied**; `door` remains the live application
schema.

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
  - `reading.annotation`: optional Hulu-style `subtype` for the literature and
    argument annotation families
  - `learning`: circle texts, handouts, conversation participants, message
    context/kind/state, membership history
  - field extensions for accounts (including consent mode), annotations,
    notifications and intertext links

- `migration-map.json` — maps every current `door` table to a target table or
  an explicit disposition (`mapped`, `partial`, `derived`, `infrastructure`).
  It records resolved and remaining migration decisions.

- `003_seed_catalog.mjs` — catalog seed from the frozen
  `migrations/phase0/ids.json` sidecar and local catalogue/book sources,
  including the withdrawn legacy Araby identity. Dry-run by default; `--apply`
  requires `PHASE6_DATABASE_URL` pointing at a shadow database.

- `004_export_snapshot.mjs` — read-only exporter for the domain source tables.
  It omits authentication secrets and writes a private temporary snapshot; the
  snapshot is not committed.

- `005_migrate_domain.mjs` — maps a snapshot into reading, learning and
  assessment. Includes events, membership history, consent mode, Araby
  referent resolution and discourse/board mapping. Dry-run reports counts and
  unresolved rows; `--apply` requires a shadow database with 001 + 002 and the
  catalog already seeded.

- `_legacy.mjs` — the withdrawn Araby identity shared by the catalog seed and
  domain resolver.

## Current shape

- 41 current `door` tables are accounted for.
- Current map: 23 mapped, 7 partial, 2 derived, 9 infrastructure.
- **No current table is left without a target or disposition.**
- 53 target tables exist across the four schemas after 001 + 002.

## Production state (2026-12-17)

- Target schemas and 53 tables applied to production.
- Catalog backfill: 722 works, 151 agents, 722 expressions, 722 publications,
  722 rights statements, 5,040 assets, 5,040 units, 722 contributions, 620
  publication events and 1,444 slug aliases.
- Domain backfill from snapshot `jollimo-phase6-domain-20261217-100354.json`:
  153 accounts, 66,316 reading events, 43 clubs, 125 current memberships, 219
  membership-history rows, 742 annotations, 34 checkpoint responses, 155
  definitions, 72 definition votes, 12 annotation votes, 4 annotation-vote
  reviews, 331 leaf states, 111 leaf requirements, 16 game-content rows, 4
  intertext links, 383 notifications, 163 attention events, 16 assignments,
  2 claims, 2 verdicts, 80 conversations, 176 participants, 90 messages and
  74 judgments.
- `door` remains the live application schema; target reads/writes are not cut
  over.
- Remaining quarantined rows are the ones listed below; the unresolved
  decisions have not been changed by the backfill.

Auth, sessions, devices, enrolment/seat tokens, push transport, settings and
operator workflows remain infrastructure and are not redefined by this
ontology migration. `settings` contains secrets and must not be migrated into
semantic tables or assessment snapshots.

## Rehearsal evidence

All runs used a fresh in-memory PostgreSQL instance and a temporary source
snapshot; no production database was written.

- `001 + 002` created 53 tables.
- Catalog seed rehearsal: 722 works, 151 agents, 722 expressions, 722
  publications, 722 rights statements, 5,040 assets, 5,040 units, 722
  contributions, 620 publication events, 1,444 slug aliases.
- Domain rehearsal migrated:
  - 153 accounts, 65,924 reading events
  - 43 clubs, 125 current memberships, 219 membership-history rows
  - 742 annotations/selectors, 34 checkpoint responses
  - 155 definitions, 72 definition votes
  - 12 annotation votes, 4 annotation-vote reviews
  - 331 leaf states, 111 leaf requirements
  - 16 game-content rows, 4 intertext links
  - 383 notifications, 163 attention events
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
  `learning.message` (kind/state). The current snapshot has 9 discourse prompts
  and 4 board notes.
- **Membership history** is preserved in `learning.membership_history`; the
  target Membership remains current-state only.
- **Account consent** uses `Account.consent_mode` for the explicit `self`
  value; `consent_by` stays available for Account references.
- **Reading events** map `beat`/`note` events to
  `reading.reading_event`; other event kinds stay outside this entity.
- **Duplicate reading rows** resolve to the latest `last_beat` (and greatest
  seconds on a tie).
- The `ap-prufrock-and-other-observations` legacy book slug maps to the current
  `prufrock-and-other-observations` publication.

## What remains unresolved in the current snapshot

The program reports rather than invents these rows:

- **61 leaf requirements** use ambiguous or stale title-only unit references;
  **22** duplicate target `(unit, leaf)` keys.
- **Two annotation votes** target board notes, which become Learning messages;
  there is no target vote-on-message entity.
- **One assignment** uses `midsummer Act I`, which does not resolve to a unit.
- Non-reading **events** (login, review, Qwen, infrastructure) are not part of
  `reading.reading_event` and await separate mapping.

## What still needs decisions before cutover

- how to repair/retain title-only leaf requirements and unresolved assignment units
- how the remaining event kinds split between assessment and infrastructure
- whether derived `club_scores` / `standing` are materialized or views
- whether board-note votes need a target vote-on-message entity
- word-offset vs character-offset selector mode
- whether assessment policies live in exports or a database registry

Catalog metadata not yet seeded: `subject`, `collection`, `lens`, `identifier`
and their join tables.

See `DECISIONS.md` for the default decision proposal covering these open items.

## Validation done

- `001_target_schema.sql` loaded into fresh in-memory PostgreSQL: all 39 tables.
- `001 + 002` loaded: all 53 tables.
- `migration-map.json` parsed and checked against the current 41 `door` table
  names; all tables are listed, with no extras.
- `003_seed_catalog.mjs` dry-run and in-memory rehearsal matched.
- `004_export_snapshot.mjs` exported the current source snapshot (temporary,
  not committed).
- `005_migrate_domain.mjs` dry-run and in-memory rehearsal completed with zero
  SQL failures; target row counts matched the plan.

The target schema and data backfill are now present in production. The
read/write cutover remains unapplied and is a one-way door: it requires
application cutover work and decisions on the remaining quarantined data.
