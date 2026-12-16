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

- `003_seed_catalog.mjs` — the first migration-program slice. It builds catalog
  rows from the frozen `migrations/phase0/ids.json` sidecar and the local
  catalogue/book sources. It is dry-run by default and only applies with
  `--apply` plus `PHASE6_DATABASE_URL` pointing at a shadow database.

## Current shape

- 41 current `door` tables are accounted for.
- 30 are mapped or partial; 2 are derived read models; 9 are infrastructure.
- **No current table is left without a target or disposition.**
- 52 target tables exist across the four schemas after 001 + 002.

Auth, sessions, devices, enrolment/seat tokens, push transport, settings and
operator workflows remain infrastructure and are not redefined by this
ontology migration. `settings` contains secrets and must not be migrated into
semantic tables or assessment snapshots.

## What still needs decisions before migration code

The target now has a home for every current table, but these data-migration
questions need an explicit decision:

- how to split current `events` rows across `reading.reading_event`,
  `assessment.judgment` and infrastructure audit;
- how to re-derive reading events/state from current aggregate `reading` rows;
- whether derived `club_scores` and `standing` stay as materialized read models
  or become views/recomputed on read;
- whether current word offsets become character offsets in `Selector`, or the
  target supports a word-offset selector mode;
- how to handle legacy Qwen vote-review proposals that were overwritten by the
  current row-update flow;
- whether assessment policy versions live only in exports or also in a database
  registry.

Auth tables remaining outside the ontology and the final cutover approval are
also still open.

## Validation done

- `001_target_schema.sql` was loaded into a fresh in-memory PostgreSQL instance;
  all 39 tables were created successfully.
- `001_target_schema.sql` followed by `002_support_schema.sql` was loaded into a
  fresh in-memory PostgreSQL instance; all 52 tables were created successfully.
- `migration-map.json` was parsed and checked against the current 41 `door`
  table names; all tables are listed, with no extras.
- `003_seed_catalog.mjs` dry-run produced: 721 works, 151 agents, 721
  expressions, 721 publications, 721 rights statements, 5,039 assets, 5,039
  units, 721 contributions, 619 publication events and 1,442 canonical slug
  aliases.
- The catalog seed was then rehearsed in a fresh in-memory PostgreSQL instance
  with 001 + 002 applied; every table count matched the dry-run.

## Current coverage and limits of the first slice

The catalog seed currently populates works, agents, expressions, publications,
rights statements, assets, units, contributions, publication events and
canonical slug aliases. It does **not** yet populate `subject`, `work_subject`,
`collection`, `collection_item`, `lens`, `work_lens` or `identifier`; those
still need the Phase 2 metadata mapping.

Two live source quirks are normalized: 102 sidecar publication years contain
the literal text `public domain` and become `null`; negative year integers are
preserved on `publication.year` but no BCE date is invented for
`first_publication` or `publication_event`.

The reading, learning and assessment contexts have not yet been migrated; that
is the next slice, along with the source-snapshot export/rehearsal harness.

This is not a production apply and does not prove the row-level migration. The
next step is to write the migration program and rehearse it in a shadow
database from a production snapshot. Applying this to the live database is a
one-way door and requires an explicit go-ahead.
