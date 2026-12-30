# Schema baseline and migrations

The `door` schema used to live only in the production database: many tables had no
`CREATE` statement in the repository and there was no ledger of which SQL files
had been applied. Two scripts close that gap.

## What exists now

- `db/schema-baseline.sql` is a snapshot of the live `door` schema: all 47
  application tables, primary keys, foreign keys, checks, indexes, sequences, and
  the four database functions. Regenerate it with `node scripts/export-schema.mjs`
  (read-only against production; it writes only the local file).
- `scripts/migrate.mjs` applies SQL files from `scripts/migrations/` in filename
  order, records each version and SHA-256 checksum in `door.schema_migrations`,
  and refuses to re-run a file that changed after it was applied.
- `node scripts/migrate.mjs --status` lists applied and pending migrations and
  detects checksum drift. `--mark-all` records every current file as applied.
- `node scripts/test-schema-baseline.mjs` applies the baseline inside a
  transaction to a temporary `door_selftest` schema and rolls it back. It
  verifies that the baseline creates all tables, functions and indexes from
  nothing without changing production.

## Fresh environment

1. Create an empty Postgres database and apply `db/schema-baseline.sql`.
2. Run `node scripts/migrate.mjs --mark-all` so the migrations already folded
   into the baseline are recorded.
3. Run `node scripts/import-leaf-requirements.mjs --apply` to fill the
   authoritative reading requirements from the catalogue.

## Existing environment

The production ledger was initialised with `--mark-all` after applying the
2026-12-30 remediation migrations, the catalogue requirement import
(`node scripts/import-leaf-requirements.mjs --apply`, 10,386 rows) and the
legacy reading-key merge (`node scripts/normalize-reading-keys.mjs --apply`).
Those two data steps are prerequisites for this release: without them the Atlas
denominator is sparse and old composite reading keys can double-count. New
migrations from now on should be added as a new file and applied with
`node scripts/migrate.mjs` (without `--mark-all`).

## Limits

The baseline is generated from the catalog and is not a byte-for-byte `pg_dump`:
it covers tables, columns, defaults, identity/generated columns, constraints,
indexes, sequences, functions and service-role grants. It does not capture
Supabase-specific extensions, roles outside `door`, or any policies (the schema
currently has none). A future CI step can apply the baseline to a disposable
database and run the migrations; that is not wired up yet.
