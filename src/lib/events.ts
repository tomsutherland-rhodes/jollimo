import { redirect } from "next/navigation";
import { getSession, type Session } from "@/lib/auth";
import { getStore, newId, now, type Event } from "@/lib/store";
import { dayCountBetween } from "./dates";
import { DEFAULT_CURRENCY, currencyFor } from "./currencies";
import { membership } from "./members";
import { moduleFor } from "./modules";

// Events, as the app thinks of them.
//
// Two things about the row are worth knowing: the type is stored in a column called `type`, and an
// event can only be read by somebody entitled to it. There is no read without an account, and no way
// to ask for one that skips the check.
//
// Entitled means the account that made it, or anybody on its list of people. See lib/members.ts.

/** An event, in the app's own words. */
export interface PlannerEvent {
  id: string;
  name: string;
  /** Which event type owns it. Empty while none is registered. */
  module: string;
  /** YYYY-MM-DD. A calendar date, not an instant. */
  date: string;
  /** Last day inclusive, so a one-day event has endDate === date and runs for 1 day. */
  endDate: string;
  /** How many days it runs, inclusive of both ends. Always 1 or more. */
  days: number;
  place: string;
  headcount: number;
  /** A code, e.g. "SGD". */
  currency: string;
  /** The module's own plan. Opaque here on purpose. */
  data: unknown;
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
    data: row.data ?? null,
    createdAt: row.createdAt,
  };
}

/**
 * Yours, and the ones you were asked to help with. Soonest first.
 *
 * The two are found differently — one by the events table, one by the people table — and then the
 * event is fetched once for each share. There are a handful of events; this is not the place to
 * invent a join.
 */
export async function eventsFor(accountId: string, email: string): Promise<PlannerEvent[]> {
  const store = await getStore();

  const owned = await store.list("events", { accountId });
  const seen = new Set(owned.map((e) => e.id));

  const shares = [
    ...(await store.list("people", { email: email.trim().toLowerCase() })),
    ...(await store.list("people", { userId: accountId })),
  ];

  const shared: Event[] = [];
  for (const id of new Set(shares.map((p) => p.eventId))) {
    if (seen.has(id)) continue;
    seen.add(id);
    const event = await store.get("events", id);
    if (event) shared.push(event);
  }

  return [...owned, ...shared].map(toPlannerEvent).sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * One event, if you own it or you are on it.
 *
 * Returns null for somebody else's, which is deliberately the same answer as one that does not
 * exist: a page that says "not yours" tells the person asking that it is there.
 */
export async function eventFor(id: string, accountId: string, email: string): Promise<PlannerEvent | null> {
  const store = await getStore();
  const row = await store.findOne("events", { id });
  if (!row) return null;

  if (row.accountId === accountId) return toPlannerEvent(row);

  const person = await membership(id, accountId, email);
  return person ? toPlannerEvent(row) : null;
}

/**
 * The event, or a redirect.
 *
 * The one way a page or an action under /e/[id] should reach an event, so that the entitlement check
 * cannot be forgotten. (app)/layout.tsx has already turned "not signed in" into the login page; this
 * is the second half of the same rule.
 */
export async function openEvent(id: string): Promise<{ event: PlannerEvent; session: Session }> {
  const session = await getSession();
  if (!session) redirect("/login");

  const event = await eventFor(id, session.account.id, session.email);
  if (!event) redirect("/events");

  return { event, session };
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
  const days = Math.max(1, dayCountBetween(input.date, endDate));
  const headcount = Math.max(0, input.headcount ?? 0);
  const currency = currencyFor(input.currency ?? DEFAULT_CURRENCY).code;

  // The module says what a new event of its type starts as. Travel returns a trip pack shaped to
  // however many days this event runs; a module that returns nothing leaves the event empty, which
  // is a legitimate choice rather than a failure.
  const mod = moduleFor(input.module);
  const data = mod?.build ? (mod.build({ name: input.name, date: input.date, days, headcount, currency }) ?? null) : null;

  const row: Event = {
    id: newId(),
    accountId: input.accountId,
    name: input.name,
    // The module, in the column called type.
    type: input.module,
    date: input.date,
    endDate,
    place: input.place ?? "",
    headcount,
    purpose: "",
    target: null,
    currency,
    hotWeather: false,
    data,
    // The one column with no default that an insert has to fill. Nothing reads it back yet.
    publicToken: newId().replace(/-/g, ""),
    createdAt: now(),
  };

  return toPlannerEvent(await store.insert("events", row));
}
