# Phase 6 — single-ontology target migration

**Status:** draft, not applied. No production schema or data has been changed.

This directory is the first migration artifact for making
[docs/ONTOLOGY-V2.md](../../docs/ONTOLOGY-V2.md) the live data model instead of
a sidecar specification.

## Files

- `001_target_schema.sql` — creates four semantic schemas:
  - `catalog` (17 tables)
  - `reading` (10 tables)
  - `learning` (10 tables)
  - `assessment` (2 tables)

  It includes the `assessment.judgment` / `judgment_review` ledger from
  ONTOLOGY-V2 §7 and a first-class `reading.checkpoint_response`.

- `migration-map.json` — maps every current `door` table to a target table or
  an explicit disposition (`mapped`, `partial`, `needs_schema_extension`,
  `blocked`, `derived`, `infrastructure`).

## What is still blocking a live cutover

The target DDL is valid for the documented ontology, but the current application
uses domain features that V2 does not yet model. The map records them
deliberately rather than silently dropping them:

- glossary definitions and votes
- annotation votes, lifts, traces and structure marks
- leaf requirements
- circle texts, class chat and private messages
- handouts and game content
- extra current fields on accounts, annotations, notifications and intertext links

Those need target entities or target-field extensions before the supported data
can be migrated losslessly. The migration order is in `migration-map.json`.

Auth, sessions, devices, enrolment/seat tokens, push transport, settings and
operator workflows stay infrastructure and are not redefined by this ontology
migration. `settings` contains secrets and must not be migrated into semantic
tables or exported in assessment snapshots.

## Validation done

- `001_target_schema.sql` was loaded into a fresh in-memory PostgreSQL instance;
  all 39 tables were created successfully.
- `migration-map.json` was parsed and checked against the current 41 `door`
  table names; all tables are listed, with no extras.

This is not a production apply and does not prove the row-level migration. The
next step is to resolve the blocked features, add their DDL and row mappings,
then rehearse in a shadow database from a production snapshot. Applying this to
the live database is a one-way door and requires an explicit go-ahead.
