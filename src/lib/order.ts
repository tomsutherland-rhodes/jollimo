import { addDays } from "@/lib/dates";
import type { Event, RunningOrderItem } from "@/lib/types";

// A running order for an event that runs over more than one day.
//
// One list per event is right for the usual kind of event. It is wrong for a show over three nights:
// each night has its own doors, its own speeches and its own pack down, and a single list makes the
// committee read three nights at once on the night they are running one. So a line carries the day it
// is on, counting from one, and everything that shows the running order shows a day of it.
//
// A line with no day is on the first day, which is what every line stamped before this existed is, so
// nothing already stored has to be touched.

export function dayOf(item: RunningOrderItem, dayCount = 1): number {
  const d = Math.round(item.day ?? 1);
  return d >= 1 && d <= Math.max(1, dayCount) ? d : 1;
}

/** One day of the running order, in the order it happens. */
export function orderForDay(items: RunningOrderItem[], day: number, dayCount = 1): RunningOrderItem[] {
  return items
    .filter((r) => dayOf(r, dayCount) === day)
    .sort((a, b) => a.time.localeCompare(b.time) || a.sortKey - b.sortKey);
}

/** The date a day of the event falls on: day one is the first date. */
export function dayDate(event: Pick<Event, "date">, day: number): string {
  return addDays(event.date, Math.max(0, day - 1));
}

/**
 * Which day a page should be showing: the one that was asked for, or the day the event is on today,
 * or the first. A url that asks for day 9 of a two-day event gets day one rather than an empty page.
 */
export function chosenDay(asked: string | undefined, today: number | null, dayCount: number): number {
  const n = Math.round(Number(asked));
  if (Number.isFinite(n) && n >= 1 && n <= dayCount) return n;
  return today ?? 1;
}

/** Every day of the event, one to however many, for a switcher. */
export function daysOf(dayCount: number): number[] {
  return Array.from({ length: Math.max(1, dayCount) }, (_, i) => i + 1);
}
