# Independent review status

**Review 1 on `cbfed12572`: BLOCK.**  
**Review 2 on `f8e4404bf5`: BLOCK.**  
Current fixes are in the working tree; they are **not** independently re-reviewed.

## Review 2 blockers and fixes

### B1 — forged verdict disables teacher arbitration

- `settleClaim()` now reuses a verdict row only when it is authored by the acting teacher and `shared === false`.
- A foreign forged row causes a new teacher-authored verdict row to be inserted.
- Added `scripts/repair-claim-verdicts.mjs`, dry-run by default, which retags legacy foreign verdict rows to `claim-verdict-quarantine:` so they are ignored rather than deleted.
- `claimsFor()` still accepts only teacher-authored, private verdicts.

### B2 — confirmed claim remains challengeable

- `createChallenge()` now rejects `current.verdict === "confirmed"` and `"overturned"` before the status check.
- Vote-based `super` remains challengeable; teacher-confirmed settle does not.

### B3 — duplicate awards under concurrent page loads

- Award settlement was removed from the `GET /claims` render path.
- Settlement now runs on claim vote and teacher settlement writes.
- In-process settlement lock prevents concurrent duplicate awards in one process.
- Awards use a deterministic 53-bit `events.id` derived from `(account, unit, claim, role)` and insert with `resolution=ignore-duplicates`, using the existing event primary key as the idempotency key. No new schema is required.
- Added a pure test for award identity.

## Evidence

```text
19 unit/source tests passed
0 failed
```

Not run: database-backed concurrency replay against a disposable section. That requires explicit Tom approval and destructive cleanup; no live credentials were used for this fix.

## Still blocked

The code changes are **awaiting a third independent review**. Required before any live classroom use:

1. replay the reviewer’s disposable database tests, including the forged-verdict and concurrent-award cases;
2. verify the deterministic `events.id` insert is accepted by production and that duplicate inserts are ignored;
3. run the legacy verdict repair in dry-run, then under explicit approval;
4. confirm whether the removed challenge filing-time +2 is intentional product policy.

Do not treat the builder's fixes as a cleared review.
