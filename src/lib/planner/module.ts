import type { EventModule } from "@/lib/modules";
import { planDays } from "./plan";
import { travelPlan } from "./template";

// The travel module, describing itself.
//
// This lives with the travel code rather than in the registry, because it is the module's own shape:
// what it is called, what it holds, what its pages are, and what a new event of its type starts life
// as. The registry in src/lib/modules.ts is the list of which of these are switched on, and travel is
// the one that is: the set was emptied on purpose and started again with the module that was
// finished, which is this one.
//
// To add another: describe it next to its own code the way this file does, import it in
// src/lib/modules.ts and put it in MODULES. Its pages have to exist under /e/[id] first, or an event
// of that type would open onto nothing.

export const TRAVEL: EventModule = {
  key: "travel",
  name: "Travel",
  blurb: "Days, places, what it costs and what to pack.",
  // A visit is two or three people. "40" was the number a party wanted and a nonsense for a weekend.
  headcount: { placeholder: "3", line: "A visit is usually two or three people; a big trip can be any size." },
  // A trip runs as long as the dates say, so the create form asks it for a range rather than a day.
  spans: true,
  /**
   * Three days: a weekend, which is the trip most people make.
   *
   * WITHOUT THIS A NEW TRIP WAS ONE DAY. The last-day field now sits under "More options", so an
   * organiser who types a name and a date and presses start gets a single-day plan and has to find the
   * dates again to stretch it. Hosting answers this by saying a visit is a week; a trip says three.
   * A starting point, not a rule — the dates on the plan win the moment they are saved.
   */
  defaultDays: 3,
  pages: [
    { key: "overview", label: "Overview", segment: "", rank: 10 },
    { key: "board", label: "Plan", segment: "board", rank: 20 },
    { key: "budget", label: "Budget", segment: "budget", rank: 50 },
    { key: "packing", label: "Packing", segment: "packing", rank: 60 },
  ],

  // No itinerary page and no links page, on purpose. the plan is where the trip is arranged, and
  // the itinerary is what that becomes: a read-only view at /itinerary with no tab, readable
  // whenever and reached from the plan. The links directory went altogether — a group's links live
  // in its chat, and the app holding a second copy of them was a page nobody needed. The days are
  // edited on the Days page and moved on the plan, and the printed artifact is the whole output.

  // Lisbon & Porto is the model, and this is its shape rather than its content: the same six
  // categories, the same kinds of day, the same packing, and none of Portugal. It is a function of
  // the length, so a one-day event gets one day rather than the first day of a holiday.
  build: (input) => travelPlan(input),

  // And how it reads back. Travel reads its own pack in plan.ts — the calendar asks this rather than
  // reaching into `data`, which is the promise 0032 makes and the reason this property exists at all.
  plan: planDays,
};
