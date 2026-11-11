# Jollimo — state assessment, 11 November 2026

**Why this exists.** Tom: *"I am struggling with jollimo. It's not intuitive at all for a human."* That is the
right complaint to take seriously, and it is not a complaint about missing features — there are more features than
a person can hold. This document walks the live product as a stranger, records what is actually on each screen, and
names the causes. Evidence is screenshots and measurements from the deployed site (`29212fc`), not impressions.

---

## 1. Verdict

**The product is feature-complete and structurally confusing.** Everything a plan needs exists: plans, roles,
capabilities, responsibilities, tasks, a day timeline, a guest list, activity, sharing. What is missing is an
ordering of attention — a person arriving at a plan is shown seven equal doors and a summary of all of them at once,
in a vocabulary that changes from screen to screen.

The unintuitiveness is not in any single screen being bad. It is that **the screens do not tell you what to do
next**, and several of them actively lie (an empty state inviting an action the viewer is not allowed to take; a
number with no denominator; a tab that duplicates another).

The good news: this is the cheapest class of problem to fix. No new tables, no new concepts — subtraction,
plain words, and one primary action per screen.

---

## 2. What exists (the honest inventory)

Measured on the deployed site, walking the demo as a signed-out visitor.

| Screen | Controls on it | What it is |
|---|---|---|
| Landing | 12 | Hero, demo button, three claims, sign-in |
| Plans (calendar) | 26 | Month grid, peek panel, filters, search, view switch |
| Plans (list) | 18 | Flat table of every plan |
| Event — Overview | 18 | Hero, 7 tabs, "the shape", next-up work, organisers, recent activity |
| Event — The day | 21 | Day timeline, quick-add, "Add to the day", day navigation |
| Event — Guests | 14 | Guest list, tally, add form (if permitted) |
| Event — People & roles | 14 | Organisers, invitations, role library |
| Event — Responsibilities | 30 | Duty list, add, per-row actions |
| Event — Activity | 14 | Chronological log |
| Event — Settings | 23 | Address, sharing, details, billing, export, danger zone |

Codebase: 30 components, 3,768 lines of TSX, 759 lines of CSS. **34 controls sit behind a permission check.**

---

## 3. The ten causes, in order of damage

### 3.1 Seven tabs of equal weight

Overview · The day · Guests · People & roles · Responsibilities · Activity · Settings.

Seven is not a navigation; it is a filing cabinet. And the first tab, **Overview, summarises all the others** —
"next up" repeats Responsibilities, "organisers" repeats People & roles, "recent activity" repeats Activity. So a
newcomer reads the whole plan twice and still cannot tell where to *act*.

**Fix:** five tabs, and the Overview stops being a summary and becomes the plan's face — the one screen that answers
"where are we?" with three actionable things, not a digest of every tab.

### 3.2 Four words for one object

`event` appears 411 times in the code, `plan` 108, `workspace` 16. On screen: the nav says **Plans**, the button
says **New event**, the dialog it opens is titled **A new plan**, the demo banner mentions a **workspace**, and the
organiser count is called **"3 hands."** A person cannot build a mental model out of five names for one thing.

**Fix:** one word everywhere — **plan**. "Event" disappears from user-facing copy (it can stay in code). "Hands"
and "the shape" disappear entirely.

### 3.3 Poetic headings where functional ones belong

"THE SHAPE — A few days, held together." "ORGANISERS — 3 hands." "NEXT UP — What needs a hand." "RECENT ACTIVITY
— What changed."

Each card is legible once you already know what it does, and opaque if you don't. The heading is the only place
that can say what the card is *for*, and it says something atmospheric instead.

**Fix:** functional heading, poetic line as supporting text (or gone). "Dates and place" / "Organisers" / "Open
work" / "Recent changes".

### 3.4 Numbers without denominators

"3 of 10" in the hero. "3 hands." "1 of 4 responsibilities done" on the Overview while the Responsibilities tab
badge says **3** — two different numbers for the same list, one counting done work and one counting open work, with
nothing to explain either. The evaluation panel could not decode "5 of 10"; neither can the owner.

**Fix:** every number carries its unit and its denominator in words — "3 organisers (10 allowed)", "1 of 4 jobs
done", "3 jobs still open" — and the tab badge uses the same vocabulary as the card it points at.

### 3.5 Actions that vanish without explanation

**34 controls are permission-gated.** On the Lisbon plan the Guests tab renders *"Who is coming?"*, *"Nobody yet.
Add the first name"* — and **no add form**, because this viewer is a Co-planner without `manage_people`. The screen
promises an action it then withholds, and never says why. That is the single most confusing thing in the product:
it reads as broken rather than restricted.

**Fix:** an action you cannot take is *shown, disabled, with the reason and who can* — "Adding guests needs
`manage_people`; Elle Laurent owns this plan." Never hide a primary action; never invite an action you withhold.

### 3.6 The day opens where nothing is

The day view for 13 November says "1 THING · 19:30–21:30" and then opens at **06:00**, with that single thing
off-screen. The header and the viewport disagree.

**Fix:** scroll to now (or the first item), as every calendar does. Documented in
[`CALENDAR-CONVENTIONS.md`](CALENDAR-CONVENTIONS.md) §1; not yet built.

### 3.7 Three ways to add one thing

On The day: an inline field with a **Put it in** button, an **+ Add to the day** button beside it, and (when empty)
a **+ Put something in it** empty-state button. Three controls, no hierarchy, no statement of how they differ.

**Fix:** one primary action per screen — "+ Add to the day" — with quick-add as the field inside the dialog, not
beside it.

### 3.8 Roles before the job is understood

The product's actual differentiator is roles and capabilities — and it is presented as a *role library* with
"+6" hidden capability chips, before a person has understood what a plan even is. The advanced model arrives first;
the simple job (who is doing what) arrives second.

**Fix:** lead with people and what they own. Roles become "what they can do" behind a "More" on each person, and the
full capability list is always expandable (never "+6" with no way to open it).

### 3.9 The plan's own state is in a status bar, not in the plan

"CO-PLANNER · DATE RANGE" badges, a "DEMO" pill, "3 of 10 · Co-planner · Food map" — three different facts in three
different typographic systems in the hero alone. A stranger reads the top of the screen as decoration.

**Fix:** one line of identity ("Lisbon long weekend · 13–16 November · Alfama, Lisbon"), and your own standing
stated once, in words.

### 3.10 There is no second-minute onboarding

Nothing on a plan says "start here". Nothing explains that a responsibility has one owner and a due date, that
tasks are the day, that guests are not organisers. The demo is a strong asset and does not teach.

**Fix:** a first-run strip on a plan the viewer owns — three sentences and three links: add the work, add the
people, set the day. Dismissable, shown once.

---

## 4. What is *not* the problem

Worth separating, because fixing these will not make the product intuitive:

- **Mail and invitations.** Outbound mail fails because `send.jollimo.com` MX points at a non-Resend host, so the
  domain is not verified. A configuration fault, not a design one.
- **`www.jollimo.com`.** Certificate covers the apex only. One Vercel domain addition.
- **Sign-up confirmation.** Needs one dashboard toggle until SMTP works.
- **Speed, accessibility, visual craft.** Measured fine: axe found zero violations, FCP 416 ms, the type scale is
  now readable. The evaluation's remaining items here are polish, not comprehension.

---

## 5. The proposed shape

Replace seven tabs with five, and make each one answer a single question.

| Tab | Question it answers | Absorbs |
|---|---|---|
| **Plan** | Where are we? | Overview + Activity + the day's headline |
| **Work** | Who is doing what, by when? | Responsibilities + tasks |
| **Day** | What happens when? | The timeline |
| **People** | Who is involved? | Organisers + invitations + **guests** |
| **Settings** | How does this plan behave? | Address, sharing, billing, export, delete |

Guests stop being a tab of their own: a guest list and an organiser list are two sections of "who is involved", and
splitting them across the nav makes both harder to find.

Then five rules for every screen:

1. **Say what it is for, in words** — functional heading first.
2. **One primary action**, labelled with the verb.
3. **Never invite an action you cannot take** — show it disabled, say why, name who can.
4. **Every number carries its unit and its denominator.**
5. **Land on the content** — scroll to now, to the first item, to the thing you came for.

---

## 6. Order of work

| # | Change | Why it matters | Size |
|---|---|---|---|
| 1 | Five tabs; Activity folds into Plan; Guests folds into People | Removes the filing cabinet and the duplicate reading | M |
| 2 | Vocabulary sweep: one word for one object; kill "hands" and "the shape" | The mental model is made of words | S |
| 3 | Disabled-with-reason instead of hidden-with-silence (34 controls) | Removes the "it's broken" reading | M |
| 4 | Numbers get units and denominators | The most-cited comprehension failure in the evaluation | S |
| 5 | One add action per screen; quick-add inside the dialog | Removes the three-doors problem | S |
| 6 | The day scrolls to now / first item | The header and the viewport must agree | S |
| 7 | Functional card headings | Cheapest legibility win available | S |
| 8 | First-run strip on a plan you own | Teaches the model once, in three sentences | S |

Nothing here is a new feature. It is subtraction, naming, and honesty about permissions — which is exactly why it
should come before the planner's next slice (zoom/drag): building more surface on top of an unread one makes the
problem bigger.

---

## 7. What I would do first

Take **items 1, 2 and 7 together** — they are one change: fewer doors, one vocabulary, headings that mean
something. They touch the nav, the tab set, and the card headings, and they can be verified screen by screen with
screenshots.

Then **3**, because permission silence is the thing that most often reads as broken, and it is mechanical: 34 call
sites, one shared component that renders "disabled + reason".

Then **4, 5, 6** as one pass over the plan's face.

---

## Status: the fix list above is done

Implemented and deployed across `6ede73d` and `7ecc88f`, verified on the live site:

- five tabs — Plan, Work, Day, People, Settings — with Activity folded into Plan and Guests folded into People
- one word for one object; "hands", "the shape" and every user-facing "event" removed
- guarded actions: the control is shown disabled with a sentence naming who can, instead of vanishing
- every number carries its unit and denominator
- one add action per screen, with the quick-add as the primary and "With details" as the secondary
- the day opens on its own content (today at now, otherwise at the first item)
- functional card headings
- a first-run strip for the owner, explaining the three moving parts

Also closed in the same pass, from the evaluation rather than this document: a skip link, dialog semantics with focus
in the form, Open Graph/Twitter previews, a clickable "+N more", a price instead of Stripe engineering notes, and
export copy that names what it exports.

Still open, and deliberately not rushed: the calendar's seven-character chip truncation needs the spanning-bar
layout from the planner's slice 2, and drag/resize is slice 2 itself. The mail and certificate blockers are outside
the codebase.