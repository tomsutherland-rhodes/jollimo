import type { EventModule } from "@/lib/modules";
import { planDays } from "@/lib/planner/plan";
import { partyPlan } from "./template";

// The party module, describing itself.
//
// Same shape as travel's and deliberately not the same list: this is a LENS on the engine, not a
// second model. A party is a day with blocks on it, costs, and somebody looking after each of them —
// all of which the engine already had. What the module says is which of those parts a party shows,
// what it calls them, and what a new party starts life as.
//
// The one page that is a party's own is Guests. Nothing beneath it is new: `pack.guests` lives in
// the engine (see Guest in planner/types.ts) because an invitation is a fact about an event rather
// than about a party, and the module is what decides that a party has a page for it and a trip does
// not. That is the whole of the abstraction being tested by this second type, and it held.

export const PARTY: EventModule = {
  key: "party",
  name: "Party",
  blurb: "One day, what it costs, and who is invited.",
  headcount: { placeholder: "40", line: "A party is usually twenty to a hundred people." },
  // A party can go either way — a free kitchen party or a ticketed one — so the create form asks.
  sellable: true,
  // Warm, so a party is not mistaken for a trip on a month that holds both. Travel keeps the accent.
  tone: "late",
  pages: [
    { key: "overview", label: "Overview", segment: "" },
    { key: "budget", label: "Budget", segment: "budget" },
    // The board — the plan — is the same page travel declares, with the same words: a party is
    // arranged by moving its blocks around exactly as a trip is, and calling it something else here
    // would be two words for one page in the same app.
    { key: "board", label: "Plan", segment: "board" },
    // The same again for the editor, which is where the day's words and prices are written.
    // And the page that is this module's own. It sits after the engine's four because it is the one
    // a host comes back to rather than the one they work in, and because the list of who is coming
    // has to exist — on the People page — before a list of who is invited means anything.
    { key: "guests", label: "Guests", segment: "guests" },
  ],

  // NO PACKING, and that is the point of the exercise rather than an omission. A party has no
  // packing list: nobody is packing for a party, the page would open onto an empty set, and a module
  // that showed every page the engine owns would be a module that had not decided anything. Travel
  // declares packing; this does not; both are reading the same engine.

  // No itinerary tab either, and for travel's reason: the itinerary is the plan's artifact, reached
  // from the plan rather than by a tab.

  // One day, seeded with the shape of a party rather than the shape of a holiday. A function of the
  // input in the same way travel's is, so a party the create form asked for as one day gets one day
  // rather than the first day of a trip.
  build: (input) => partyPlan(input),

  // A party packs the same shape travel does, so it reads back through the same reader — declared
  // here rather than assumed by the calendar, because reading `data` is the module's business.
  plan: planDays,
};
