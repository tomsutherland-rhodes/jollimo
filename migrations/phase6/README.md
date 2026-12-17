# Phase 6 — single-ontology target migration

**Status:** the target schema (`001` + `002`) is applied to production as 54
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
    context/kind/state, message votes, membership history
  - field extensions for accounts (including consent mode), annotations,
    notifications and intertext links

- `migration-map.json` — maps every current `door` table to a target table or
  an explicit disposition (`mapped`, `partial`, `derived`, `infrastructure`).
  It records resolved and remaining migration decisions.

- `003_seed_catalog.mjs` — catalog seed from the frozen
  `migrations/phase0/ids.json` sidecar and local catalogue/book sources,
  including the withdrawn legacy Araby identity, subjects, collections, lenses
  and Project Gutenberg identifiers. Dry-run by default; `--apply`
  requires `PHASE6_DATABASE_URL` pointing at a shadow database.

- `004_export_snapshot.mjs` — read-only exporter for the domain source tables.
  It omits authentication secrets and writes a private temporary snapshot; the
  snapshot is not committed.

- `005_migrate_domain.mjs` — maps a snapshot into reading, learning and
  assessment. Includes events, membership history, consent mode, Araby
  referent resolution and discourse/board mapping. Dry-run reports counts and
  unresolved rows; `--apply` requires a shadow database with 001 + 002 and the
  catalog already seeded.

- `006_expose_target.sql` — grants the server-side `service_role` access to the
  target schemas and adds them to PostgREST's exposed schema list. Contains a
  cluster-wide `ALTER ROLE`; never run it against the isolated shadow database.

- `_legacy.mjs` — the withdrawn Araby identity shared by the catalog seed and
  domain resolver.

## Current shape

- 41 current `door` tables are accounted for.
- Current map: 25 mapped, 5 partial, 2 derived, 9 infrastructure.
- **No current table is left without a target or disposition.**
- 54 target tables exist across the four schemas after 001 + 002.

## Production state (2026-12-17)

- Target schemas and 54 tables applied to production.
- Catalog backfill: 722 works, 151 agents, 722 expressions, 722 publications,
  722 rights statements, 5,040 assets, 5,040 units, 722 contributions, 620
  publication events, 1,444 slug aliases, 18 subjects, 763 work-subject links,
  2 collections, 60 collection items, 10 lenses, 720 work-lens links and 54
  Project Gutenberg identifiers.
- Domain backfill from snapshot `jollimo-phase6-domain-20261217-191334.json`:
  153 accounts, 79,401 reading events, 43 clubs, 125 current memberships, 221
  membership-history rows, 854 annotations, 34 checkpoint responses, 187
  definitions, 72 definition votes, 12 annotation votes, 2 message votes, 4
  annotation-vote reviews, 378 leaf states, 159 leaf requirements, 16
  game-content rows, 7 intertext links, 383 notifications, 213 attention
  events, 17 assignments, 2 claims, 2 verdicts, 80 conversations, 176
  participants, 90 messages and 245 judgment rows.
- `door` remains the live application schema; target reads/writes are not cut
  over.
- Remaining quarantined rows are the ones listed below; the unresolved
  decisions have not been changed by the backfill.

Auth, sessions, devices, enrolment/seat tokens, push transport, settings and
operator workflows remain infrastructure and are not redefined by this
ontology migration. `settings` contains secrets and must not be migrated into
semantic tables or assessment snapshots.

## Target access

- `service_role` has `USAGE` on all four target schemas and table grants on
  every target table; `anon` and `authenticated` do not.
- PostgREST's exposed schema list is `public, graphql_public, door, catalog,
  reading, learning, assessment`.
- A service-key REST probe returned 200 for `catalog.work`,
  `reading.annotation`, `learning.message_vote` and `assessment.judgment`.

## Shadow database

- A real PostgreSQL database `jollimo_phase6_shadow` was created on the same
  server and populated from the 19:13 snapshot through the same 001 + 002 +
  catalog + domain program.
- Shadow counts: 17/20/15/2 tables, 722 works, 854 annotations, 2 message votes
  and 245 judgments.
- The shadow has no PostgREST exposure and no `006` role change. It is kept for
  further rehearsal; drop it when no longer useful.

## Rehearsal evidence

Earlier runs used an in-memory PostgreSQL instance; the 19:13 run used the real
`jollimo_phase6_shadow` database. Production reads/writes remain on `door`.

- `001 + 002` created 54 tables, including `learning.message_vote`.
- Catalog seed rehearsal: 722 works, 151 agents, 722 expressions, 722
  publications, 722 rights statements, 5,040 assets, 5,040 units, 722
  contributions, 620 publication events, 1,444 slug aliases, 18 subjects, 763
  work-subject links, 2 collections, 60 collection items, 10 lenses, 720
  work-lens links and 54 Project Gutenberg identifiers.
- Domain rehearsal migrated:
  - 153 accounts, 79,401 reading events
  - 43 clubs, 125 current memberships, 221 membership-history rows
  - 854 annotations/selectors, 34 checkpoint responses
  - 187 definitions, 72 definition votes
  - 12 annotation votes, 2 message votes, 4 annotation-vote reviews
  - 378 leaf states, 159 leaf requirements
  - 16 game-content rows, 7 intertext links
  - 383 notifications, 213 attention events
  - 17 assignments, 2 claims, 2 verdicts
  - 80 conversations, 176 participants, 90 messages
  - 245 assessment judgments (message-safety and AI/review evidence)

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
- **AI/review events** (`qwen-review`, `note-review`, `checkpoint-draft`,
  `flag_raised`) map to `assessment.judgment` when their subject exists;
  operational events remain infrastructure audit.
- **Duplicate reading rows** resolve to the latest `last_beat` (and greatest
  seconds on a tie).
- **Board-note votes** map to the new `learning.message_vote` support table.
- **Leaf requirements** resolve via publication-scoped title matching or group
  word totals; the four malformed `midsummer::::Act II` rows remain reported.
- **Assignment spans**: `midsummer Act I` resolves to the Act I scene range.
- The `ap-prufrock-and-other-observations` legacy book slug maps to the current
  `prufrock-and-other-observations` publication.

## What remains unresolved in the current snapshot

The program reports rather than invents these rows:

- **Four leaf requirements** use the malformed `midsummer::::Act II` reference;
  **39** duplicate target `(unit, leaf)` keys are collapsed under the
  `LeafRequirement` primary key.
- **Twelve duplicate reading rows** are collapsed to the latest leaf state.
- Non-reading infrastructure **events** (login, operator view, chat/housekeeping
  and similar) remain in the source audit; AI/review event proposals now map to
  `assessment.judgment` when their subject migrated.
- Leaf-requirement groups are resolved by publication-scoped title matching or
  by comparing the group's total words with unit word counts; ambiguous groups
  are not guessed.
- The one `midsummer Act I` assignment now maps to the Act I scene span (two
  target units).
- Board-note votes now map to `learning.message_vote`.

## What still needs decisions before cutover

- how to handle the four malformed `midsummer::::Act II` leaf requirements
- how to preserve or discard the duplicate leaf/reading rows beyond the
  current collapse policy
- whether derived `club_scores` / `standing` are materialized or views
- word-offset vs character-offset selector mode
- whether assessment policies live in exports or a database registry

Catalog metadata is seeded from local catalogue metadata: 18 subjects, 2
collections, 10 lenses, 54 Project Gutenberg identifiers and their join rows.

See `DECISIONS.md` for the default decision proposal covering these open items.

## Validation done

- `001_target_schema.sql` loaded into fresh in-memory PostgreSQL: all 39 tables.
- `001 + 002` loaded: all 54 tables.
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
