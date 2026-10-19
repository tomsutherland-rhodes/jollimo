import type { TripCopy } from "./types";

// Generic wording. A pack overrides any of it via `copy`, and every string here can carry a token:
// {name} {friend} {slug} {days} {nights} {daysWord} {nightsWord} {people} {friendCount} {from} {to}
// {range} {year} {symbol} {currencyName} {buffer} {target} {categories}.
//
// {daysWord} and {nightsWord} are the number's noun — "1 day", "2 days" — for sentences that follow the
// number with a word. {days} alone is what a sentence that does not need one should use.
//
// A port of the prototype's DEFAULT_COPY, word for word. The voice is the prototype's and it is
// deliberately plain: it explains rather than instructs, and it never says "simply".
export const DEFAULT_COPY: TripCopy = {
  // The default word, and travel's own: a pack overrides it, and a module knows what its events are
  // called. See TripCopy.words.
  words: { thing: "trip" },
  nav: {
    overview: "Overview",
    itinerary: "Itinerary",
    budget: "Budget",
    packing: "Packing",
    links: "Links",
  },
  overview: {
    eyebrow: "A {thing} for {friend}",
    lede: "{days} {daysWord}, {nights} {nightsWord}. Costs are per person.",
    weatherTitle: "When you are going",
    weatherNote: "",
    summaryTitle: "The shape of the {thing}",
    highlights: [],
    rules: null,
  },
  route: { title: "The route", desc: "Where you sleep, and for how long." },
  cost: { title: "What it costs", desc: "Per person. Anything shared — a room, a taxi — is divided between you first." },
  peek: { title: "The first few days", desc: "A taste of the plan.", count: 3 },
  itinerary: {
    title: "Day by day",
    lede: "Times are suggestions, not a timetable.",
    note: "",
  },
  budget: {
    splitTitle: "Where it goes",
    splitDesc: "per person",
    perCategoryTitle: "Each category against the target",
    perCategoryDesc:
      "The target, divided across the {categories} categories. Bars past the " +
      "line are eating more than that \u2014 fine, as long as the total holds.",
    perCategoryTargetLabel: "target",
    dayChartTitle: "Day by day",
    dayChartDesc: "Each bar is one day, stacked by category.",
    tableTitle: "The numbers to the cent",
    tableDesc: "Per person. The buffer column is {buffer} a day for water, tips and small surprises.",
    scalingTitle: "What it costs if the group changes size",
    scalingDesc: "Rooms are priced per night, not per head \u2014 so this is the number that moves.",
    scalingBody:
      "Rooms are priced per night, not per head, so the per-person cost falls as the " +
      "group grows:",
    note: "",
  },
  packing: {
    bookingsTitle: "Book it or lose it",
    bookingsDesc: "Ordered by how quickly the thing you want disappears.",
    listTitle: "Packing",
    listDesc: "Tick things off as you go.",
    tips: null,
    beforeYouGo: null,
  },
  links: {
    sleepingTitle: "Where you are sleeping",
    sleepingDesc: "",
    emergencyTitle: "If something goes wrong",
    offlineTitle: "Offline copies",
    offlineBody: "Save these to your phone before you fly, in case you have no signal:",
    offlineItems: [],
  },
};
