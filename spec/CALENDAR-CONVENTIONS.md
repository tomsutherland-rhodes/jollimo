# Calendar conventions the field has settled on

**Why this file exists.** Jollimo's day surface is not an exotic object. Calendars have been built for forty years, and the good ones agree on a surprising amount: where the day opens, how a short event is drawn, what a click means, which keys move you, how overlapping things are laid out. This file records what the field does, cites it, and says where we match it and where we do not — so that our decisions are either the convention or a deliberate departure.

Sources:
- **Bryntum Calendar, `DayView`** — a mature commercial scheduler whose configuration IS a list of settled conventions: <https://bryntum.com/products/calendar/docs-llm/api/Calendar/widget/DayView.md>
- **WAI-ARIA date picker / calendar grid keyboard pattern** — as implemented and documented by Vega UI: <https://github.com/vega-ui/ui/blob/73e919ac4c85dac870422684479fe95d991a6be4/docs/components/calendar/accessibility.md>
- W3C WAI-ARIA Authoring Practices, Grid and Combobox patterns (the pattern both of the above follow): <https://www.w3.org/WAI/ARIA/apg/patterns/>

## 1. Where the day opens

**Convention:** a day view scrolls to a meaningful time on first render, not to midnight. Bryntum defaults to *7am*, configurable (`visibleStartTime`), and allows an edge offset and animation.

**Ours:** the grid runs 06:00–24:00 and always opens at the top.

**Change:** if the day being viewed is today, scroll so **now sits about a third of the way down**. Otherwise scroll to the **first task of the day**, or to the first task after 08:00 if there are none. Opening at 06:00 on a day whose only event is at 19:00 means the person scrolls to find out that there is nothing to find.

## 2. Short events

**Convention:** blocks have a **minimum height** (`minEventHeight`) so a fifteen-minute thing stays clickable, and below a threshold they switch to a **compact layout** with the title and start time on one line (`shortEventHeight`, `shortEventDuration`). Bryntum computes that threshold from the current hour height, so it adapts when you zoom.

**Ours:** compact layout exists (under 46px, time and title side by side). **No minimum height** — a 15-minute task is 15.5px tall, below any reasonable touch target.

**Change:** hard minimum of **22px** on pointer devices and **44px** on touch, letting very short blocks overflow their true height slightly rather than become unclickable. Precision is preserved by position, not by size.

## 3. What a click means

**Convention:** click an empty slot → create there; click an event → select/preview; **double-click** → open; drag → move; drag the bottom edge → resize; drag across days → make a multi-day event. Every one of those has a keyboard equivalent.

**Ours:** click a chip → opens the plan (changed today); click a task → opens the form; empty slot → nothing; no drag yet (slice 2).

**Change:** click an **empty hour** should start a task at that time, prefilled — this is the first gesture anybody tries on a calendar and we do nothing with it. Then drag in slice 2.

## 4. Overlaps

**Convention:** two layouts. **Side-by-side lanes** (Calendar, Outlook) or **stacked with a count** (mobile). Lanes are the desktop default, computed so that a block never covers another.

**Ours:** lanes, plus a sentence naming the collision.

**Verdict:** matches the convention, and the sentence is our addition — keep it. Mark the colliding blocks (we do: dashed border).

## 5. The current-time line

**Convention:** shown **only on today**, confined to today's column when several days are side by side, never on a future or past day.

**Ours:** rendered only when the viewed day is today. Correct.

**Change (slice 2):** when multiple day columns are shown, confine the line to today's column rather than drawing it across the row.

## 6. Multi-day and all-day things

**Convention:** all-day and multi-day items live in a **separate row at the top** of a day/week view (`allDayEvents`), and in a month grid they draw as a **continuous bar** spanning the days, with the title on the first segment and rounded ends — not a repeated truncated chip per day.

**Ours:** two departures.
1. The month grid repeats a truncated chip on every day of a range, so a four-day event never says what it is.
2. **A task cannot be all-day**, because `starts_at` and `ends_at` are NOT NULL — so there is nowhere for "sometime on Saturday" to live.

**Change:** draw range chips as one spanning bar with the title on the first day (a contained change to `CalendarSurface`). Then decide whether tasks may be **all-day** — that needs `starts_at`/`ends_at` to become nullable plus an `all_day` flag, and an all-day row above the hour grid. Worth doing: half of planning is "this happens on Saturday", not "at 09:15 on Saturday".

## 7. Keyboard

**Convention** (WAI-ARIA grid): the grid is **one tab stop** with a roving `tabindex`; arrows move within it (`←/→` day, `↑/↓` same weekday up/down a week, `Home/End` first/last of the week, `PageUp/Down` month, `Enter/Space` activate); icon-only buttons carry `aria-label`; view-switch buttons expose `aria-pressed`; RTL mirrors the arrows.

**Ours:** every block is a separate tab stop, no arrow navigation, no Enter-on-block shortcut, no `PageUp/Down`.

**Change, in order of value:**
1. `←` / `→` change the day when the grid has focus (cheap, immediately useful).
2. Roving `tabindex` over the day's blocks, with `↑/↓` moving between them.
3. `Enter` opens the focused block; `Space` toggles done.

## 8. Zoom

**Convention:** hour height is the unit of zoom, and **the tick granularity changes with it** (`hourHeightBreakpoints`: hour lines at one size, half-hour lines at another, quarter-hour at another). Snapping is configurable (`increment`, `timeSnapType` — round, floor, ceil) and defaults to rounding to the nearest 15 minutes.

**Ours:** fixed 62px per hour, hour lines only, quick-add rounds to 15.

**Change (slice 2):** as hour height grows past ~80px, introduce half-hour rules; past ~120px, quarter-hour. Snap to the nearest 15 by default, 5 when zoomed in.

## 9. Density and overflow

**Convention:** a month cell shows at most three items and then `+N more` with a popup listing them.

**Ours:** three chips then `+N more`, but **no popup** — the count is not clickable.

**Change:** make `+N more` open the day (or the peek). A number that does nothing is worse than no number.

## 10. What we already do that the field agrees with

- One day as a column with hours at real duration.
- A now line that ticks, drawn only on today.
- Time blocks positioned by minute, not by slot.
- 15-minute snapping, round to nearest.
- Lanes for overlaps, marked.
- Today reachable in one click; month calendar with chips and `+N more`.
- Icons with labels; the view's state on the toggle.

## The shortlist

If we do only five things off this document:

1. **Open at now** (or at the first task), not at 06:00.
2. **Minimum block height** — 22px pointer, 44px touch.
3. **Click an empty hour to create there.**
4. **Range chips as one spanning bar** with the title on the first segment.
5. **`←`/`→` to change the day** when the grid has focus.

Then, in slice 2: keyboard roving, drag and resize, zoom with finer ticks, and the all-day row (which needs the all-day decision first).
