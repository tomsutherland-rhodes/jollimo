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
  pages: [
    { key: "overview", label: "Overview", segment: "" },
    { key: "budget", label: "Budget", segment: "budget" },
    { key: "packing", label: "Packing", segment: "packing" },
    // The board — The Plan. The working heart of the event: the same plan as blocks you can move
    // around, days across and rows down. It writes, so it sits with the editor rather than with the
    // pages that only read — and like the editor, everything it does is a form.
    { key: "board", label: "The Plan", segment: "board" },
    // The event's own fields and its days. Who is coming lives on the People page with everything
    // else about people, so this is the plan's shapes: the event card, one form per day.
    { key: "edit", label: "Days", segment: "edit" },
  ],

  // No itinerary page and no links page, on purpose. The Plan is where the trip is arranged, and
  // the itinerary is what that becomes: a read-only view at /itinerary with no tab, readable
  // whenever and reached from The Plan. The links directory went altogether — a group's links live
  // in its chat, and the app holding a second copy of them was a page nobody needed. The days are
  // edited on the Days page and moved on The Plan, and the printed artifact is the whole output.

  // Lisbon & Porto is the model, and this is its shape rather than its content: the same six
  // categories, the same kinds of day, the same packing, and none of Portugal. It is a function of
  // the length, so a one-day event gets one day rather than the first day of a holiday.
  build: (input) => travelPlan(input),

  // And how it reads back. Travel reads its own pack in plan.ts — the calendar asks this rather than
  // reaching into `data`, which is the promise 0032 makes and the reason this property exists at all.
  plan: planDays,
};
