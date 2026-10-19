import type { PlannerEvent } from "@/lib/events";
import { currencyFor } from "@/lib/currencies";
import { moduleFor, seedFor } from "@/lib/modules";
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
    // WHAT THIS IS CALLED, decided here rather than only when the plan was made. A pack that says its
    // own word keeps it; everything else asks the TYPE, so an event created before the type had a word
    // reads correctly too — a party made last month is a party today, and its stored plan has no opinion
    // about it. See TripCopy.words.
    copy: { ...(stored.copy ?? {}), words: { thing: stored.copy?.words?.thing ?? moduleFor(event.module)?.word ?? "trip" } },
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
 * An event with nothing stored — one made before 0032, or by a module that builds nothing — gets a
 * plan of its own type rather than an empty page: the module's own build(), asked with the event's
 * own numbers, which is the same call createEvent() makes. It is a starting point, not a claim about
 * the trip: every cost in it is what the module's template says it is.
 *
 * This used to hand every event the travel skeleton, which was harmless while travel was the only
 * type and is not now — a party without a stored plan would have opened onto six categories with
 * flights and a packing list.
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

  const seed = seedFor(event);
  // A module that builds nothing leaves its events empty, which is a legitimate choice rather than a
  // failure — but this function's callers all render a plan, so there has to be something shaped like
  // one. An empty day, named for the decision that has not been made yet.
  if (!seed || typeof seed !== "object" || !Array.isArray((seed as TripPack).days)) {
    return { slug: event.id, name: event.name, year: 0, startMonth: 1, startDay: 1, days: [] };
  }
  return seed as TripPack;
}
