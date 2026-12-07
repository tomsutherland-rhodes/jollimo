# Independent review status

**Review 1 on `cbfed12572`: BLOCK.**  
**Review 2 on `f8e4404bf5`: BLOCK.**  
**Review 3 on `e60d8ad03a`: BLOCK.**  
Current branch `shelf` contains the code fixes plus the reproducible DB verification script. Independent re-review is still required.

## Fixes

- **B1:** `settleClaim()` reuses only teacher-authored, private verdict rows; existing lookup is ordered newest-first. A foreign forged row causes a new teacher-authored verdict. `scripts/repair-claim-verdicts.mjs` quarantines legacy foreign rows in dry-run by default.
- **B2:** `createChallenge()` rejects `verdict === "confirmed"` and `"overturned"` before the status check.
- **B3:** settlement is off `GET /claims`; settlement runs after a vote or teacher decision. An in-process lock and deterministic `events.id` with `resolution=ignore-duplicates` provide idempotency. Award insert failures are logged and return false instead of being swallowed.

## Builder-run database evidence

`scripts/db-verify-claims.mjs` is now included in the repository and review bundle. See `DB_VERIFY_EVIDENCE.md` for the full output.

```text
19 assertions passed
0 failed
CLEANUP_VERIFY accounts=0 sections=0 notes=0 errors=0
```

This is builder-run evidence, not independent verification. The reviewer must rerun the included script against a scoped disposable section using separately supplied credentials.

## Still required

- Independent re-review of the current branch.
- Reviewer-run disposable database replay with credentials.
- Dry-run, then explicit approval, for the legacy verdict quarantine.
- Explicit product decision on removing the challenge filing-time +2.
- Browser/real-person pass for the teacher claims page and pupil claim flow.
