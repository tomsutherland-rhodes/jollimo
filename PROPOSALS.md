# Proposals

Issues found while reading the codebase on 2026-10-02. Not yet scheduled or agreed.
Ordered by severity. Each one names the file and the fix, so it can be picked up cold.

Status key: **open** / **in progress** / **done** / **dropped**

---

## Round 2, 2026-10-06 — every item below is done

All of P1, P2 and P3 are fixed in one pass. What changed, so this can be checked rather than
trusted:

**P1-1** All six deletes load the row and compare `eventId` before removing it, matching what
`removeMoneyLine` always did.

**P1-2** `/api/weekly` refuses to run without `CRON_SECRET` on any deployment (`VERCEL` set),
returning 503 instead of mailing everybody. The `?key=` fallback is gone: a secret in a url ends up
in access logs and browser history.

**P1-3** A policy, decided rather than assumed. Holding a seat is what lets you work on an event —
the treasurer keeps the money, comms sends the invitations, whoever is on the door ticks people in.
Three things are the owner's, because they can cost money or change who is on the committee: the
event's own details (`saveEvent`), going live and retrying the fee (both charge), and the seats
(`fillSeat`, `leaveSeat`, `setSeatMode`), plus closing, reopening and deleting. This is `openAsOwner`
in `actions.ts`, so the rule lives in one helper instead of at each call site. `sendInvitations`
still takes the event live for the owner, but refuses for anyone else with a sentence saying why.

**P1-4** `/p/[token]` now checks `guest.eventId === event.id` before rendering a guest, so a token
from another event shows nothing.

**P1-5** `rsvp` refuses when the event is not live, and sends the person to the holding note.

**P1-6** Already done: the remote is a credential-free SSH url.

**P2-1** `StepTemplate.key` and `Step.stepKey` exist now, and the seven steps the code has to find
again carry keys. `openStepByKey` prefers the key and falls back to the title, so old rows keep
working; migration 0017 adds the column and backfills what exists. Renaming a step can no longer
silently stop an automation.

**P2-2** The comment described code that was never written. Deleted. Turning a chosen quote into a
promise on a money line is a real idea, but it should ask before overwriting somebody's budget.

**P2-3** `retryFee` leaves a waived fee alone.

**P2-4** Thank-yous go to `coming === true`, so people who never replied are not thanked for coming.

**P2-5** Duplicates inside one pasted block are caught, not just against rows already in the
database.

**P2-6** Comment corrected to `lib/events.ts`.

**P2-7** `open()` no longer throws. A refusal redirects to the event with the reason on it, which the
page shows as a toast. A thrown message does not survive to the browser in a production build
anyway, which is why the old behaviour was a blank 500.

**P3-1** The middleware matcher covers only the routes that need a session. The public pages (a
guest's event page, a supplier's reply link, a ticket, an uploaded file) and the cron were each
paying for a Supabase round trip they never used.

**P3-2** Done earlier: `accessTo` is read-only, and the attach happens at the action boundary and in
the email-link callback.

**P3-3** Invitations go in batches of twenty, and stay resumable: targets are the guests with no
`invitedAt`, so pressing it again sends only the ones still waiting.

**P3-4** The Messages page says how many messages did not leave, and where to send them again.

**P3-5** One `str(fd, key, max)` helper caps every free-text field, with explicit limits on the
fields that carry names and briefs.

---

## P1 — Security and correctness

### P1-1 Six delete actions never check the row belongs to the caller's event `done`

`removeStep`, `removeGuest`, `removeSupplier`, `removeShoppingLine`, `removePlanB`,
`removeRunningOrder` — all in `src/app/e/[id]/actions.ts`.

They call `store.remove(table, id)` directly. `store.remove` is a bare
`DELETE ... WHERE id = ?` with no event scoping (`src/lib/store/supabase.ts`). Every other
action in the file loads the row first and checks `row.eventId === eventId`; these six skip
that. `removeMoneyLine` (same file) does it correctly, so the file is internally inconsistent.

Someone with access to event A who learns a row id belonging to event B can delete B's data.

**Fix.** Mirror the `removeMoneyLine` pattern in each of the six: load the row, compare
`eventId`, return early if it does not match, then delete.

### P1-2 `/api/weekly` is unauthenticated when `CRON_SECRET` is unset `done`

`src/app/api/weekly/route.ts`. If `CRON_SECRET` is not defined in the environment the route
skips its check entirely and anyone can trigger a mass email to every seat holder of every
live event. Fine on a laptop, not fine on a real deployment.

Secondary: the `?key=` query-string fallback puts the secret in a URL, where it lands in
access logs and browser history.

**Fix.** Refuse to run in any non-local mode when `CRON_SECRET` is missing. Drop the
`?key=` fallback, or keep it but never log the query string.

### P1-3 Only `deleteEvent` checks `isOwner` `done`

Every other action in `src/app/e/[id]/actions.ts` accepts anyone who passes `open()` —
which means any logged-in user holding a seat. A seat holder can call `goLive`, `closeEvent`,
`saveEvent`, `sendInvitations`, `sendBrief`, `fillSeat`, `saveMoneyLine`.

Most consequential: a non-owner can reach `goLiveInner`, which calls `chargeFee`. That moves
real money from an account that is not theirs.

**Fix.** Decide the policy first — owner-only for money and lifecycle, seat-scoped for
day-of. Then thread `isOwner` into the `open()` helper rather than checking at each call site.

### P1-4 `/p/[token]` leaks a guest across events `done`

`src/app/p/[token]/page.tsx` reads the `?g=` guest token and renders that guest's name,
party size and note. It does not verify `guest.eventId === event.id`. The `rsvp` action
does check, so only the read path leaks.

**Fix.** Add the eventId comparison next to the token lookup.

### P1-5 `rsvp` does not re-check `event.isLive` `done`

The public page refuses to render before go-live, but the action still accepts an RSVP.
A pre-live link collects replies.

**Fix.** Add `if (!event.isLive) return` at the top of the action.

### P1-6 GitHub PAT is stored in plaintext in the remote URL `done`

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

### P2-1 Five actions match steps by literal title string `done`

`src/app/e/[id]/actions.ts` locates steps to auto-tick by exact title from the knowledge
base: `"Approve the budget"`, `"Send the invitations"` / `"Send a reminder"` /
`Send the thank-yous"`, `"Say when it goes live"`, `"Close the event"`,
`"Write down what the money is for"`.

Rename any of these in `src/lib/knowledge/` and the automation silently stops firing. No
error, no test, no warning.

**Fix.** Give `StepTemplate` a stable `key` slug and carry it onto `Step` as
`stepKey: string | null`. Actions match on the slug. Keep the title purely for display.

### P2-2 `saveSupplier` has a comment describing code that was never written `done`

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

### P2-4 `sendInvitations` "thank-yous" includes guests who never replied `done`

Filters `g.coming !== false`, which is true for `coming === null`. People who said nothing
get a thank-you for coming.

**Fix.** Filter on `g.coming === true`.

### P2-5 `addGuests` dedupes only against pre-existing rows `done`

The dedupe set is built before the batch is inserted, so duplicates *within a single pasted
block` create duplicate guests.

**Fix.** Seed the set, then add to it as each line is inserted.

### P2-6 Stale comment names a file that does not exist `done`

`src/lib/store/supabase.ts` header says access is decided in `lib/access.ts`. That file does
not exist; it is `lib/events.ts`.

**Fix.** Correct the comment.

### P2-7 `open()` throws plain `Error`, surfacing as 500 `done`

`src/app/e/[id]/actions.ts`, the `open()` helper. Read paths use `notFound()` / `redirect()`.
The action path throws `"Not your event"` and `"This event is read-only"`, which reach the
user as generic 500s. The read-only message is also invisible in the UI: buttons are hidden
by `b.readOnly`, so a crafted POST just fails obscurely.

**Fix.** Use a typed error the action boundary renders as a real message.

---

## P3 — Performance and tidiness

### P3-1 `middleware` makes a network round trip on every request `done`

`src/middleware.ts` calls `supabase.auth.getUser()` on every matched request — including the
public `/p/[token]`, `/r/[token]`, `/u/[name]` and `/api/weekly` routes, and every asset
except those under `fonts`. The matcher also does not exclude `public/`.

**Fix.** Narrow the matcher to the routes that actually need a session; skip the refresh on
token and asset paths.

### P3-2 `accessTo` writes during `generateMetadata` `done`

`src/lib/events.ts` — when a person row matches by email it writes `people.userId`. That
write happens inside `loadEvent`, which is called by `generateMetadata`. A mutation during
metadata generation.

**Fix.** Move the attach-login write out of the read path into an explicit action or a
middleware step.

### P3-3 `sendInvitations` sends sequentially in a loop `done`

One await per guest, no batching. A large guest list can exceed the serverless timeout and
part-send with no rollback.

**Fix.** Chunk in batches of ~20, record per-guest state, and treat a timeout as resumable.

### P3-4 `status:"failed"` messages are never retried `done`

`src/lib/mail.ts` records failures; nothing acts on them.

**Fix.** Add a resend path, or surface a count of failed messages on the Messages page.

### P3-5 Length validation is inconsistent `done`

`saveStepDecision` and `leaveSeat` cap input; `saveSupplier`, `saveEvent` and the
`saveMoneyLine` title do not.

**Fix.** One shared `str(fd, key, max)` helper used by all of them.

---

## Deferred, by the author's own note

Listed in the README as waiting for a later build, not proposals:

- Guest ticket money, via Stripe Connect — built since this note
- Supplier payments — dropped rather than deferred, and the reason is written down in the README
- Playlist
- Scoring for competitions
- Posters
- `sponsorship` and `volunteers` seats — described and switchable, but no steps of their own
- Working without signal on the day
- What went wrong, saved for next time