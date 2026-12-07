# Independent review status

**Review 1 on `cbfed12572`: BLOCK.**  
**Review 2 on `f8e4404bf5`: BLOCK.**  
**Review 3 on `e60d8ad03a`: BLOCK (B3 unproven, verdict reuse unordered).**  
Current code: `5f07746510`; independent re-review still required.

## Second/third-review fixes

### B1 — forged verdict row

- `settleClaim()` reuses only a verdict row authored by the acting teacher with `shared === false`.
- Existing verdict lookup is now ordered newest-first.
- A foreign forged row causes a new teacher-authored verdict; the forged row remains but is ignored.
- Added `scripts/repair-claim-verdicts.mjs`, dry-run by default, to quarantine legacy foreign rows.

### B2 — confirmed claim challenge

- `createChallenge()` rejects `verdict === "confirmed"` and `"overturned"` before the status check.
- Vote-based `super` remains challengeable.

### B3 — duplicate awards

- Settlement was removed from `GET /claims`.
- Settlement now runs after a claim vote or teacher decision.
- In-process lock plus deterministic `events.id` (`(account, unit, claim, role)`) and `resolution=ignore-duplicates`.
- Award insert failures are no longer swallowed; they log and return false.

## Live disposable verification

The reviewer's `db-verify.mjs` was run against this code with a unique test prefix and scoped cleanup.

```text
19 assertions passed
0 failed
CLEANUP_VERIFY accounts=0 sections=0 notes=0 errors=0
```

Covered live:

- cross-section vote and challenge refusal;
- forged verdict ignored;
- teacher verdict effective with forged row present;
- closed-claim challenge refusal;
- identical-anchor refusal;
- valid different-anchor challenge;
- no award at challenge filing;
- five concurrent settlements producing exactly one `claim` award.

## Still required

- Independent third/fourth review of this commit.
- Dry-run, then explicit approval, for the legacy verdict quarantine.
- Explicit product decision: is the removed challenge filing-time +2 intentional?
- No browser/real-person pass for the teacher claims page or pupil claim flow yet.

Do not treat the builder's live run as the independent verdict.
