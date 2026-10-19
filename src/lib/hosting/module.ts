import type { EventModule } from "@/lib/modules";
import { planDays } from "@/lib/planner/plan";
import { hostingPlan } from "./template";

// The hosting module, describing itself.
//
// THE FOURTH TYPE, AND THE FIRST ONE THAT IS NOT A DAY. A party and a BBQ are one day; travel is as
// long as the form said. Hosting is a week, always — that is what the thing is — so this is the first
// module to use `defaultDays`, and the create form still asks nothing new. The precedent is
// `headcount` right below it: a type saying its own scale rather than the form guessing at one for
// every type at once.
//
// WHAT IT ADDED TO THE ENGINE: nothing. No page, no idea, no kind of money. What it did was answer
// the engine's existing questions differently:
//
//   pages     Overview, Plan and Budget, which are the engine's, plus PACKING — which is the page
//             the party and the BBQ both refuse, and hosting is the type that makes it mean something
//             else. Half of that list is the house rather than a bag, and its third category is what
//             to tell the GUEST to bring. Same list, same ticks, somebody else's packing.
//
//   roster    Two people, you and your guest, both on it. That is not cosmetic: a person on the roster
//             gets a link with no account, so the friend can read the week and say what they are in
//             for. For a visit that is the whole point, and it is the engine's own mechanism rather
//             than a second one.
//
//   money     The engine divides between everybody, which is right on a trip and wrong to read
//             literally here, because one person is paying. So the pack's own copy changes the
//             SENTENCE, not the arithmetic: the group total is what the week costs you, and the
//             per-person figure is what it would be if you split it. That is the honest version of
//             the number that REVIEW #2 already calls an average, and it is a finding rather than a
//             fix — a real "who pays" would be a second money model, which the rules forbid.
//
// WHAT IT DID NOT DECLARE. No guests page: there is one visitor, they are on the roster with a link,
// and a guest list is for an event where somebody is deciding whether to come. No itinerary tab, for
// travel's reason — the itinerary is the plan's read-only artifact, reached from the plan.

export const HOSTING: EventModule = {
  key: "hosting",
  name: "Hosting",
  /** A friend comes to stay: a visit. */
  word: "visit",
  blurb: "A friend comes to stay, and you have a week to fill.",
  headcount: { placeholder: "2", line: "Hosting is you and one guest. A family visit is more." },
  // A week, which is what a visit is. The number is a starting point: the days page adds one, and
  // saving the dates re-fits the plan.
  defaultDays: 7,
  // And a visit can be as long as the stay is, so the create form asks for the last day. A week is what
  // it fills in when nobody says otherwise.
  spans: true,
  // The quiet one, like the BBQ: two types cannot both be the warm one, and nothing about a visit
  // needs a colour of its own on a calendar.
  tone: "ink",
  pages: [
    { key: "overview", label: "Overview", segment: "", rank: 10 },
    { key: "board", label: "Plan", segment: "board", rank: 20 },
    { key: "budget", label: "Budget", segment: "budget", rank: 50 },
    { key: "packing", label: "Packing", segment: "packing", rank: 60 },
  ],

  build: (input) => hostingPlan(input),

  // The same reader as the other three, declared here because reading `data` is the module's business
  // and a calendar must not learn what a pack is.
  plan: planDays,
};
