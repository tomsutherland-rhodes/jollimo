# JOE — what he needs, and the build to ship

**17 October 2026.** The audit behind the next layer, for a product billed **per event, one fee, at go-live.**

---

## 0. What the pricing decision changes

Per event is the right model for this product: Joe makes five events and runs two, and the two are the
ones worth money. But it has a consequence that is not commercial.

> **SUPERSEDED IN PART, the same night — read this before §0 and §3.** The go-live state argued for
> below is not being built. "Live" is a fiction no real event has, it is a one-way door dressed as a
> state, and it puts the ask at the worst possible moment ("pay, or nobody comes"). The replacement:
> the event carries a `paidAt` **fact**, not a lifecycle. the plan is free, complete, editable and
> printable for ever; what the fee buys is **reaching other people** — a traveller's link, a
> collaborator, a guest list — and it can be paid at any time, so nobody is ambushed at the first
> invitation. That deletes the live state, the un-publish edge cases and both questions in §5, and it
> leaves one open: the free tier's ceiling. **Answered the same day: the FIRST event on an account is
> free, and every event after it is paid up front** — per event, one fee, no subscription, no per-seat.
> See `src/lib/fee.ts` for the rule, and for what is deliberately not built yet: the payment needs a place
> to record it and a provider, and until both exist a second event is created unbilled and the page says
> so. §3's Phase A table is otherwise still the shape.
> Since this was written, the plan and Days became one page — §3's first item in Phase B is done, and
> the Days form it complains of no longer exists as a separate surface.

**A per-event fee needs a MOMENT to charge at, and there is none.** Verified today, not assumed:

- `grep live|publish|go-live` across `src/` finds only prose about "the live set of everyone" (how a
  participant set resolves). No event has a published state.
- `is_live`, `fee_tier`, `trial_state`, `comped` exist as columns and are read by nothing
  (`store/types.ts:31`, "belongs to the deleted product").
- `publicToken` is written on every event and read by nothing: the ghost of the old product's public page.

So "charged at go-live" has nothing to hook onto. And the natural go-live is not a button that says
"publish" — it is **sending the plan to the people it is for.** Which is exactly the hole the security
fix opened on the 15th: there is no way to deliver an invitation today.

**The fee and the invitation are the same feature.** That is the spine of the build below. Everything
else follows from it, including why Stripe comes last in its own phase rather than first.

One line to keep, because it is a doctrine line and not a detail:

> **The fee gates DISTRIBUTION, not the engine.** Joe's plan is free, complete, private and editable for
> as long as he likes. What the fee buys is that it reaches other people. PRODUCT.md forbids ceremony that
> gates the engine's output (the removed agreement gate) — a payment that gated the plan itself would be
> the same bug wearing a hat.

---

## 1. The audit — Joe's seven steps, against what exists

Joe is not a persona sketch: he is somebody with a real event, on a phone, who has never done this
before and does not want a tool. Each row is measured against the code as it stands today.

### 1. Arrives

| | |
|---|---|
| **Today** | Any page he can reach signed-out is `/login` (an email box) and `/sample` (a real plan, rendered by the real components, linked from the login page as "look at a real plan first"). The front door `/` requires a session. |
| **Gap** | His first screen is a sign-in form. The pitch is one tap behind it. For a stranger, "sign in to something you have not seen" is a decision, not a step. |
| **Needs** | `/sample` to be the landing for a cold visitor, with one line of what this is and "start an event" beside it. Small. |

### 2. Starts

| | |
|---|---|
| **Today** | `/start` asks five things — who it is for, name, date, how many people, which type — and the module **builds a plan from them**: six budget categories, days fitted to the length, a packing list, a first running order (travel); one day, three money categories, a seed of the actual day (party/BBQ). |
| **Gap** | None that stops him. This is the strongest part of the product and it is the thing the whole engine was built for. |
| **Needs** | Nothing. Protect it: any change here is measured against "five questions, one seeded plan". |

### 3. Shapes the plan — **this is the wall**

| | |
|---|---|
| **Today** | Two surfaces: **the plan** (blocks on days, drag or form) and **Days** (the editor). Measured in the code today: **seven visible fields per block** (time, slot, label, detail, cost, kind, basis) plus a remove button, and **six per day** (title, city, note, lodging place/cost/basis). The phone walk measured **13,270px of scrolling for one weekend**. |
| **Gap** | Joe does not scroll 13,000 pixels. This is the difference between "a tool I built for myself" and "a tool a stranger can use", and it is the single largest one. REVIEW #3 has said so since 11 October and nothing has changed it. |
| **Needs** | The day written, not configured: one line per block, a "+ add" that asks for a name and nothing else, and the seven fields behind a disclosure for the person who wants them. Everything the engine computes stays; what changes is how much of it a person must see at once. |

### 4. Costs it

| | |
|---|---|
| **Today** | The money page sets its own target, flight estimate and daily buffer (deliberately — see PRODUCT.md), and prints a headline: **the group total divided by the roster**, per person. Costs can be per-person or once; a named set can have its own budget; the even-split comparison is off unless asked for. |
| **Gap** | Two. **The headline is an average** and on an uneven trip belongs to nobody (REVIEW #2) — the first number anybody reads. And **the unit is the roster**: a caterer quotes per **guest**, a family pays per **household**, and "settled up" is not in the engine (REVIEW #5). |
| **Needs** | The headline to say what the ledger knows: *"between ¥1,600 and ¥3,900 each"*. Then, for the party and the BBQ Joe is most likely to run, a way to hold a per-guest figure without it becoming a second money model. |

### 5. Invites — **this is the shippability wall**

| | |
|---|---|
| **Today** | Two lists, correctly separated: the **roster** (who the money divides between) and **guests** (who is invited, party and BBQ only). Each participant has a personal link `/you/<token>` that needs no account and answers for them. Collaborators are added by email. **Nothing can be sent by the app**: no mail library, no SMTP, and as of 15 October no credential either. |
| **Gap** | An event tool that cannot invite anybody. This is not a feature gap; it is the product's purpose. |
| **Needs** | Delivery — one provider, one template, three letters (you are invited; here is the plan; here is your link) — plus a decision about what an invitation *is* now that it is no longer a credential. See §2. |

### 6. Runs it — the day of

| | |
|---|---|
| **Today** | the plan as a running order with times, an owner on every block, a print stylesheet, the itinerary as a read-only artifact, a person's own page for answering. |
| **Gap** | Nothing works offline; the day-of is the one time a phone has no signal and the plan matters most (REVIEW #9). No address or pin on anything (REVIEW #8), so "where" lives inside sentences. |
| **Needs** | Print is honest and already there ("offline is print it" is the review's own verdict). Geography is the real gap and it is the most expensive item on this list — see Phase C. |

### 7. Pays — **does not exist**

| | |
|---|---|
| **Today** | Nothing. No Stripe, no fee line, no live state, no receipts. |
| **Gap** | The whole commercial surface, and — more usefully — the *moment* it needs. |
| **Needs** | A live state on the event, one charge per event at the moment it goes out, comps by code (the name `JOLLIMO_COMP_CODES` is still in `.env.local`, read by nothing), and a receipt. The receipt needs mail. |

### 8. Afterwards

Nothing, and that is fine for now: no settle-up, no "again next year", no dashboard. Worth naming so it
does not get built by accident.

### What stops a stranger, ranked

1. **Cannot be invited** (§5) — the product cannot do its job.
2. **The Days form** (§3) — he will not get through it on a phone.
3. **The headline number is wrong for an uneven trip** (§4) — the first number he reads.
4. **Nothing has a place** (§6) — every real event has an address.
5. **The fee has no moment** (§7) — no way to charge for what he is buying.

---

## 2. What an invitation is now

This needs deciding before Phase A is built, because the answer decides the shape of both the invite flow
and the fee.

The old design minted a Supabase sign-in link and printed it. That was a credential (fixed). The
alternatives, in order of what they cost:

- **A. Mail the credential.** Correct use of a credential, and it needs a provider — which Phase A needs
  anyway for the fee's receipt. The invitee signs in as themselves; the membership row already waits for
  their address. **This is the default.**
- **B. An event-scoped editor link.** A signed token (the `/you/<token>` pattern) that lets somebody work
  on **this one event** with no account. No credential, no mail needed, handed over however Joe likes.
  Bigger: every page and action that gates on a session would need to accept it, and the app has no
  notion of an unauthenticated editor today. Worth doing later, for the collaborator who will not sign up.
- **C. A public read-only link.** `publicToken` is already on every row and read by nothing. The cheapest
  possible "send it to people" is a link that shows the plan read-only — no account, no answer, no edit.
  Not an invitation, but it may be the first thing Joe wants to send.

**Recommendation:** A for the invitation, C alongside it because the token already exists and it is a
day's work, B only if a real collaborator refuses to sign in.

---

## 3. The build

### Phase A — chargeable (the minimum that can be sold)

*Exit test: a stranger signs up, plans an event, pays one fee, and their people receive it — without me
in the room.*

| Work | Why it is in this phase | Rough |
|---|---|---|
| Mail provider + three letters (invite, sign-in arrived, receipt) | the invitation, the receipt, and every "did it send?" question | 2 d |
| `events.live` + the go-live flow (choose who receives it → send) | the moment the fee attaches to; also the first time the app reaches anybody | 2 d |
| Invitation flow on the new state (A above) | §2 | 1 d |
| Read-only public link (C above, `publicToken`) | the thing Joe sends before anybody commits | 0.5 d |
| Stripe: one price, one charge per event, comp code, receipt | the fee itself | 2 d |
| The comp path (`JOLLIMO_COMP_CODES` is a dead name; make it real) | his own events, and every friend he onboards | 0.5 d |

**Order matters inside A:** mail → live state → invitation → public link → Stripe → comps. Checkout is
last on purpose: the first four are the product, and if it ships before Stripe lands, the fee can be
invoiced by hand for the first ten events without blocking anybody.

### Phase B — Joe-shaped

*Exit test: Joe plans a fifty-person BBQ on his phone in fifteen minutes and never opens a spreadsheet.*

| Work | Why | Rough |
|---|---|---|
| The day, written rather than configured (one line per block; seven fields behind a disclosure) | §3, the wall | 3–4 d |
| The headline says "between X and Y each" | §4, the first number he reads | 0.5 d |
| The money's unit: a per-guest figure for guests, alongside the roster | §4, and the party/BBQ Joe actually runs | 2–3 d |
| Empty parts of a day on a phone | REVIEW #4; a five-day trip is twenty mostly-empty sections | 1 d |

### Phase C — obvious

Geography (addresses and pins: the biggest content gap and the most expensive, REVIEW #8) · a sign-in
channel that is not email (REVIEW #7) · offline as a cached page rather than "print it" (REVIEW #9) ·
the theme switch off the content (REVIEW #10) · the create form asking for a place (REVIEW #11).

### Not in this build, and worth saying out loud

Subscriptions or per-seat pricing · a dashboard about the planning rather than the plan · notifications ·
integrations · a template gallery · chat · suppliers and deposits (that is the wedding, and PRODUCT.md's
own queue puts it after "the engine's surface").

---

## 4. Risks

- **Charging before value is seen.** Mitigated by the free tier being the *whole plan*: everything except
  distribution. If the paywall ever moves earlier, conversion and trust both go.
- **Delivery is a dependency of the receipt**, so a broken mail provider breaks billing. One provider, one
  health check, and a `send` that reports what it did.
- **The fee is per event but the money page is per person.** They are different questions and must not be
  confused in the copy: the fee is one line on the budget that says whose money it is.
- **Joe's event may be free** (a birthday he is not charging for). That is the comp case, not a second
  model.

---

## 5. The one thing I need decided

**Who receives the money, and where does the fee sit in the budget?** Per event, one charge, paid by the
account that owns the event. The two open details:

1. Does the fee appear as a **line in the event's budget** (it used to: "Jollimo's fee — S$50, paid by
   us"), or as a separate transaction Joe never sees inside the plan?
2. Is it charged **once, at go-live, for good** — even if he edits for a month afterwards — or does a
   second go-live (after un-publishing) charge again?

I would answer (1) as a budget line and (2) once per event, ever. Both are cheap to build either way;
both are expensive to change after the first invoice.

---

## 6. What I would start now

**Delivery.** It unblocks the invitation, the receipt and the fee in that order, it is the only item on
the list that is a dependency of everything else, and it is two days. The live state is one column and a
flow; Stripe is the easy part and the last part.
