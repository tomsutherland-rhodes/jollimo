# Jollimo — specification

**Version** 1.0 · 30 October 2026 · describes `main` at the time of writing

The single source of truth for what Jollimo is, what it does, and the rules it will not break. Where this
document and the code disagree, the code is wrong or this is — one of them gets fixed the same day.

**Related:** `PRODUCT.md` is the argument for the product (its three rules, who it is for, the order work is
done in). This document is the specification that follows from it. The `HANDOVER*.txt` files are history, not
instructions — read the newest one for context and this one for the truth.

---

## 1. What it is

Jollimo plans events for a small group of people who already know each other: a weekend away, a party, a
braai, a visit from somebody. One event is one **plan** — days across, parts of a day down, and blocks on
them that carry a time, a cost, the people they are for, and someone looking after them.

Three things make it different from a shared spreadsheet:

1. **The money follows who a thing is for.** A boat for four of five people is divided four ways, not five.
   There is no group account and no kitty; a plan is a set of approximations that meet the date.
2. **Everyone answers for themselves, without an account.** Each person gets one signed link that opens one
   page: what they are down for, their own figure, and yes/no per thing. Somebody can hand that link to
   another person as a **proxy**, and the plan records that it was not their own press.
3. **It works with the scripts off.** Every action is a form or a link. No modal needs JavaScript, no drag is
   the only way to move something, and printing the page produces the plan.

## 2. Who it is for

| Role | What they can do | How they get in |
|---|---|---|
| **Owner** | Everything: write the plan, invite planners, delete the event, see every figure | Account (magic link) |
| **Planner** (co-organiser) | The whole plan and budget: add, move, price, invite guests, **not** delete the event | Account (magic link) |
| **Guest / coming along** | One page: their own answers and their own figure. No plan, no other people's money | `/you/<token>`, no account |
| **Invitee (RSVP)** | One page per guest: are you coming, plus the kitchen question | `/rsvp/<token>`, no account |

Real usage as of this version: 4 accounts, 4 events (travel, party, hosting ×2), 8 planner invitations of
which 2 have signed in.

## 3. Principles (the ones that decide arguments)

1. **A block is a thing in its own right** — it has an id, keeps its cost and its people wherever it goes, and
   moving it is one operation with one implementation.
2. **The plan is one model, and a module is a lens, never a second model.** A "party" and a "trip" are the
   same `TripPack` read through different words, pages and defaults.
3. **One door per write.** Every change goes through `savePlan()`, which validates on the way in: errors
   refuse the write, warnings do not.
4. **Money is a set of approximations**, and the app says so. Day totals are upper bounds, per-person
   shares are never averaged into a single number, and a group total is never `perPerson × people`.
5. **Nothing important requires JavaScript.** Forms post and redirect; disclosures are `<details>`; the tile
   panel is `:target`; the time is a native select.
6. **Say the honest thing.** No "sent" when mail is not configured, no "settled" when a question is open, no
   silent existence check that pretends a plan is not yours.
7. **Never rewrite somebody's words.** A time may be prose ("after lunch"); opening a picker must not turn it
   into a clock time. Validation warns; it does not correct.

## 4. Domain model

```
Event  ── data: TripPack ──────────────────────────────────────────────┐
  id, accountId, name, type, date, endDate, place, headcount,          │
  currency, audience, undoPoint, publicToken, createdAt                │
                                                                       │
TripPack                                                               │
  name, days[], participants[], party, budget{}, currency,             │
  copy{}, roles, committee, pool[]  (the tray's leftovers)             │
      │                                                                │
      ├─ TripDay      city, title, note, lodging?, items[]              │
      │     └─ TripItem (a "block")                                    │
      │          id, time?, label, detail?, cost?, basis, kind?,       │
      │          cat?, participants?{participantIds, answers{}},       │
      │          owner?, slot?, lodging?                               │
      │                                                                │
      ├─ TripParticipant  id, name, email?                              │
      └─ TripLodging      place, cost?, lodgingBasis, answers{}         │
                                                                       │
people (table)  — the access list                                   ──┘
  id, eventId, name, email, role ("member" | "guest"), userId?, token,
  isAdmin, createdAt
```

* **`slot`** is the row a block sits in: `null` (Anytime), `morning`, `afternoon`, `evening`.
* **`time`** is free text. `HH:MM` moves the block to the row that hour belongs to; words are kept and the
  row stays where it is. A block whose time disagrees with its row gets a badge, never a correction.
* **`answers`** is per participant id: `{ in: boolean, by: "self" | "proxy", at?: ISO }`. `at` is absent on
  answers given before it existed; anything that displays answers copes with that.
* **`owner`** is a pair of hands, not a payer: assigning one moves no money.
* **`pool`** holds blocks on no day. Nothing writes to it any more (the tray was removed); the plan page
  lists leftovers under "Not on a day" until they are placed or forgotten.

## 5. Modules

The tab bar is the module's own pages **plus two that belong to every event whatever its type**
(`EVENT_TABS` in `src/lib/modules.ts`): **People** (rank 30) and **Share** (rank 70). Tabs are ordered by
declared rank, not by where they sit in an array.

| Key | Name | Its word for an event | Default days | Spans dates | Its own pages |
|---|---|---|---|---|---|
| `travel` | Travel | trip | 3 | yes | Overview, Plan, Budget, Packing |
| `party` | Party | party | 1 | no | Overview, Plan, Guests, Budget |
| `bbq` | BBQ | braai | 1 | no | Overview, Plan, Guests, Budget |
| `hosting` | Hosting | visit | 7 | yes | Overview, Plan, Budget, Packing |

Every event therefore shows: Overview, **Plan**, Guests (party/bbq), People, Budget, Packing (travel/hosting),
Share — in rank order.

A module declares its own `key`, `name`, `word`, `blurb`, `headcount`, `defaultDays`, `spans`, `tone`,
`pages[]` and which of `plan` / `budget` / `sellable` it has. The registry is `MODULES` in
`src/lib/modules.ts`.

**Deliberately undeclared:** the itinerary (`/e/[id]/itinerary`) and the calendar download
(`/e/[id]/calendar`) have no tab. The itinerary is the artifact, readable whenever, and it is reached from
the plan.

## 6. Money

* **`basis`** — `each` (this amount per person) or `once` (a total split between the people it is for).
* **`scope`** — a block's `participants.participantIds`. Only these people pay for it. A block naming nobody
  is for everybody.
* **A person's share of one block** = `scopedPerPersonAmount()`: the amount divided by the **scope**, never by
  the party. A boat for 4 of 5 costing 2,000 is 500 each to those four.
* **The group total** = the sum of raw costs (flights × flying + Σ day totals + buffer × days × people). It is
  never `perPerson × people`, because that is a different number and a wrong one.
* **The per-person figure** is a range (`perPersonSpread`), because people are on different things.
* **Break-even** exists only for `sellable` modules with `pack.budget.pricePerPlace`: nobody breaks even on a
  trip they are paying for themselves.
* **There is no group account.** There is no kitty, no float, no "the group owes"; the plan says what each
  person is in for, and people pay their own way.
* **Currency** is per event: 14 currencies, symbol + name + code, all money formatted through `trip.money()`.
* **Categories** are the event's own (`pack.budget.categories`); a block may override with `cat`.

## 7. Screens and routes

| Route | Who | What it is |
|---|---|---|
| `/` | signed in | The calendar: every event you own or help with, by month |
| `/events` | signed in | Your events, soonest first; `?notyours=<id>` explains a plan that is not on this account |
| `/start` | signed in | The one question that starts an event: what and when. Everything else under *More options* |
| `/welcome` | public | The front door for somebody who has never heard of it |
| `/sample` | public | Read a real plan before signing up |
| `/login` | public | Magic link. `?next=` where to land, `?for=` whose link this is, `?diag=1` delivery facts |
| `/e/[id]` | owner/planner | Overview: dates, money headline, the plan at a glance |
| `/e/[id]/board` | owner/planner | **The plan**: days across, periods down, the tally, the receipts |
| `/e/[id]/budget` | owner/planner | Where the money goes: donut, table, per-day, break-even for sellable types |
| `/e/[id]/budget/export` | owner/planner | The budget as CSV |
| `/e/[id]/people` | owner/planner | The roster, who is looking after what (13 areas), groups, committee, planners and their links |
| `/e/[id]/guests` | owner/planner | The guest list and RSVP invitations (party, bbq) |
| `/e/[id]/packing` | owner/planner | What to bring (travel, hosting) |
| `/e/[id]/share` | owner/planner | Add a planner; the join links; the itinerary address |
| `/e/[id]/itinerary` | owner/planner | **The artifact**: day by day for reading and printing, plus calendar export |
| `/e/[id]/calendar` | owner/planner | The `.ics` download (the event + every timed block) |
| `/you/[token]` | link holder | One person's own answers. `?as=proxy` answers on their behalf |
| `/rsvp/[token]` | link holder | One guest's RSVP and kitchen answer |
| `/join` | link holder | Verifies a Supabase token, claims invitations, lands on the event |
| `/auth/callback` | — | Exchanges a sign-in code, claims invitations, redirects to `next` |
| `/api/version` | public | Which commit and deployment is live |
| `/api/cron/digest` | `CRON_SECRET` | The once-a-day "n answers to go" letter |
| `/api/stripe/webhook` | Stripe signature | Payment events (scaffolding) |
| `/api/whereami` | public | Deployment facts for diagnostics |

## 8. The plan page, in detail

The page that matters most. Days across, four periods down (Anytime, Morning, Afternoon, Evening), one band
shared across all columns (CSS subgrid) so the morning in every day starts on the same line.

* **The tile face is a summary**: name, price, time, who is in, and the owner's name as a chip. Nothing else.
* **The title opens the panel** (`:target`, `position: fixed`): what it is, move it, who's in, who is looking
  after it. Every control inside is a form; it works with the scripts off.
* **The price and the time are still editable on the face** — those are the two facts people change while
  reading the week.
* **The time is one native `<select>`**, Anytime first, then every half hour from 06:00. The value in hand is
  always one of the options, so opening the list cannot rewrite a block.
* **The tally**: `n answers to go` counts (block, person) pairs, not blocks. Every press on a person's link
  takes one off. It is a fact, not a score.
* **The receipts**: each answer is a line — *"Sage is in · Wine tasting, day 2 · R150 each"* / *"R150 back
  each"* / *"answered for them"*.
* **The finish line**: with nothing outstanding the plan says so once — *"Everything is decided. 12 things,
  4 people, R415–R565 each."*
* **Undo** covers every change the page makes; `undoPoint` is written on the way in.
* **Drag** is a shortcut over the forms: a grip per block, a row per destination, and every move is the same
  operation whichever gesture asks for it.

## 9. Invitations and what each link grants

| Link | Shape | Grants | Revocable |
|---|---|---|---|
| **Join** (planner) | `/login?next=/e/<id>&for=<email>` | Access to the whole plan, as that address | Not individually; remove the planner |
| **Answer** (person) | `/you/<signed token>` | One page: their own answers and figure | By rotating `JOLLIMO_PRESS_SECRET` |
| **RSVP** (guest) | `/rsvp/<signed token>` | One page: attendance and kitchen answer | By rotating the signing secret |

* The **join link names the address**, prefills it, and — the case that used to fail — tells somebody already
  signed in as another account to switch, instead of bouncing them to an empty list.
* The answer link carries no account. A plan's answers are stamped `self` or `proxy`, and a proxy answer is a
  different fact, not a lesser one.
* Signing secrets: `JOLLIMO_PRESS_SECRET` if set, else the Supabase service-role key; in production, with
  neither, **no links are minted** rather than forgeable ones.

## 10. Persistence

* **One abstraction**: `src/lib/store/{types,supabase,memory,fixture,index}.ts`. `getStore()` returns the
  Supabase store in production and an in-memory or fixture store under `JOLLIMO_DEV_STORE`.
* **Three tables are live**: `accounts`, `events`, `people`. The other ~35 tables from the product this
  replaced exist in the database and are read by nothing.
* **Compare-and-set writes**: `compareAndUpdate()` refuses a write whose row no longer looks like the one
  read. Forty guests answering one invitation in an evening is the case it exists for.
* **`undoPoint`** holds the previous state of the plan and the facts that moved with it; **`rev`** makes a lost
  race an answer rather than a silent overwrite. Both are written only when the columns exist.
* **Migrations**: `supabase/migrations/0001…0037`. `npm run check:schema` reports which are unapplied.

## 11. Integrations

| Service | Used for | Fails how |
|---|---|---|
| **Supabase** | Postgres, magic-link auth | Sign-in link carries the reason to `/login?err=…` |
| **Resend** (or any provider posting its body) | Invitations, RSVP mail, the digest | `not-configured` / `refused` (with status) / `failed`, never a throw |
| **Vercel** | Hosting, cron, `/api/version` | — |
| **Stripe** | Payment scaffolding | Webhook is verified before anything is trusted |

Mail is configured by `MAIL_API_KEY` **or** `RESEND_API_KEY` plus `MAIL_FROM` and optional `MAIL_API_URL`. The
app reports which variable supplied the key (`keyFrom`) and never its value.

## 12. Configuration

| Variable | Needed for | Notes |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | Every link in an email | Must be the real domain in production |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser + auth | |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Server writes | Never reaches a browser |
| `MAIL_API_KEY` / `RESEND_API_KEY`, `MAIL_FROM`, `MAIL_API_URL` | Sending anything | Either key name works |
| `CRON_SECRET` | The digest | Unset = the cron does nothing and says so (200) |
| `JOLLIMO_PRESS_SECRET` | Answer/RSVP links | Rotating it revokes every link |
| `JOLLIMO_COMP_ACCOUNTS` | Accounts that never pay | Comma-separated |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Charging | Both required before a card form appears |
| `JOLLIMO_DEV_STORE`, `JOLLIMO_DEV_LOGIN` | Local work and the browser suite | Refused in a production build |

## 13. Non-functional requirements

* **Accessibility**: every control is reachable and operable by keyboard; `:focus-visible` outlines; labels
  are real `<label for>`; disclosures are `<details>`/`<summary>`; the sun/moon toggle is a button with a
  name; contrast comes from one palette (see `globals.css`).
* **No JavaScript required** for: signing in by form, adding/moving/deleting a block, pricing, timing, who's
  in, who's looking after it, inviting, answering, RSVPing, downloading the calendar.
* **Print**: the itinerary prints as the plan — no buttons, no nav, forced light colours.
* **Theme**: system preference by default, overridable to light/dark, remembered; `light-dark()` throughout,
  no duplicated palette.
* **Width**: one measure, `--page-max`, 1120 → 1280 → 1400 → 1600px as the window grows; prose keeps a 68ch
  cap inside it; a phone is a single column.
* **Vertical rhythm**: padding is deliberately tight (halved in v0.9); tiles are 3 lines maximum.

## 14. Quality gates

```
npm test              # 783 unit tests, 56 files
npx playwright test   # 158 browser tests, 32 specs, port 3210, in-memory store
npm run lint          # ESLint, zero warnings
npm run build         # next build
npm run check:schema  # which migrations the live database is missing
```

The browser suite runs against the fixture store with `JOLLIMO_DEV_LOGIN=board@jollimo.test` and
`JOLLIMO_DEV_MAIL=outbox`. It covers: the board (drag, touch, keyboard, scripts off), the tile panel, the
tally and receipts, time, money, roles, owners, who's in, join links, calendar export, delete, undo, the
landing page, theme, width, phone, and the version endpoint.

## 15. Known limits and deliberate omissions (as of this version)

1. **`supabase/migrations/0035`, `0036`, `0037` may be unapplied** on the live database (`rev`, `seated`,
   `ticketed`, `pass_fee_on`, `paid_at`, `fee_*`). The code writes those columns only when true, so ticketed
   events do not work until they are run.
2. **A new prose time cannot be typed on the board.** The picker is a list of times. Existing words ("after
   lunch") are preserved and shown; the model still supports them.
3. **No analytics.** Nothing counts page views. The database is the only usage signal.
4. **The digest needs `CRON_SECRET`.** Without it the cron answers `200 not-configured` and sends nothing.
5. **Sign-in email is Supabase's built-in SMTP** unless configured otherwise: a handful per hour for the
   whole project.
6. **No rate limiting** on the magic-link request.
7. **Deleting an event is one press** behind a typed confirmation, and there is no undo for a delete.
8. **One currency per event**, no cross-currency plans, no exchange rates.
9. **No offline mode, no native app, no notifications** beyond the digest.
10. **The answer link is revocable only by rotating the secret** for the whole deployment.

## 16. Glossary

| Word | Means |
|---|---|
| **Event** | The thing being planned. Belongs to one account; may have planners |
| **Plan** | The event's `TripPack`: its days, blocks, people and money |
| **Block / thing** | One entry on a day (or in the lodging slot) |
| **Slot / period** | Anytime, Morning, Afternoon, Evening — the row a block sits in |
| **Roster / party** | The people the plan is for (as opposed to the access list, which is `people`) |
| **Planner** | Somebody with an account who can change the whole plan |
| **Guest** | Somebody coming who answers by link, without an account |
| **Tally** | Answers to go: (block, person) pairs still outstanding |
| **Receipt** | One answer, as the plan shows it |
| **Settled** | No questions left — the plan can be printed |
| **Proxy** | A person answering through somebody else's link, recorded as such |
| **Lens / module** | Travel, Party, BBQ, Hosting: words, pages and defaults over one model |
