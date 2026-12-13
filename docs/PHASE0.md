# Phase 0 — freeze and sidecar identities

**Status:** complete with recorded exceptions · 2026-12-13  
**Live keys changed:** none  
**Live rows written:** none  
**Deployment:** none

Phase 0 creates the stable identity layer needed for the v2 migration without changing any catalogue slug, unit key, route or database row.

## 1. Artifacts

| Artifact | Purpose |
|---|---|
| `migrations/phase0/ids.json` | Sidecar ULIDs for works, agents, expressions, publications and units |
| `migrations/phase0/freeze.json` | Source hashes, title/slug hashes, counts and recorded exceptions |
| `migrations/phase0/runtime.json` | Read-only count of live reading/note unit references |
| `scripts/phase0-mint-ids.mjs` | Reproducible sidecar minting; refuses to overwrite without `--force` |
| `scripts/phase0-validate.mjs` | Fails on source, slug, title, unit or referential drift |
| `scripts/phase0-runtime-check.mjs` | Read-only live reference check; stores no note bodies or account IDs |
| `migrations/phase0/` | The frozen sidecar, not a live schema |

Source snapshot:

```text
D:\_scratch\lead\jollimo-phase0-20261213-182943
catalogue.mjs 278,006 bytes
catalogue-meta.mjs 39,991 bytes
atlas-data.mjs 6,181 bytes
books.json 138,921,514 bytes
search-index.json 5,019,264 bytes
```

## 2. Counts

```text
works                    734
  public                 645
  catalogue-only           8
  archive (ap-*)          81
agents                   152
expressions              734
publications             726
units                  5,186
  book units            5,178
  pending catalogue units    8
catalogue units         1,771
book-store units        5,178
```

The 8 pending units are the catalogue works with no book record. They get stable IDs but `publication_id: null` until Phase 1.

## 3. Source freeze

The following hashes are in `freeze.json`:

```text
lib/catalogue.mjs                    75ca17929095d4ab...
lib/catalogue-meta.mjs               675367f9d90a8bb5...
lib/atlas-data.mjs                   e7e2188adfc30ab3...
rebuild-src/src/data/books.json      1a837f23d42c5857...
search-index.json                    4163ebb12d689630...
```

Also frozen:

```text
work slugs
work titles
unit titles
unit runtime keys
runtime aliases
catalogue unit arrays
book unit arrays
```

`node scripts/phase0-validate.mjs` recomputes all of them. Any drift fails the check.

## 4. Recorded exceptions

These are **pre-existing** mismatches discovered by the freeze. They were not fixed in Phase 0 because changing them would change live keys.

| Exception | Detail | Phase 1 action |
|---|---|---|
| `gatsby` unit structure | catalogue has 1 unit “Complete text”; book/search/pages already have 9 chapters | Promote the existing 9-chapter structure into the catalogue |
| `gatsby` unit title | catalogue “Complete text” vs book “Chapter I” | Resolve with the same catalogue update |
| Word-count deltas | 39 catalogue/book units differ slightly | Recompute from the publication text |
| Runtime `campbell` | reading row refers to `collected-poems-roy-campbell::1::Collected Poems`; current unit 1 is “Dedication to Mary Campbell” | Tombstone/remap in Phase 3; do not silently map |
| Runtime `discourse` | 9 note refs use `discourse::<uuid>::<uuid>`; no current book/catalogue record | Resolve retired-book identity in Phase 3 |

The validator allows only the recorded exceptions. Any new title or word-count drift fails.

## 5. Runtime check

Read-only, no bodies or account identifiers stored:

```text
reading rows              200
note rows                 471
reading unit refs          34
note unit refs             26
unmatched reading refs      1
unmatched note refs         9
```

The unmatched references are listed in `migrations/phase0/runtime.json` by unit key only. They are **not** rewritten in Phase 0.

## 6. Validation

```bash
node scripts/phase0-validate.mjs
node scripts/phase0-runtime-check.mjs
```

Expected:

```text
PHASE 0 OK
source files frozen: 5
unit titles frozen: 5186
```

The runtime check reports the 10 historical references. It exits 0 because the live database being unavailable is not a Phase 0 failure; the recorded counts are the snapshot.

## 7. What did not change

- No catalogue slug.
- No reader route.
- No unit key.
- No reading row.
- No note.
- No Supabase migration.
- No production deployment.
- No public page.

The sidecar is additive only.

## 8. Rollback

Phase 0 is reversible by deleting `migrations/phase0/` and the three scripts. Nothing else reads the sidecar yet. The source snapshot is retained outside the repository. Do not run `phase0-mint-ids.mjs --force` after Phase 1 starts; that would invalidate the mapping.

## 9. Phase 1 entry criteria

Before Phase 1:

1. Update the `gatsby` catalogue record to the existing nine-chapter book/search/pages structure.
2. Create a Publication for the 7 catalogue-only works that have no page; `araby` has a page but no book record.
3. Give every `ap-*` Work `status=archive` and exclude it from public search/Atlas.
4. Carry the 10 runtime exceptions into a tombstone/alias table.
5. Keep the freeze validator green.

The acceptance target for Phase 1 remains: **0 catalogue-only, 0 unlabelled store-only, every public unit has a page**.
