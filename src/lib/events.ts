import { redirect } from "next/navigation";
import { getSession, type Session } from "@/lib/auth";
import { getStore, newId, now, type Event } from "@/lib/store";
import { addDays, dayCountBetween } from "./dates";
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
  /**
   * Who it is for: "us" is me and the people coming, planning it together; "them" is me arranging it
   * FOR other people, who may never open this app at all.
   *
   * ABSENT MEANS "us" — the same default the column carries and the same answer for every event that
   * existed before the question did. Read it through isForOthers() rather than comparing it, so there
   * is one place that decides what absent means.
   */
  audience?: Audience;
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
  /**
   * Whether this event sells tickets, and who carries Jollimo's share of one.
   *
   * Kept on the event rather than in the plan because they are facts about the ROW — set when the event
   * was made, and read by the money page to work out what a place nets. Both are absent on most events,
   * where the money is a cost being split and there is nothing to sell.
   */
  ticketed?: boolean;
  passFeeOn?: boolean;
}

/**
 * Who an event is for.
 *
 * Two values and no third, deliberately. "Am I coming myself?" is a fact about the roster — a teacher
 * leading a school trip is on the list *and* arranging it for other people — so it is not a third
 * state here, and the app never has to reconcile the two.
 */
export type Audience = "us" | "them";

/** True when this event is being arranged FOR other people rather than planned together. */
export function isForOthers(event: { audience?: Audience } | null | undefined): boolean {
  return event?.audience === "them";
}

export function toPlannerEvent(row: Event): PlannerEvent {
  const endDate = row.endDate || row.date;
  return {
    id: row.id,
    name: row.name,
    module: row.type,
    // A row written before the column existed — or by anything that does not know about it — is ours,
    // which is what every event in the table was until migration 0033.
    audience: row.audience === "them" ? "them" : "us",
    date: row.date,
    endDate,
    days: Math.max(1, dayCountBetween(row.date, endDate)),
    place: row.place,
    headcount: row.headcount,
    currency: row.currency,
    data: row.data ?? null,
    createdAt: row.createdAt,
    // Only when true, like the column itself: an ordinary event never mentions them.
    ...(row.ticketed === true ? { ticketed: true } : {}),
    ...(row.passFeeOn === true ? { passFeeOn: true } : {}),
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
  // NOT YOURS IS SAID, NOT SILENT. A planner's link lands here as whatever account the browser is already
  // signed in as, which for anybody who already had one is usually the wrong account — and a bare /events
  // left them looking at an empty list with no explanation of the one thing that had happened.
  //
  // A GONE EVENT GETS NOTHING SAID, because there is nothing to say: it was deleted, and "this plan is not
  // on this account" would be a lie about somebody's own event. One extra read, on the failure path only.
  if (!event) {
    const store = await getStore();
    const row = await store.findOne("events", { id });
    redirect(row ? `/events?notyours=${encodeURIComponent(id)}` : "/events");
  }

  return { event, session };
}

/**
 * Whether this account OWNS the event, as opposed to having been asked to help with it.
 *
 * The distinction matters for exactly one thing: deleting. Somebody on the list can work on the plan,
 * and taking the whole thing away is the owner's call — the same line the product draws everywhere
 * else, in one function so the page and the action cannot draw it differently.
 */
export async function ownsEvent(id: string, accountId: string): Promise<boolean> {
  const store = await getStore();
  const row = await store.findOne("events", { id });
  return row?.accountId === accountId;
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
  /**
   * Who it is for. Omitted means "us", which is what every event made before the question existed is
   * — and what the create form will say for you when there is only one answer to give.
   */
  audience?: Audience;
  /** Last day inclusive. Defaults to the first day, which is a one-day event. */
  endDate?: string;
  /**
   * Leave the plan empty rather than filling it from the type's template.
   *
   * The form asks for this and defaults to it: somebody who knows what their weekend is should get the
   * days and not somebody else's example to delete. Omitted keeps the long-standing behaviour — a
   * seeded plan — so every caller that does not ask still gets what it always got.
   */
  blank?: boolean;
  place?: string;
  headcount?: number;
  currency?: string;
  /**
   * Whether this event sells tickets at all. Migration 0037.
   *
   * Omitted means it does not — money on it is a cost being split between the people on it, and the two
   * switches below mean nothing. sellsTickets() in lib/tickets.ts decides it from the audience and the type.
   */
  ticketed?: boolean;
  /**
   * Whether a ticket is a place with a name on it, or a head. Migration 0036.
   *
   * Omitted means not seated, which is every event made before the question existed — and means a ticket
   * is a count rather than a roll-call.
   */
  seated?: boolean;
  /**
   * Whether Jollimo's 5% of a ticket is added to the buyer's total rather than coming out of the
   * organiser's proceeds. Migration 0036. Omitted means the organiser carries it.
   */
  passFeeOn?: boolean;
}

export async function createEvent(input: NewEvent): Promise<PlannerEvent> {
  const store = await getStore();

  // A new event is one day until something says otherwise. n = 0 is the smallest thing that is
  // still a real event. Two things may say otherwise, and neither is the form: a caller that passes an
  // end date, and the module, which knows how long its own type usually runs — a visit is a week, and
  // creating one a day long would hand somebody six days to add before they could begin.
  //
  // ONLY A TYPE THAT SPANS TAKES THE RANGE. A party is a day and a BBQ is an afternoon, so an end date
  // sent for one of them is dropped here rather than stored: it would be a row whose header says three
  // days over a plan that holds one, and the header is the thing everybody reads first.
  const mod = moduleFor(input.module);
  const spanning = mod?.spans === true && input.endDate && input.endDate >= input.date ? input.endDate : null;
  const endDate = spanning ?? (mod?.defaultDays ? addDays(input.date, Math.max(0, mod.defaultDays - 1)) : input.date);
  const days = Math.max(1, dayCountBetween(input.date, endDate));
  const headcount = Math.max(0, input.headcount ?? 0);
  const currency = currencyFor(input.currency ?? DEFAULT_CURRENCY).code;

  // The module says what a new event of its type starts as. Travel returns a trip pack shaped to
  // however many days this event runs; a module that returns nothing leaves the event empty, which
  // is a legitimate choice rather than a failure.
  const data = mod?.build
    ? (mod.build({
        name: input.name,
        date: input.date,
        days,
        headcount,
        currency,
        // A blank event is still built by its module — the days are the event's own shape — and the
        // module decides what "empty" means for its type. See EventSeedInput.blank.
        blank: input.blank === true,
      }) ?? null)
    : null;

  const row: Event = {
    id: newId(),
    accountId: input.accountId,
    name: input.name,
    // The module, in the column called type.
    type: input.module,
    // Who it is for. A caller that does not ask gets "us", which is the old behaviour exactly.
    audience: input.audience === "them" ? "them" : "us",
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

  // THE OPTIONAL COLUMNS ARE ONLY WRITTEN WHEN THEY SAY SOMETHING.
  //
  // 0035, 0036 and 0037 each say the same thing in their own header: absent means absent fact, an
  // un-migrated database keeps working, and "a migration that must land before the app works is a
  // migration that takes the site down when it is late". The insert was writing `seated: false` and
  // `passFeeOn: false` on EVERY event, which made all three of those sentences untrue: PostgREST
  // refuses a row naming a column the table does not have, so on a database without 0036 nobody could
  // create an event at all. Which is what happened, on the live database, and what an error page with
  // a digest is far too quiet about.
  //
  // Written only when true, so an ordinary event never mentions the column and a seated or ticketed one
  // names exactly the facts it has. The read side already treats absent as false — see store/types.ts —
  // so nothing else has to change for this to be right.
  if (input.seated === true) row.seated = true;
  if (input.passFeeOn === true) row.passFeeOn = true;
  // And this one was accepted by NewEvent and then thrown away: the create form asks whether people pay
  // to come, and the answer was never stored, so a ticketed event was indistinguishable from a free one.
  if (input.ticketed === true) row.ticketed = true;

  return toPlannerEvent(await store.insert("events", row));
}
