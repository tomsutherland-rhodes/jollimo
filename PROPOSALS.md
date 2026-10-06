# Proposals

Issues found while reading the codebase on 2026-10-02. Not yet scheduled or agreed.
Ordered by severity. Each one names the file and the fix, so it can be picked up cold.

Status key: `open` / `in progress` / `done` / `dropped`

---

## P1 — Security and correctness

### P1-1 Six delete actions never check the row belongs to the caller's event `open`

`removeStep`, `removeGuest`, `removeSupplier`, `removeShoppingLine`, `removePlanB`,
`removeRunningOrder` — all in `src/app/e/[id]/actions.ts`.

They call `store.remove(table, id)` directly. `store.remove` is a bare
`DELETE ... WHERE id = ?` with no event scoping (`src/lib/store/supabase.ts`). Every other
action in the file loads the row first and checks `row.eventId === eventId`; these six skip
that. `removeMoneyLine` (same file) does it correctly, so the file is internally inconsistent.

Someone with access to event A who learns a row id belonging to event B can delete B's data.

**Fix.** Mirror the `removeMoneyLine` pattern in each of the six: load the row, compare
`eventId`, return early if it does not match, then delete.

### P1-2 `/api/weekly` is unauthenticated when `CRON_SECRET` is unset `open`

`src/app/api/weekly/route.ts`. If `CRON_SECRET` is not defined in the environment the route
skips its check entirely and anyone can trigger a mass email to every seat holder of every
live event. Fine on a laptop, not fine on a real deployment.

Secondary: the `?key=` query-string fallback puts the secret in a URL, where it lands in
access logs and browser history.

**Fix.** Refuse to run in any non-local mode when `CRON_SECRET` is missing. Drop the
`?key=` fallback, or keep it but never log the query string.

### P1-3 Only `deleteEvent` checks `isOwner` `open`

Every other action in `src/app/e/[id]/actions.ts` accepts anyone who passes `open()` —
which means any logged-in user holding a seat. A seat holder can call `goLive`, `closeEvent`,
`saveEvent`, `sendInvitations`, `sendBrief`, `fillSeat`, `saveMoneyLine`.

Most consequential: a non-owner can reach `goLiveInner`, which calls `chargeFee`. That moves
real money from an account that is not theirs.

**Fix.** Decide the policy first — owner-only for money and lifecycle, seat-scoped for
day-of. Then thread `isOwner` into the `open()` helper rather than checking at each call site.

### P1-4 `/p/[token]` leaks a guest across events `open`

`src/app/p/[token]/page.tsx` reads the `?g=` guest token and renders that guest's name,
party size and note. It does not verify `guest.eventId === event.id`. The `rsvp` action
does check, so only the read path leaks.

**Fix.** Add the eventId comparison next to the token lookup.

### P1-5 `rsvp` does not re-check `event.isLive` `open`

The public page refuses to render before go-live, but the action still accepts an RSVP.
A pre-live link collects replies.

**Fix.** Add `if (!event.isLive) return` at the top of the action.

### P1-6 GitHub PAT is stored in plaintext in the remote URL `open`

`jollimo/.git/config` has `origin` set to an
`https://<user>:ghp_...@github.com/...` URL.

It is not in any committed file — `git grep` over `HEAD` is clean, so no history rewrite is
needed. But it sits in plaintext on disk, and will be re-sent on every fetch and push.

**Fix.** Revoke the token on GitHub, then reset the remote to a credential-free URL and rely
on the Git credential manager instead:

```
git remote set-url origin https://github.com/tomsutherland-rhodes/jollimo.git
```

---

## P2 — Fragile coupling and correctness bugs

### P2-1 Five actions match steps by literal title string `open`

`src/app/e/[id]/actions.ts` locates steps to auto-tick by exact title from the knowledge
base: `"Approve the budget"`, `"Send the invitations"` / `"Send a reminder"` /
`Send the thank-yous"`, `"Say when it goes live"`, `"Close the event"`,
`"Write down what the money is for"`.

Rename any of these in `src/lib/knowledge/` and the automation silently stops firing. No
error, no test, no warning.

**Fix.** Give `StepTemplate` a stable `key` slug and carry it onto `Step` as
`stepKey: string | null`. Actions match on the slug. Keep the title purely for display.

### P2-2 `saveSupplier` has a comment describing code that was never written `open`

`src/app/e/[id]/actions.ts`, `saveSupplier`. The comment says a chosen supplier's quote
should become a promise on that seat's money line. No such code follows. A chosen supplier's
quote never reaches the budget.

**Fix.** Either implement it or delete the comment, so the next reader knows which.

### P2-3 `retryFee` downgrades a comped event's fee from `waived` to `agreed` `done`

`src/lib/fee.ts`, `retryFee`. It unconditionally set `fee.status = "agreed"`. On a comped
event that overwrote `"waived"`. `chargeFee` still short-circuits on `event.comped`, so no
money moved — but the row read `agreed` for a fee that would never be charged.

Fixed alongside the tiered pricing model. The status write is now skipped when
`event.comped || fee.status === "waived"`.

### P2-4 `sendInvitations` "thank-yous" includes guests who never replied `open`

Filters `g.coming !== false`, which is true for `coming === null`. People who said nothing
get a thank-you for coming.

**Fix.** Filter on `g.coming === true`.

### P2-5 `addGuests` dedupes only against pre-existing rows `open`

The dedupe set is built before the batch is inserted, so duplicates *within a single pasted
block` create duplicate guests.

**Fix.** Seed the set, then add to it as each line is inserted.

### P2-6 Stale comment names a file that does not exist `open`

`src/lib/store/supabase.ts` header says access is decided in `lib/access.ts`. That file does
not exist; it is `lib/events.ts`.

**Fix.** Correct the comment.

### P2-7 `open()` throws plain `Error`, surfacing as 500 `open`

`src/app/e/[id]/actions.ts`, the `open()` helper. Read paths use `notFound()` / `redirect()`.
The action path throws `"Not your event"` and `"This event is read-only"`, which reach the
user as generic 500s. The read-only message is also invisible in the UI: buttons are hidden
by `b.readOnly`, so a crafted POST just fails obscurely.

**Fix.** Use a typed error the action boundary renders as a real message.

---

## P3 — Performance and tidiness

### P3-1 `middleware` makes a network round trip on every request `open`

`src/middleware.ts` calls `supabase.auth.getUser()` on every matched request — including the
public `/p/[token]`, `/r/[token]`, `/u/[name]` and `/api/weekly` routes, and every asset
except those under `fonts`. The matcher also does not exclude `public/`.

**Fix.** Narrow the matcher to the routes that actually need a session; skip the refresh on
token and asset paths.

### P3-2 `accessTo` writes during `generateMetadata` `open`

`src/lib/events.ts` — when a person row matches by email it writes `people.userId`. That
write happens inside `loadEvent`, which is called by `generateMetadata`. A mutation during
metadata generation.

**Fix.** Move the attach-login write out of the read path into an explicit action or a
middleware step.

### P3-3 `sendInvitations` sends sequentially in a loop `open`

One await per guest, no batching. A large guest list can exceed the serverless timeout and
part-send with no rollback.

**Fix.** Chunk in batches of ~20, record per-guest state, and treat a timeout as resumable.

### P3-4 `status:"failed"` messages are never retried `open`

`src/lib/mail.ts` records failures; nothing acts on them.

**Fix.** Add a resend path, or surface a count of failed messages on the Messages page.

### P3-5 Length validation is inconsistent `open`

`saveStepDecision` and `leaveSeat` cap input; `saveSupplier`, `saveEvent` and the
`saveMoneyLine` title do not.

**Fix.** One shared `str(fd, key, max)` helper used by all of them.

---

## Deferred, by the author's own note

Listed in the README as waiting for a later build, not proposals:

- Supplier payments and guest ticket money, via Stripe Connect
- Playlist
- Scoring for competitions
- Posters
- `sponsorship` and `volunteers` seats — described and switchable, but no steps of their own
- Working without signal on the day
- What went wrong, saved for next time