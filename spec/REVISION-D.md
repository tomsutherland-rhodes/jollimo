# Revision D — the day surface

**Status:** direction agreed 3 November 2026; four questions still open. **Not built.** Amends `spec/index.html` (Product Specification v1.0); does not replace it.

---

## 1. Why

v1.0 plans *events*: a date, a shape of days, the people, and the work owed. It answers **what are we doing, and who is carrying it**.

It does not answer **how are we spending this day** — and that question is what a plan is actually made of. A plan that cannot hold "09:00–11:00, the market" is a plan that gets replaced by a group chat the week it happens.

So time enters the product. Not as an optional field on an event, but as the surface you look at when the day arrives.

## 2. The surface

**One surface, four zoom stops: Month → Week → Three days → Day.**

The same data at every stop, and the anchor date holds as you zoom — the day you are looking at stays under you.

| Stop | What you see |
|---|---|
| **Month** | The calendar as it is now, plus a **weight bar** per day: how much of the day is filled |
| **Week** | Seven columns, tasks as compact blocks, hours as a light grid |
| **Three days** | Blocks carry names and durations; the shape of a long weekend |
| **Day** | The full timeline: hours at real duration, a now line, the current task marked |

The weight bar is the month's contribution to the same question — not *what* is happening, but *how full* the day is. A day holding one long task and a day holding five short ones should not look the same.

Zoom is a gesture (wheel or pinch), a shortcut (`Z` / `⇧Z`), or two visible buttons. The stop is remembered per person, because the person who lives in the week should not be dropped into a day view every morning.

**Small screens get both.** The list stays the truth for reading and printing; the day timeline is one tap away, because on the day itself that is what people want. The person chooses, and the choice is remembered.

## 3. Two objects, connected

**A responsibility is work owed.** No time. A status, an owner, a due date. *"Book the room."*

**A task is time spent.** A start, an end, an owner. *"09:00–11:00, room viewing."*

They are separate objects, and connected in the one direction that matters:

> **A responsibility must be able to flow into a task.**

From a responsibility: *put it in a day* → a task carrying its title and its owner, placed on the grid. The task shows the link back; the responsibility shows that it has time set aside.

### Every task has a hand

There are no unowned tasks. A task with nobody on it is a task nobody does, and this product is about who is carrying what.

- The **default owner is the plan's owner** — the person accountable for the plan.
- Whoever creates a task can pick someone else in the same form, before saving.
- Any task's owner can be **reassigned** at any time.
- The plan owner has a **distribute** action: move a day's tasks between people in one pass, rather than a modal per task.

### Closing

Finishing a task that came from a responsibility **offers** to close the responsibility — asked, never assumed, because doing the thing and being done with it are not always the same moment.

When it closes, everybody on the plan is told: an entry in the activity feed, an in-app notification, and email when mail is configured. The same event through another channel, not different behaviour.

## 4. Today mode

The day with the chrome gone: big type, the now line centred, auto-scroll as the day passes, the screen kept awake, navigation out of the way.

Left open on a laptop in a kitchen, it is the answer to *"what are we doing today"* for everybody who walks past. A real mode, not a presentation trick: it survives midnight, it reconnects after sleep, and it never needs a refresh.

## 5. Live

| What should feel alive | How it is built |
|---|---|
| The now line moves | One local ticker, every 30 seconds, no network |
| Other people's changes appear | Supabase Realtime on `tasks`, target under two seconds |
| Your own edits land instantly | Optimistic write, reconciled on the response |
| Two people move the same task | Last write wins, and the other sees it move rather than finding out later |
| Two things at once | Visible as an overlap, with a plain sentence — a fact about the day, not an error to hide |

## 6. Requirements

New group in the build list, same fields as v1.0: ID, requirement, priority, acceptance path.

| ID | P | Requirement | Acceptance |
|---|---|---|---|
| **G1** | P0 | One surface zooms Month → Week → Three days → Day, same data at every stop, anchor date preserved. | Anchor holds across all four stops; stop remembered per user; `Z`/`⇧Z` and buttons both work; no layout jump on zoom (CLS < 0.1). |
| **G2** | P0 | Day timeline: hours at real duration, a now line, the current task marked, today one click away. | A 15-minute task is a quarter of an hour's height within 2px; the now line updates with no reload; from any stop, today is one click. |
| **G3** | P0 | Tasks: create, edit, move, resize; every task has an owner; 15-minute snapping; a form and a keyboard path for every gesture. | Typing `9–11 breakfast` creates 09:00–11:00 with an owner; saving without an owner is impossible; drag and resize snap to 15 minutes; every control is keyboard reachable; create and edit work with scripts off via the form. |
| **G4** | P0 | Overlaps are shown and named, never hidden. | Two tasks at the same time are both visible, none suppressed; the note reads as a sentence; saving neither loses data nor merges the two. |
| **G5** | P0 | A responsibility flows into a task: title and owner carried, the link visible both ways, closing offered. | Task created from a responsibility keeps title and owner; both records show the link; completing offers to close, and declining changes nothing; a responsibility with no task still works exactly as now. |
| **G6** | P1 | Live: realtime edits, optimistic local writes, a moving now line. | A change made in another session appears within 2s; a local edit is instant; a conflicting move is visible as movement, not silence. |
| **G7** | P1 | Today mode: chrome-free, auto-scrolled to now, screen kept awake, midnight rollover. | No navigation; opens scrolled to the current hour; requests a wake lock while open and releases it on exit; at midnight the day advances without a reload. |
| **G8** | P1 | Width: multi-day scrolls sideways under 900px; list and day are both available and the choice is remembered. | No horizontal page scroll; blocks keep their time position across columns; the list renders below 900px; switching between list and day persists. |
| **G9** | P1 | Month density: a day at month zoom shows a weight bar, not individual tasks. | The bar's fill is honest about hours filled; the count is available on hover and to a screen reader; nothing overflows the cell; selecting a day zooms to it. |
| **G10** | P1 | Reassign and distribute: any task's owner can change, and the plan owner can move a day's tasks between people in one pass. | Owner change is one action and is logged; distribute reassigns several tasks without a modal per task; no task is ever left without an owner. |
| **G11** | P1 | Closing a responsibility tells everybody: activity entry and in-app notification now, email when configured. | Closing writes one activity row; every member's notification state changes; email is sent on the same event when mail is configured, and its absence never blocks the close. |

## 7. Amendments to v1.0

| Requirement | Change |
|---|---|
| **V1** month calendar | Becomes the *month stop* of G1 rather than a separate view. Same behaviour, one surface. |
| **V2** vertical list | Stays: the reading view, the print view, and one of the two small-screen modes. |
| **T2** "Mine" filter | Stays as the in-context filter inside a plan. |
| **T1** responsibilities | Unchanged. A responsibility gains an optional task; it does not become one. |

Nothing is removed. Nothing is downgraded. 47 requirements become **58**.

## 8. Data

One new table. Times are `timestamptz`, so cross-midnight and daylight saving are the database's problem rather than a string's.

```sql
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  responsibility_id uuid references public.responsibilities(id) on delete set null,
  -- No ownerless tasks: not null, and the composer defaults it to the plan owner.
  owner_member_id uuid not null references public.event_members(id) on delete restrict,
  title text not null check (char_length(title) between 1 and 120),
  notes text not null default '' check (char_length(notes) <= 2000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  kind text not null default 'plan',
  status text not null default 'planned' check (status in ('planned', 'doing', 'done', 'skipped')),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_time_order check (ends_at > starts_at)
);
create index tasks_event_time_idx on public.tasks (event_id, starts_at);
create index tasks_owner_idx on public.tasks (owner_member_id);
```

**Privileges:** the same explicit grants as the baseline. **RLS:** read for members; write for `manage_responsibilities`; a member may change a task they own with `update_own`.

**Two rules the columns cannot hold alone,** both enforced by trigger: a task and its responsibility must belong to the same event, and a task's owner must be an **active** member of that event — so reassigning to somebody who has left fails loudly instead of silently orphaning the work.

**Realtime:** `tasks` joins the publication.

## 9. Build order

| Slice | Contents | Estimate |
|---|---|---|
| **1** | `tasks` table, RLS, day stop, create/edit by form and quick-add (`9–11 breakfast`), owner default | 1 week |
| **2** | The zoom surface (G1, G8), drag and resize, overlaps (G4) | 1 week |
| **3** | Responsibility → task (G5), closing and notifications (G11), reassign and distribute (G10) | 4–5 days |
| **4** | Today mode (G7), month weight bar (G9), realtime (G6) | 3–4 days |

**About three and a half focused weeks**, against the five to six v1.0 estimated. Slice 1 alone is useful: a day you can plan is worth more than a month you can only look at.

## 10. Decisions taken (3 November 2026)

| Question | Decision |
|---|---|
| Month zoom | **Weight bar** — how full the day is; count on hover and for assistive tech |
| Ownerless tasks | **Not allowed.** Default is the plan owner, changeable by whoever creates it; the owner can distribute |
| Closing | **Offer**, then tell everybody — activity and in-app now, email when configured |
| Small screens | **Both** — list and day timeline, the choice remembered |
| Cross-plan queue | **Deferred** to its own revision; not part of this one |

## 11. Still open

1. **Distribute** — per day (move today's tasks around), per person (take everything off one person), or both?
2. When a task is reassigned, does it leave the **previous** owner's day entirely, or stay visible as history?
3. The weight bar needs a scale: a full day is 24 hours, or the waking hours of that plan?
4. Does **Today mode** show one plan, or everything happening today across all plans?

---

*Answer these four and this becomes a new section and a new `G` group inside `spec/index.html`. Nothing is built until then.*
