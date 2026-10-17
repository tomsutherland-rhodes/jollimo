# FIDELITY — the code as it stands

**15 October 2026.** A read-only sweep of the whole codebase, the day before the next layer of work.

> **WHAT WAS DONE ABOUT IT, the same evening.** Every finding in §2 and §3 and ten of the eleven in §4
> are fixed, in five commits after this report: the credential (§2.1), the redirect (§2.2), failure
> pages, security headers, the phone breaks, the undo point, validation at the save door, one unowned
> rule, `EDIT_SURFACE` derived from the registry, and the calendar's colours moved into the modules.
> The one left is §4's budget-page note, which was not a bug: the code had deliberately let the money
> page set the numbers it judges against, and PRODUCT.md said otherwise. The document was amended to
> say what the code does. §7's dead file and its test were left alone on purpose — see the note there.
> Read §5 (test gaps) and §8 (the next layer) as still true and still the work order.

**Scope:** 85 source files, 34 migrations, 33 vitest files, 17 browser specs.
**Method:** three independent read-only audits — security and data access, doctrine and dead code, tests
and accessibility — plus measurements taken directly: `tsc`, `eslint`, `npm test`, `npm run test:browser`,
`npm run build`, `npm audit`, the live response headers, and greps built for each specific claim below.
**Every load-bearing finding in §2 was then re-read by the person writing this**, because an audit's
finding is a lead and not evidence. Two audit claims were dropped that way (§9).
**Not covered:** no penetration test, no load test, no write to the live database, no signed-in session
on production. §9 lists exactly what this cannot see.

---

## 1. The verdict

| Dimension | State | One line |
|---|---|---|
| Type discipline | **Strong** | 0 `any`, 0 suppressions, 2 `as unknown as`. Rare and worth protecting. |
| Leftovers | **Clean** | 0 `console`, 0 `debugger`, 0 TODO/FIXME across src and tests. |
| Entitlement | **Strong, and load-bearing** | every page and action gates through `openEvent`/`openForEdit`; RLS is on with **zero policies**, so application code is the only guard. |
| Invitations | **BROKEN — critical** | the invitation link is a real Supabase credential, shown to anyone on the event. §2.1 |
| Redirects | **Broken — medium** | `//evil.com` passes the "only our own paths" check in five places. §2.2 |
| Failure modes | **Absent** | no `error.tsx`, no `not-found.tsx`, no `loading.tsx`, and the store throws by design. §3 |
| HTTP surface | **Naked** | no CSP, no frame-ancestors, no nosniff, no referrer policy; `X-Powered-By` exposed. §3 |
| Doctrine | **Four of six hold** | 0032, one door and one scope hold; "a lens touches one line" and "products don't write" drift. §4 |
| Test fidelity | **Good where it looks** | 48 of 85 files are named by a unit test; the whole Postgres layer is mocked by every unit test, and the browser suite runs on an in-memory store. §5 |
| Phone | **Two real breaks** | `/guests` scrolls sideways at 390px; the theme switch sits on content. §6 |
| Debt | **Moderate, and knowable** | one dead file, ~22 uncalled exports, one contract the app never enforces, 17 unused tables. §7 |

---

## 2. The one thing to fix before anything else

### 2.1 CRITICAL — the invitation link is a sign-in credential, and the page prints it

**The chain, every link read and confirmed:**

1. `src/lib/members.ts:137-143` — `joinLink()` calls
   `supabaseAdmin().auth.admin.generateLink({ type: "magiclink", email })` and returns
   `${appUrl()}/join?token_hash=…`. That is **a real Supabase sign-in credential for that address**, not
   an app token.
2. `src/app/(app)/e/[id]/people/actions.ts:29-40` — `invite` gates on `openEvent()`, whose own comment
   says "the owner **or anybody already on the event**… There are no tiers, so anybody on the event can
   add somebody else". It then calls `inviteMember()` with **any** address.
3. `src/app/(app)/e/[id]/people/page.tsx:94-95` — the page calls `joinLink()` for the member just added
   and renders the result as a **link and a QR code**.
4. `src/app/(app)/e/[id]/people/page.tsx:495-500` — **"Show their link"** does the same for every
   existing member, on demand, with no invite needed.
5. `src/app/join/route.ts:24` — `sb.auth.verifyOtp({ type, token_hash })`, then a session is made.
6. `src/lib/auth.ts:49-52` — the account is found **by email** (`findOne("accounts", { email })`), so that
   session *is* the account: every event they own, and every event they are on.

**What that means.** Any signed-in person can create an event, "invite" any address they know, and read a
working sign-in link for it off the screen. Pressing it signs them in as that person. There is no email
round trip and the victim does nothing. It is a cross-account takeover primitive that the interface
presents as a convenience.

**How exposed it is today:** the live database holds 3 accounts, all trusted, so the practical risk this
morning is nil. It becomes a real one the moment a fourth person has an account — which is exactly what
"more people testing" means.

**The unverified link in the chain:** whether Supabase's `generateLink` succeeds for an address with no
user. For an address that *has* an account — the takeover case — it certainly returns a usable link. That
needs one live admin call to settle, and it changes nothing about the fix.

**Options, smallest first.**

- **A. Stop showing the credential (minutes).** Delete the link card and "Show their link"; keep the
  membership row, which still works when the person signs in themselves. This closes the hole today and
  costs the invitation flow — the very thing being tested this morning.
- **B. Replace it with an app-signed invitation (the real fix, an afternoon).** A token in the shape of
  `planner/press.ts`'s HMAC — `(eventId, email)`, no credential — that grants **this one event** and
  nothing else, and expires. The invitation becomes "see and edit this event", which is what it was
  trying to be, and what REVIEW.md item 1 actually asks for. It needs a decision first: may an invited
  person work on a plan without an account of their own? (The participant link `/you/<token>` already
  says yes for a person's own page.)
- **C. Mail it (correct, and the largest).** A credential belongs in the invitee's inbox, not on the
  inviter's screen: `inviteUserByEmail`, or a magic link sent by a mail service. Resend was removed in
  the strip; this needs a provider, a key, and a decision about who pays. It also fixes the "her link
  never arrived" problem waiting behind Supabase's built-in mailer.

**Recommendation:** A now, B next, C when mail is part of the product anyway. A and B together are the
first item of the next layer, not a footnote to it.

### 2.2 MEDIUM — "only our own paths" is not a same-origin check

Five sites guard a redirect with `value.startsWith("/")`, which `//evil.com` satisfies — and `new URL()`
reads a protocol-relative URL as another site. Rejection of `/\evil.com` matters too, because browsers
normalise the backslash.

```
"/events"        -> https://jollimo.com/events        ours
"//evil.com"     -> https://evil.com/                 EXTERNAL
"/\\evil.com"    -> https://evil.com/                 EXTERNAL
```

Sites: `src/app/join/route.ts:19,33`, `src/app/auth/callback/route.ts:23-24,40`,
`src/app/login/page.tsx:30,47,49`, and the recovery redirect in `src/middleware.ts`.
Impact: a `jollimo.com` link that lands the visitor on somebody else's site after signing in — the code's
own comment calls that "a gift to a phishing email". Fix: one `safeNext(next, origin)` that resolves and
compares origins, used by all five, with a test that asserts `//evil.com` never leaves the site.

---

## 3. Failure and the HTTP surface

- **No failure has a voice.** `src/app` has no `error.tsx`, `global-error.tsx`, `not-found.tsx` or
  `loading.tsx`, and `src/lib/store/supabase.ts:36-38` **throws** on any database error by design. A
  Supabase blip, a bad write or a thrown render therefore lands on Next's default error page — no
  sentence, no way back, on a live app. Two files and an hour.
- **No security headers.** `next.config.ts` is empty; the live response carries HSTS (Vercel's) and
  `X-Powered-By: Next.js`, and nothing else — no CSP, no `frame-ancestors`, no `X-Content-Type-Options`,
  no `Referrer-Policy`. With bearer tokens in URLs (`/you/<token>`), a referrer policy is not decoration.
- **`/join` is a GET that signs in and writes** (`join/route.ts:13-33`): no Origin check, and the OTP
  `type` comes from the query string. Login-CSRF is the shape of it.
- **`/api/dev/reset` is correctly inert in production** — it 404s unless the store is the in-memory one,
  and it can only ever touch that process's memory. Its one residual is that the guard is `NODE_ENV`
  alone, so a publicly exposed `next dev` is wiped by one anonymous POST. Solid; worth a comment saying
  what it depends on.

---

## 4. Doctrine, claim by claim

| # | Claim | Verdict | Evidence |
|---|---|---|---|
| C1 | 0032: `data` is never read except by the module that wrote it | **HOLDS** | reads are `events.ts:76` (pass-through, `unknown`), `fromEvent.ts:87` and `planner/plan.ts:29` (travel's reader), `cockpit.ts:107` (asks the module). No page or component reaches inside. |
| C2 | `savePlan()` is the one door every plan write goes through | **HOLDS, with a hole inside the door** | only two `store.update("events")` sites: `planner/edit.ts:111` and the undo swap at `edit/actions.ts:209` (documented, and it *is* the way back). **But** `undoPointFor` keeps `data`/`endDate`/`headcount` (`edit.ts:149-151`) while the same patch writes name, date, place and currency (`edit.ts:544-554`) — so undo after a rename or a moved start date restores the days and not the event. |
| C3 | One place decides the scope | **HOLDS** | `scopeFor` (`sets.ts:144`) is the only production scope. The hand-built `legacyScope` (`money.ts:90`) is unreachable — its callers are dead. |
| C4 | A module is a lens; adding a type touches one line | **DRIFTS** | three files, not one: `planner/edit.ts:64-65` (`EDIT_SURFACE` lists all three keys), `app/globals.css:293-294` (`.cal-span[data-mod="party"|"bbq"]`). Adding a type also means a module file, a template, and a registry line — five places. |
| C5 | Products of the engine read; The Plan writes | **DRIFTS once** | `app/(app)/e/[id]/budget/page.tsx:25` is `<form action={saveBudget}>` — a write on a page PRODUCT.md calls a product. The calendar, overview, packing, itinerary and /sample are clean. |
| C6 | The two gaps are counted by one rule | **DRIFTS** | outcome agrees, helpers do not: `board/page.tsx:87` hand-writes `!item.owner`; `cockpit.ts:162` `isUnowned` is imported only by the calendar components. |

Two more that the doctrine does not name but the code assumes:

- **`validatePack()` has no caller in src** (`planner/validate.ts:46`; 37 references in tests). Every plan
  the app saves is written without passing the contract that the tests enforce. The tests validate plans;
  the product does not.
- **`planner/access.ts` is dead** — 50 lines modelling `pack.people`, an access shape replaced by
  `members.ts`. Only a test imports it.

---

## 5. Tests: measured, not assumed

- **48 of 85** source files are named by a vitest file. The largest untested ones: `DayForms.tsx` (351),
  `board-drag.tsx` (339), `guests/page.tsx` (293), `shell.tsx` (248), `start/page.tsx` (166).
- **The Postgres layer is untested.** Every unit test mocks `@/lib/store`; `store/supabase.ts` is reached
  by no test, and the 17 browser specs run against `store/memory.ts`. The SQL, the snake↔camel mapping and
  `storeMode()`'s production guard have never been executed by a test.
- **`modulePage()` (`planner/eventPage.ts`)** — the three lines that make a party's `/packing` a 404 — is
  never executed by any test, though it is one of the doctrine's best demonstrations.
- **Asserted nowhere:** `/start`'s three refusals; the packing page at all (no spec visits `/packing`);
  a tick being remembered; the `/events` list and its empty state; how *much* the money moves when
  somebody answers "out"; the "+N more" caps; the budget form's field names.

**The five to write first**, in order — each one named with the bug it would have caught:

1. `tests/store.test.ts` — `storeMode()` is `"supabase"` under `NODE_ENV=production` even with
   `JOLLIMO_DEV_STORE=memory` → *a deploy that silently writes to a per-request store.*
2. `tests/start-actions.test.ts` — missing name, bad date, unknown type → `/start?err=…` and the sentence
   → *an event created with an empty name.*
3. `tests/planner-pack-page.test.tsx` — render `packing/page.tsx` for a travel event with `packing: []`,
   and for a party → *a party opening travel's blank packing page.*
4. `tests/packing-list.test.tsx` — tick one box, assert the key is `category|text` and that "Check all"
   writes every key → *ticks keyed by DOM position, so adding a line unticks the list.*
5. `tests/browser/phone.spec.ts` at 390px — every `.pl-guest-row` fits the viewport → *the sideways
   scroll in §6.*

---

## 6. The phone, and the keyboard

The board stacks and the calendar was built at 390px, but two things are genuinely broken and the rest is
smaller than it looks:

- **HIGH — `/guests` scrolls sideways at 390px.** `.pl-guest-row` (`planner.css:523`) is a seven-column
  grid with a ~720px minimum and no collapse rule, while a comment just above it claims one exists. One
  media query, below 1000px, one column.
- **HIGH — the theme switch sits on content.** Fixed bottom-right, `z-40` (`layout.tsx:41-43`), nothing
  reserved: it covers the footer's right-hand line and the last row of any page. It sat exactly on the
  calendar's day summary. Either give the body bottom padding or move it into the header.
- **HIGH — the calendar's day number is the only link in a phone cell**, at roughly 14×16px
  (`globals.css:314`). Make the cell the target.
- **MED** — focus is nearly invisible: `.btn:focus-visible` (`globals.css:163`) removes the outline and
  draws an 8%-opacity ring. **MED** — the theme switch's buttons are ~24px tall. **MED** — `role="grid"`
  with no `role="row"` and no arrow keys. **MED** — at phone width a span is a 6px bar with
  `font-size: 0` and the chips are hidden, so "who is looking after it" is carried by colour and hover
  alone. **MED** — `/start` and `/login` errors are a coloured `<p>` tied to no control. **MED** — the
  sticky nav wraps to two or three pinned rows at 390px, ~150px of screen.

---

## 7. Debt ledger

| Item | Measure | Note |
|---|---|---|
| Dead file | `src/lib/planner/access.ts`, 50 lines | **Left alone on purpose.** It is unreachable from `src/`, but `tests/planner-pack.test.ts` uses it as a written spec for an access model the app abandoned (`pack.people`). Deleting it deletes that record, which is a decision about the product's history rather than a fix. |
| Uncalled exports | ~22 | `canSee`, `checkAccess`, `denialMessage`, `requireSession`, `itemShare`, `lodgingShare`, `dayShare`, `ITEM_BASES`, `tripPeople`, `pageHref`, `dayFor`, `storedScope`, `setParticipantCount`, `renameParticipant`, `holderOf`, `roleGaps`, `withRole`, `withoutRole`, `headsFor`, `withGuest`, `withoutGuest`, plus `daysInMonth` (added yesterday, test-only) |
| Unreadable fields | `pack.links` maintained and validated, shown nowhere; `events.publicToken` written, read nowhere | drop, or finish |
| Duplicated logic | `party/template.ts` vs `bbq/template.ts`: 86 of 130 code lines identical (66%), including an identical `block()` helper and the `friends` arithmetic | the evidence the BBQ module file asked for |
| Duplicated rules | `scopeFromForm` (`edit.ts:273`) vs `scopeIdsFromForm` (`edit.ts:430`); audience compared by hand at `events.ts:189` and `start/actions.ts:29` despite `isForOthers()`; `normaliseEmail` in both `access.ts:17` and `members.ts:18` | |
| Unused schema | **20 tables created, 3 read**; 17 unreferenced (`chat_messages`, `tickets`, `seats`, `steps`, `money_lines`, `suppliers`, `guests`, `fees`, …) | 14 tables have RLS on and zero policies |
| Dependency | 1 high advisory — `source-map-js` via `@tailwindcss/postcss` | build-time only; nothing the server or browser runs. `npm audit fix` and re-run the suite |
| Onboarding | `.env.example` has 5 keys; the app reads 3 more that are in **neither** file (`JOLLIMO_DEV_STORE`, `JOLLIMO_DEV_LOGIN`, `JOLLIMO_PRESS_SECRET`) | the browser suite cannot be run from the example |
| Size | `board/page.tsx` 634, `planner/edit.ts` 585, `people/page.tsx` 562, `Budget.tsx` 515, `types.ts` 513 | the board holds render, two counts, undo and roles; one rule at line 87 |

---

## 8. The next layer — three phases

### Phase 0 — before another person is invited (half a day, all of it small)

1. **Close the credential leak.** A now (delete the link card and "Show their link"), B as the proper
   replacement (§2.1). Nothing else in this report matters as much.
2. **`safeNext()`** — one helper, five call sites, a test that `//evil.com` never leaves the site (§2.2).
3. **Give failure a voice** — `error.tsx`, `not-found.tsx`, one branded sentence and a way back (§3).
4. **Security headers** — CSP (report-only to start), `frame-ancestors`, `nosniff`, `Referrer-Policy:
   same-origin`, and drop `X-Powered-By` (§3).
5. **`.env.example`** parity, including the three dev switches (§7).

*Exit test:* an invited stranger cannot obtain a credential; a broken link and a broken database both say
something a person can act on; `curl -D -` shows the headers.

### Phase 1 — deliver the invitation (REVIEW.md #1, and the reason Phase 0 exists)

The link already exists and is the right *idea*; it is the delivery that has never been built: a copy
button, the QR the app already knows how to make, and a share sheet on a phone. With B in place this is a
UI change on one card. It also settles REVIEW.md #6 — the traveller's page never says who sent it, and an
invitation that arrives with the organiser's name on it fixes both at once.

*Exit test:* two people, two devices, one event, no copy-paste by hand.

### Phase 2 — the engine's next: a wedding, and the money's unit

PRODUCT.md's queue says a wedding is next, and REVIEW.md #5 says the largest remaining modelling question
is that **the money's unit is the roster** — a caterer quotes per guest, a family pays per household, and
"settled up" is not in the engine either. These are the same work seen twice: a wedding is the first type
that needs suppliers, deposits and payment dates, and deposits and payment dates are money with a unit
that is not "per person on the roster". Doing them together is honest; doing the type first would put a
second money model in by accident.

*Exit test:* a wedding with a supplier, a deposit and a per-guest figure, and the budget page still says
one thing about the total.

### Phase 3 — the debt budget (an hour a week, not a project)

`validatePack` at the save door · the unowned rule called from one place · `EDIT_SURFACE` derived from
the modules' own `pages` · span colours from a token the module declares, not three CSS keys · the two
one-day templates lifted into one builder · dead exports and the dead file · a one-column `/guests` ·
the focus ring · the calendar's phone tap target.

---

## 9. What I could not check, and two claims I dropped

- **No live penetration test.** §2.1 is proven by reading every link in the chain, not by exploiting it.
  Whether `generateLink` mints a link for a *non-existent* address needs one admin call; the
  existing-account case does not.
- **No writes to production.** `check:schema` is read-only: **3 accounts, 1 event**, and every column the
  app writes is present. It does not check all 34 migrations.
- **The live database's policies** are asserted from the migrations (14 tables, RLS on, zero policies),
  not from the running project.
- **No signed-in session on production**; the browser suite is the evidence for behaviour, and it runs on
  the memory store.
- **Dropped after re-reading:** a claim that the board's two counts were computed differently from the
  cockpit's (they agree in outcome; only the helper is duplicated, §4 C6), and a claim that the dev-reset
  route was reachable in production (it 404s — §3).

---

## 10. Questions for the product owner

1. **May an invited person work on a plan without an account?** The answer decides Phase 0.1's shape: an
   event-scoped link says yes; a mailed credential says no.
2. **Is email part of the product, or is handing over a link the delivery?** If the former, a provider is
   a Phase 0 line item, because Supabase's built-in mailer will not reach a stranger's inbox.
3. **Does the fee come back?** The S$50 line is gone from the code and the columns are unread. A wedding
   with deposits and payment dates raises it again, and it is cheaper to decide before the money's unit
   work than after.
4. **What is "done" for a type?** The BBQ proves a type can add nothing; the wedding will need something
   the engine does not have. Knowing which of those is the norm decides how the next three types get
   built.
