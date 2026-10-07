import { addDays, dayMonth } from "@/lib/dates";
import { lineCurrency } from "@/lib/money";
import type { Currency, Event, Guest, MoneyLine, OrderSection, RunningOrderItem } from "@/lib/types";

// A running order, divided up two ways.
//
// BY DAY, for an event that runs over more than one. One list per event is right for the usual kind of
// event. It is wrong for a show over three nights: each night has its own doors, its own speeches and
// its own pack down, and a single list makes the committee read three nights at once on the night they
// are running one. So a line carries the day it is on, counting from one, and everything that shows
// the running order shows a day of it. A line with no day is on the first day, which is what every line
// stamped before this existed is, so nothing already stored has to be touched.
//
// BY SECTION, always. Jollimo writes three — Setup, The event, Pack down — because every event has a
// beginning, a middle and an end. The words are often wrong (a braai has no pack down) and three is
// sometimes wrong (a show has one middle per night, a trip has a morning and an evening). So the name
// and the number of sections belong to the committee and live on the event; Jollimo's three are where
// every event starts, and the keys setup/main/packdown are what the templates stamp, so an event that
// changes nothing reads exactly as it did.

/** Jollimo's three parts of a day. Where every event starts, and what null means. */
export const DEFAULT_SECTIONS: OrderSection[] = [
  { key: "setup", name: "Setup", guests: false },
  { key: "main", name: "The event", guests: true },
  { key: "packdown", name: "Pack down", guests: false },
];

/** The parts of this event's running order, in order. Jollimo's three unless they said otherwise. */
export function sectionsFor(event: Pick<Event, "runningOrderSections">): OrderSection[] {
  const mine = event.runningOrderSections;
  return Array.isArray(mine) && mine.length > 0 ? mine : DEFAULT_SECTIONS;
}

/**
 * What this event calls its running order, or Jollimo's words for it.
 *
 * The fallback is the caller's, because the same list is a different heading in different places: the
 * running-order page heads it "Running order", a role's brief heads it "On the day", and the public
 * page heads it "The day". Where the committee has given a name, all of them use it.
 */
export function orderTitle(event: Pick<Event, "runningOrderName">, fallback = "Running order"): string {
  return event.runningOrderName?.trim() || fallback;
}

/**
 * Which section a line is in: its own, or the first one when it names a section this event no longer
 * has. Removing a section hands its lines to the first, so this is only for a line whose section went
 * missing some other way - a stamped line on an event that has never changed anything, say.
 */
export function sectionOf(item: Pick<RunningOrderItem, "phase">, sections: OrderSection[]): string {
  return sections.some((s) => s.key === item.phase) ? item.phase : sections[0].key;
}

/** One section's lines, in the order they happen. */
export function itemsForSection(items: RunningOrderItem[], sections: OrderSection[], key: string): RunningOrderItem[] {
  return items
    .filter((r) => sectionOf(r, sections) === key)
    .sort((a, b) => a.time.localeCompare(b.time) || a.sortKey - b.sortKey);
}

/** Whether guests see this section: the event itself, and not the setting up. Drives the public page
 *  and the guest calendar, which is why it is a property of the section rather than of its name. */
export function sectionIsPublic(sections: OrderSection[], key: string): boolean {
  return sections.find((s) => s.key === key)?.guests === true;
}

/** What this committee calls one section, for a heading or a calendar description. */
export function sectionName(sections: OrderSection[], key: string): string {
  return sections.find((s) => s.key === key)?.name?.trim() || sections[0].name;
}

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
 * "Day 2 of 4 · 24 December": which day of the event this is, out of how many, and the date.
 *
 * The banner over a running order used to read "Day 2 · 24 Dec of 4", with the date sitting between
 * the day and the count, so the date looked like part of the arithmetic. The count comes first now,
 * and the date is set apart from it.
 */
export function dayBanner(event: Pick<Event, "date">, day: number, dayCount: number): string {
  const date = dayMonth(dayDate(event, day));
  return dayCount > 1 ? `Day ${day} of ${dayCount} · ${date}` : date;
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

// ─── Who is in an activity ──────────────────────────────────────
//
// A weekend away is a set of activities, and the interesting thing about a set is that not everybody
// does all of it. Two kinds of activity: the whole group's (the coach, the group dinner) and the
// optional ones travellers choose. Everybody who is coming counts as in for the first kind, which is
// why an optional activity is the only one that carries a list of names.

/** Everybody coming, by the row that answers for them. */
export function travellersComing(travellers: Pick<Guest, "coming">[]): number {
  return travellers.filter((g) => g.coming !== false).length;
}

/** The traveller rows who are in this activity, and how many people that is once parties are counted. */
export function activityGoing<T extends Pick<Guest, "id" | "coming" | "partySize">>(
  item: Pick<RunningOrderItem, "signup" | "goingIds">,
  travellers: T[],
): { rows: T[]; people: number } {
  const rows = travellers.filter((g) => g.coming !== false && (!item.signup || (item.goingIds ?? []).includes(g.id)));
  return { rows, people: rows.reduce((a, g) => a + Math.max(1, Math.round(g.partySize || 1)), 0) };
}

/**
 * "6 of 12 in" for an optional activity, "everyone" for one the whole group does.
 *
 * Of the people, not of the rows: a row is a household answering for everybody in it, and "2 of 5 in"
 * when one of the five rows is a family of four would be a lie in the only direction that matters -
 * how many lunches to buy.
 */
export function goingLabel(item: Pick<RunningOrderItem, "signup" | "goingIds">, travellers: Pick<Guest, "id" | "coming" | "partySize">[]): string {
  const coming = travellers.filter((g) => g.coming !== false);
  const total = coming.reduce((a, g) => a + Math.max(1, Math.round(g.partySize || 1)), 0);
  if (!item.signup) return total === 0 ? "everyone" : `everyone · ${total}`;
  const mine = activityGoing(item, travellers);
  return `${mine.people} of ${total} in`;
}

/** What each person pays when an activity's budget is split across the people doing it. */
export function perHead(budget: number | null | undefined, people: number): number | null {
  if (!budget || budget <= 0 || people <= 0) return null;
  return budget / people;
}

/** One optional activity, its budget, and who is in it. The unit the breakaway tracker is made of. */
export interface BreakawayRow {
  item: RunningOrderItem;
  /** Null when nobody has costed it yet, which is worth showing rather than hiding. */
  budget: number | null;
  currency: Currency;
  rows: Guest[];
  people: number;
  /** What that comes to for each person in it. Null when there is no budget or nobody is in. */
  each: number | null;
  day: number;
}

/**
 * The breakaway budgets: the optional parts of a plan, what each costs, and who is in them.
 *
 * This is the money that only some people are in for, which is the whole point of a set with choices in
 * it. The shared costs - the coach, the rooms, the group dinners - are ordinary money lines and live in
 * the tables below; nothing here invents a rule for splitting those.
 */
export function breakaway(
  items: RunningOrderItem[],
  travellers: Guest[],
  money: MoneyLine[],
  eventCurrency: Currency,
  dayCount = 1,
): BreakawayRow[] {
  return items
    .filter((r) => r.signup)
    .sort((a, b) => dayOf(a, dayCount) - dayOf(b, dayCount) || a.time.localeCompare(b.time))
    .map((item) => {
      const line = money.find((l) => l.activityId === item.id);
      const budget = line && line.budget > 0 ? line.budget : null;
      const going = activityGoing(item, travellers);
      return {
        item,
        budget,
        currency: line ? lineCurrency(line, eventCurrency) : eventCurrency,
        rows: going.rows,
        people: going.people,
        each: perHead(budget, going.people),
        day: dayOf(item, dayCount),
      };
    });
}

/**
 * What each traveller owes for the optional parts they are in, kept per currency.
 *
 * By the person, not by the row: a row is a household, and a household of two at 100 a head owes 200.
 * The count of the people in an activity is where that 100 comes from, so charging the row once would
 * quietly halve what a family owes - and the sum would no longer add up to the budget it was split from.
 *
 * Two currencies are never added together here either: somebody in for a yuan activity and a
 * Singapore-dollar one owes one of each, and the page says so rather than inventing a rate.
 */
export function breakawayShares(rows: BreakawayRow[]): { traveller: Guest; currency: Currency; count: number; total: number }[] {
  const out = new Map<string, { traveller: Guest; currency: Currency; count: number; total: number }>();
  for (const row of rows) {
    if (!row.each) continue;
    for (const g of row.rows) {
      const key = `${g.id}:${row.currency}`;
      const mine = out.get(key) ?? { traveller: g, currency: row.currency, count: 0, total: 0 };
      mine.count += 1;
      mine.total += row.each * Math.max(1, Math.round(g.partySize || 1));
      out.set(key, mine);
    }
  }
  return [...out.values()].sort((a, b) => b.total - a.total);
}
