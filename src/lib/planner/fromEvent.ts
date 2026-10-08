import type { PlannerEvent } from "@/lib/events";
import { currencyFor } from "@/lib/currencies";
import { travelPlan } from "./template";
import { buildTrip } from "./trip";
import type { Trip, TripPack } from "./types";

// An event, as the travel renderers want it.
//
// This is the adapter the whole port was for: every page renders from a TripPack, so an event that
// produces one renders through all five pages without any of them changing. A row and a file are
// now two sources of the same shape.
//
// Three things it always decides, whatever the row holds:
//
//   the name and the dates come from the event, because those are the event's and the plan's copy of
//   them would go stale the moment somebody renamed it;
//   the length comes from the event too, so a plan cannot outlive the dates it belongs to;
//   people and emergency are dropped. Access belongs to the event, not to a blob inside it, and a
//   template is copied into everybody's event — so neither block is ever allowed to travel in one.

/**
 * The plan a travel event renders from.
 *
 * The name, the dates, the length and how many people are coming all come from the event, because
 * those are the event's and the plan's copy of them would go stale the moment somebody changed one.
 * The length matters for how many days there are; the headcount matters for every per-person figure,
 * and for how a shared cost is divided.
 */
export function packFor(event: PlannerEvent): TripPack {
  const stored = storedPlan(event);
  const c = currencyFor(event.currency);
  const [year, month, day] = event.date.split("-").map(Number);
  const people = Math.max(0, Math.floor(event.headcount) || 0);

  // A plan that names its people keeps them. The headcount is the count for a plan that has no
  // roster — one written before sets existed, or built by a module from a number — and for those it
  // is still the thing every per-person figure divides by. For a plan with a roster the two would
  // disagree the moment somebody edited the list, and the list is the one that was edited.
  const roster = Array.isArray(stored.participants) ? stored.participants : null;
  const you = roster ? (stored.you === 0 ? 0 : 1) : people > 0 ? 1 : 0;
  const friends = roster ? Math.max(0, roster.length - (you ? 1 : 0)) : Math.max(0, people - 1);

  return {
    ...stored,
    slug: event.id,
    name: event.name,
    year,
    startMonth: month,
    startDay: day,
    // The event's length wins. buildTrip() clamps this to the days that actually exist, so a plan
    // shorter than its dates shows the days it has rather than inventing any.
    dayCount: event.days,
    // And its people. A headcount of zero means nobody has said yet, and money.ts divides by one
    // rather than by zero.
    you,
    friends,
    rosterModel: stored.rosterModel ?? (stored.participants ? "sets-v1" : "legacy"),
    currency: { code: c.code, symbol: c.symbol, name: c.name },
    people: undefined,
    emergency: undefined,
  };
}

/** The whole trip, ready for the renderers. */
export function tripFor(event: PlannerEvent): Trip {
  return buildTrip(packFor(event));
}

/**
 * What is stored in `data`, if it looks like a plan.
 *
 * An event with nothing stored — one made before 0032, or by a module that builds nothing — gets the
 * travel skeleton for its own length rather than an empty page. It is a starting point, not a claim
 * about the trip: every cost in it is zero.
 *
 * The editor edits this, and writes it back. packFor() is the render view: the same plan with the
 * event's own name and dates folded over the top. Two functions because they answer two questions —
 * "what should this look like" and "what is actually stored" — and confusing them would write the
 * event's name into the plan on the first save.
 */
export function storedPlan(event: PlannerEvent): TripPack {
  const data = event.data;
  if (data && typeof data === "object" && Array.isArray((data as TripPack).days) && (data as TripPack).days.length) {
    return data as TripPack;
  }
  return travelPlan({
    name: event.name,
    date: event.date,
    days: event.days,
    headcount: event.headcount,
    currency: event.currency,
  });
}
