import type { EventModule } from "@/lib/modules";
import { planDays } from "@/lib/planner/plan";
import { bbqPlan } from "./template";

// The BBQ module, describing itself.
//
// THE THIRD TYPE, AND IT ADDS NOTHING TO THE ENGINE — and that is the finding rather than a
// disappointment. A BBQ is the party's shape: one day, blocks on it, costs, guests, and the areas
// people are on. So the module decides the same four things and comes to nearly the same answer:
// the engine's pages, the page of its own that is a party's too, no packing, and a SEED that could
// not be anything but a BBQ.
//
// WHAT IT IS HERE TO PROVE is written down in the report rather than in this file: this module and
// the party's are now close enough to be the same code twice, and the honest place to decide whether
// they should become a shared "one-day gathering" helper is beside the evidence rather than in
// advance of it. Three near-identical modules is exactly the point at which that question is worth
// asking, and the answer is not "yes, obviously" — the pages are the engine's and shared, the words
// are the engine's and shared, and what differs is a template and three sentences of copy about what
// the event is. Factoring a shared helper out of two true things is how a module stops being the
// place a type describes itself.

export const BBQ: EventModule = {
  key: "bbq",
  name: "BBQ",
  blurb: "One day, the shopping, the fire and who is doing what.",
  headcount: { placeholder: "30", line: "A BBQ is usually ten to fifty people." },
  // The quiet one: ink rather than a colour, because a BBQ is the party's shape and telling them apart
  // on a calendar is the whole of what this costs.
  tone: "ink",
  pages: [
    { key: "overview", label: "Overview", segment: "" },
    { key: "budget", label: "Budget", segment: "budget" },
    // The board — the plan — the same page with the same words travel and the party declare. A BBQ
    // is arranged by moving its blocks around, and the fire, the shopping and the eating are blocks
    // like anything else. Calling this something of its own here would be a third word for one page.
    { key: "board", label: "Plan", segment: "board" },
    // The same again for the editor, which is where the quantities and the times are written down.
    // And the guest list, which is the party's page and is not the party's own: guests live in the
    // engine, because an invitation is a fact about an event. Fifty people coming to a BBQ is the
    // case that page was built for.
    { key: "guests", label: "Guests", segment: "guests" },
  ],

  // NO PACKING, for the party's reason and one of its own: nobody packs for a BBQ, and the page
  // would open onto an empty set. What a BBQ has instead of a packing list is the shopping, which is
  // on the day as blocks with quantities and prices — the engine's own money, not a second list.

  // One day, seeded with the day a family actually has: the tables going up, the fire lit an hour
  // and a half before anybody eats, the shopping, the cake, and the clearing up nobody put on a
  // list. A function of the input like the other two, so an event the form asked for as one day gets
  // one day rather than the first day of a holiday.
  build: (input) => bbqPlan(input),

  // And the same reader again, which is the third time this line has been written — the evidence the
  // file above says is worth having before deciding whether the one-day types share a helper.
  plan: planDays,
};
