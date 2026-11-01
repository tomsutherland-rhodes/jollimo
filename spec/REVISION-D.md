# Revision D — the day surface

**Status:** proposed, 2 November 2026. **Not built.** Amends `spec/index.html` (Product Specification v1.0); does not replace it.

---

## 1. Why

v1.0 plans *events*: a date, a shape of days, the people, and the work owed. It answers **what are we doing, and who is carrying it**.

It does not answer **how are we spending this day** — and that question is what a plan is actually made of. A plan that cannot hold "09:00–11:00, the market" is a plan that gets replaced by a group chat the week it happens.

So: time enters the product. Not as an optional field on an event, but as the surface you look at when the day arrives.

## 2. The surface

**One surface, four zoom stops: Month → Week → Three days → Day.**

The same data at every stop, and the anchor date holds as you zoom — the day you are looking at stays under you.

| Stop | What you see |
|---|---|
| **Month** | The calendar as it is now, plus per-day **weight**: how many things, and how many hours |
| **Week** | Seven columns, tasks as compact blocks, hours as a light grid |
| **Three days** | Blocks carry names and durations; the shape of a long weekend |
| **Day** | The full timeline: hours at real duration, a now line, the current task marked |

Zoom is a gesture (wheel or pinch), a shortcut (`Z` / `⇧Z`), or two visible buttons. The stop is remembered per person, because the person who lives in the week should not be dropped into a day view every morning.

**Below 900px the list is still the truth.** The zoomable surface is a desktop instrument; a phone gets the reading view. That is not a compromise, it is the correct default for a small screen.

## 3. Two objects, connected

**A responsibility is work owed.** No time. A status, an owner, a due date. *"Book the room."*

**A task is time spent.** A start, an end, an owner. *"09:00–11:00, room viewing."*

They are separate objects — a responsibility that takes ten minutes and a responsibility that eats a Saturday are the same shape, and tasks need times. But they are connected, and the connection goes one way that matters:

> **A responsibility must be able to flow into a task.**

From a responsibility: *put it in a day* → a task carrying its title and its owner, placed on the grid. The task shows the link back; the responsibility shows that it has time set aside. Finishing the task **offers** to close the responsibility — asked, never assumed, because doing the thing and being done with it are not always the same moment.

## 4. Today mode

The day with the chrome gone: big type, the now line centred, auto-scroll as the day passes, the screen kept awake, navigation out of the way.

Left open on a laptop in a kitchen, it is the answer to *"what are we doing today"* for everybody who walks past. This is a real mode, not a presentation trick: it survives midnight, it reconnects after sleep, and it never needs a refresh.

## 5. Live

| What should feel alive | How it is built |
|---|---|
| The now line moves | One local ticker, every 30 seconds, no network |
| Other people's changes appear | Supabase Realtime on `tasks`, target under two seconds |
| Your own edits land instantly | Optimistic write, reconciled on the response |
| Two people move the same task | Last write wins, and the other sees it move rather than finding out later |
| Two things at once | Visible as an overlap, with a plain sentence — a fact about the day, not an error to hide |

## 6. Requirements

New group in the build list. Same fields as v1.0: ID, requirement, priority, acceptance path.

| ID | P | Requirement | Acceptance |
|---|---|---|---|
| **G1** | P0 | One surface zooms Month → Week → Three days → Day, same data at every stop, anchor date preserved. | Anchor holds across all four stops; stop remembered per user; `Z`/`⇧Z` and buttons both work; no layout jump on zoom (CLS < 0.1). |
| **G2** | P0 | Day timeline: hours at real duration, a now line, the current task marked, today one click away. | A 15-minute task is a quarter of an hour's height within 2px; the now line updates with no reload; from any stop, today is one click. |
| **G3** | P0 | Tasks: create, edit, move, resize; 15-minute snapping; a form and a keyboard path for every gesture. | Typing `9–11 breakfast` creates 09:00–11:00; drag and resize snap to 15 minutes; every control is keyboard reachable; create and edit work with scripts off via the form. |
| **G4** | P0 | Overlaps are shown and named, never hidden. | Two tasks at the same time are both visible, none suppressed; the note reads as a sentence; saving neither loses data nor merges the two. |
| **G5** | P0 | A responsibility flows into a task: title and owner carried, the link visible both ways, closing offered. | Task created from a responsibility keeps title and owner; both records show the link; completing offers to close, and declining changes nothing; a responsibility with no task still works exactly as now. |
| **G6** | P1 | Live: realtime edits, optimistic local writes, a moving now line. | A change made in another session appears within 2s; a local edit is instant; a conflicting move is visible as movement, not silence. |
| **G7** | P1 | Today mode: chrome-free, auto-scrolled to now, screen kept awake, midnight rollover. | No navigation; opens scrolled to the current hour; requests a wake lock while open and releases it on exit; at midnight the day advances without a reload. |
| **G8** | P1 | Width: multi-day scrolls sideways under 900px; the list stays the default there. | No horizontal page scroll; blocks keep their time position across columns; the list renders below 900px. |
| **G9** | P2 | Month density: a day at month zoom shows weight, not individual tasks. | Each day shows count and hours; nothing overflows the cell; tapping a day zooms to that day. |

## 7. Amendments to v1.0

| Requirement | Change |
|---|---|
| **V1** month calendar | Becomes the *month stop* of G1 rather than a separate view. Same behaviour, one surface. |
| **V2** vertical list | Stays: the fallback below 900px, and the printable reading view. |
| **T2** "Mine" filter | Stays as the in-context filter inside a plan. The cross-plan queue is **T6**, proposed separately — not part of this revision. |
| **T1** responsibilities | Unchanged. A responsibility gains an optional task; it does not become one. |

Nothing is removed. Nothing is downgraded. 47 requirements become **56**.

## 8. Data

One new table. Times are `timestamptz`, so cross-midnight and daylight saving are the database's problem rather than a string's.

```sql
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  responsibility_id uuid references public.responsibilities(id) on delete set null,
  owner_member_id uuid references public.event_members(id) on delete set null,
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

**Privileges:** the same explicit grants as the baseline. **RLS:** enabled; read for members, write for `manage_responsibilities`, and a member may change their own task with `update_own`. A task may have **no owner** — "we haven't decided who" is a real state and must not be a validation error.

**Realtime:** `tasks` joins the publication.

**One rule the database cannot hold by itself:** a task and its responsibility must belong to the same event. A trigger enforces it, the same way `transfer_event_ownership` enforces its invariants.

## 9. Build order

| Slice | Contents | Estimate |
|---|---|---|
| **1** | `tasks` table, RLS, day stop, create/edit by form and quick-add (`9–11 breakfast`) | 1 week |
| **2** | The zoom surface (G1, G8), drag and resize, overlaps (G4) | 1 week |
| **3** | Responsibility → task (G5), realtime (G6) | 3–4 days |
| **4** | Today mode (G7), month density (G9) | 2–3 days |

**About three and a half focused weeks**, against the five to six v1.0 estimated. Slice 1 alone is useful: a day you can plan is worth more than a month you can only look at.

## 10. Open questions — for consensus, not for me to decide

1. **Month zoom:** does a day show a count (three things), a weight bar, or nothing at all?
2. **Ownerless tasks:** allowed, or must every task have a hand? I argue allowed — the plan is often ahead of the decision.
3. **Closing on completion:** offer to close the responsibility, or close it silently and let undo speak?
4. **Mobile default:** list, or a single-day timeline? The latter is what people actually want on a phone on the day.
5. **Does a task belong to the plan or to a person?** A task appears in its event's day; should it also appear in your own queue (T6) even before T6 exists?

---

*Once this is agreed, it goes into `spec/index.html` as a new section and a new group in the build list — the document is the reference, this is the proposal. Nothing is built until then.*
