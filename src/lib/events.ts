import { getStore, newId, now, type Event } from "@/lib/store";
import { dayCountBetween } from "./dates";

// Events, as the app thinks of them.
//
// The row on the database is the deleted product's, and three of its habits are worth knowing:
//
//   - the module is stored in a column called `type`. This file maps it, so every other file says
//     `module` and means it.
//   - five columns are NOT NULL and mean nothing. Every insert writes an honest no-op into them.
//   - an event can only be read by the account that owns it. There is no read without an accountId,
//     and there is no way to ask for one that skips it.

/** An event, in the app's own words. */
export interface PlannerEvent {
  id: string;
  name: string;
  /** Which module owns it. Travel, for now. */
  module: string;
  /** YYYY-MM-DD. A calendar date, not an instant. */
  date: string;
  /** Last day inclusive, so a one-day event has endDate === date and runs for 1 day. */
  endDate: string;
  /** How many days it runs, inclusive of both ends. Always 1 or more. */
  days: number;
  place: string;
  headcount: number;
  currency: string;
  createdAt: string;
}

export function toPlannerEvent(row: Event): PlannerEvent {
  const endDate = row.endDate || row.date;
  return {
    id: row.id,
    name: row.name,
    module: row.type,
    date: row.date,
    endDate,
    days: Math.max(1, dayCountBetween(row.date, endDate)),
    place: row.place,
    headcount: row.headcount,
    currency: row.currency,
    createdAt: row.createdAt,
  };
}

/** Yours, soonest first. The order the deck's front page used. */
export async function listEvents(accountId: string): Promise<PlannerEvent[]> {
  const store = await getStore();
  const rows = await store.list("events", { accountId });
  return rows.map(toPlannerEvent).sort((a, b) => a.date.localeCompare(b.date));
}

/** One event, if it is yours. Returns null for somebody else's, which is the same as not existing. */
export async function getEvent(id: string, accountId: string): Promise<PlannerEvent | null> {
  const store = await getStore();
  const row = await store.findOne("events", { id, accountId });
  return row ? toPlannerEvent(row) : null;
}

export interface NewEvent {
  accountId: string;
  name: string;
  date: string;
  /**
   * Which event type owns it. Required, and it has to be a real one: the column cannot be null, and
   * an event naming a type that does not exist is a row that can never be opened. The caller checks
   * it with moduleFor() before getting here.
   */
  module: string;
  /** Last day inclusive. Defaults to the first day, which is a one-day event. */
  endDate?: string;
  place?: string;
  headcount?: number;
  currency?: string;
}

export async function createEvent(input: NewEvent): Promise<PlannerEvent> {
  const store = await getStore();

  // A new event is one day until something says otherwise. n = 0 is the smallest thing that is
  // still a real event, and a module grows it from there.
  const endDate = input.endDate && input.endDate >= input.date ? input.endDate : input.date;

  const row: Event = {
    id: newId(),
    accountId: input.accountId,
    name: input.name,
    // The module, in the column called type.
    type: input.module,
    date: input.date,
    endDate,
    place: input.place ?? "",
    headcount: input.headcount ?? 0,
    purpose: "",
    target: null,
    currency: input.currency ?? "SGD",
    hotWeather: false,
    // The one column with no default that an insert has to fill. Nothing reads it back yet.
    publicToken: newId().replace(/-/g, ""),
    createdAt: now(),
  };

  return toPlannerEvent(await store.insert("events", row));
}
