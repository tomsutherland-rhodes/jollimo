import { currencyFor } from "@/lib/currencies";
import { blankDays } from "@/lib/planner/blank";
import { slotForTime } from "@/lib/planner/blocks";
import { emptyRoles } from "@/lib/planner/roles";
import { namedSlots } from "@/lib/planner/sets";
import type { TripPack } from "@/lib/planner/types";

// The BBQ template — what a new one starts life as.
//
// ONE DAY, because a BBQ is a day: it is the party's shape with a different seed, and the seed is
// where a module earns its place. The party's template asks "somewhere to hold it, food, drink, a
// cake"; this one is the day a family actually has when fifty of them are coming — the tables go up,
// the fire is lit an hour or two before anybody eats, people arrive, everybody eats at once, there is
// a cake because it is somebody's birthday, and then the clearing up nobody put on a list.
//
// THE SHOPPING IS THE CONTRIBUTION. A template's real work is the quantities and the prices, because
// that is the part a host would otherwise be working out from scratch at eleven at night: 12kg of
// meat for fifty, 60 rolls, salads, ice measured in kilograms rather than in "some", coals, and the
// tables and chairs that have to be asked for rather than bought. Every figure here is one a South
// African host would recognise as about right, and every one of them is meant to be overwritten.
//
// "each" AND "once" ARE USED FOR WHAT THEY MEAN, which is the app's oldest money rule:
//
//   once  the meat, the rolls, the salads, the ice, the coals, the tables — bought as an order, paid
//         for once, and divided between the people paying.
//   each  the drinks, because "R150 a head for drinks" is how a kitty is actually run.
//
// ONE THING IS DELIBERATELY UNPRICED, and so is the borrowed grill: the engine already reads a cost
// of nothing as "not priced yet" rather than as free, and a made-up figure is the wrong number in the
// place a host looks first. AND EVERYTHING BORROWED SAYS WHEN IT GOES BACK, because a borrowed bakkie
// is somebody else's bakkie: the tables, the ice box and the veggie grill all carry the day and the
// time they have to be back, which is the one fact about a loan that gets forgotten.
//
// THE AREAS ARE SEEDED AND EVERY ONE OF THEM IS EMPTY. A template knows the areas a BBQ has and does
// not know a single name, so it writes down the thirteen the app knows about and leaves all of them
// for somebody to take — the gaps are the point, and they are what the People page is for. The guest
// list is left as empty as the party's: a template cannot know who somebody's family is.

export interface BbqSeedInput {
  name: string;
  /** First day, YYYY-MM-DD. */
  date: string;
  /** How many days it runs. A BBQ is one; the engine can grow it afterwards. */
  days: number;
  headcount: number;
  currency: string;
  /** Leave the plan empty: the day, and nothing in it. See EventSeedInput.blank. */
  blank?: boolean;
}

/** A block on the day: when, what, the sentence that says what it means, and what kind of thing it is. */
function block(
  time: string,
  label: string,
  detail: string,
  kind: "activity" | "food" | "transport" | "rest",
  extra: { cost?: number; basis?: "each" | "once"; cat?: string } = {},
) {
  // The row a block sits in comes from its time, and it is written down rather than left to be
  // inferred: the board draws rows by slot, so a block with a time and no slot would sit in Anytime
  // while saying 11:30 — which is the app showing a disagreement it invented. slotForTime() is the
  // same function the board uses when somebody types a time by hand.
  return { time, slot: slotForTime(time) ?? undefined, label, detail, cost: extra.cost ?? 0, kind, ...extra };
}

/**
 * The day, in the order it happens.
 *
 * The times are a real day and not a schedule: the fire goes on at half eleven because coals want an
 * hour and a half before anybody eats, guests arrive at one, everybody eats at half past, the cake is
 * at three, and the clearing up starts at five — which is when the first people leave and the work
 * that nobody put on a list begins.
 */
const BBQ_DAY = (place: string) => ({
  city: place,
  title: "The BBQ",
  tags: ["One day"],
  note: "One day: the fire is lit before anybody arrives, everybody eats at half past one, and the last hour is the clearing up that nobody puts on a list.",
  items: [
    block(
      "09:00",
      "Get the place ready",
      "The table that has to be fetched, the chairs, and the shade. The borrowed furniture wants a return day written on it here — that is the line everybody forgets until it is in the boot of somebody's car.",
      "rest",
      { cat: "setup" },
    ),
    block(
      "09:30",
      "Tables and chairs",
      "Six trestle tables and fifty chairs, fetched from the church hall on the Friday and back in the hall on the Monday at ten. Count them OUT as they go into the car, because counting them in is done by whoever lent them.",      "rest",
      // One order, one price, paid once — the hire is not per person, which is exactly what "once"
      // means and why it must not be counted fifty times.
      { cost: 450, basis: "once", cat: "setup" },
    ),
    block(
      "10:00",
      "Plates, cups and cutlery",
      "Enough for fifty and a few spare, because the ones that blow into the hedge are never found. Paper is right here: nobody wants to wash up for fifty.",
      "food",
      { cost: 180, basis: "once", cat: "setup" },
    ),
    block(
      "11:30",
      "Light the fire",
      "Three bags of coals and the firelighters nobody remembers until the second bag is wet. It wants an hour and a half before the meat goes on, which is what puts this at half eleven rather than at one o'clock — and a second, smaller fire if the veggie grill is going. Nothing here is bought per person: a bag of coals is a bag of coals, which is what \"once\" means.",
      "food",
      { cost: 345, basis: "once", cat: "fire" },
    ),
    block(
      "13:00",
      "Everybody arrives",
      "The time on the message. Somebody on the gate is a real help at fifty people — and the people who said they were vegetarian put their name down at the same time rather than at the last minute.",
      "activity",
    ),
    block(
      "13:30",
      "Eat",
      "The main shop. 12kg of meat for fifty people, which is about 240g each and what a butcher will ask for when you say fifty — steak and chops as well as the wors, which is what makes it R280 a kilogram. Bought as one order and divided between the people paying.",
      "food",
      { cost: 3360, basis: "once", cat: "food" },
    ),
    block(
      "13:35",
      "The rolls, the salads and the ice",
      "Sixty rolls — more than one each, because they go — two big potato salads, a green salad and a coleslaw, and 12kg of ice, bought the morning of because ice bought the day before is water by lunchtime. One order, divided between the people paying.",
      "food",
      { cost: 1210, basis: "once", cat: "food" },
    ),
    block(
      "13:40",
      "Drinks",
      "R150 a head into the kitty for the people who are drinking, which is how a family runs this rather than one person buying fifty people's cold drinks. Counted per head on purpose — this is the one line that is not one order — and whoever is bringing their own comes off it.",
      "food",
      // "each" written down rather than left off: an absent basis already means each, and the point of
      // this line is that it is the ONE per-head thing on a day of single orders.
      { cost: 150, basis: "each", cat: "food" },
    ),
    block(
      "13:45",
      "The veggie grill",
      "A second, smaller grill so the vegetarian food is not cooked on the same grid as the meat. Borrowed from the people two streets over, back with them on the Tuesday — which is the kind of thing that is only ever in somebody's head. The ice boxes are borrowed too, and they go back the same trip.",
      "food",
      // Borrowed, so unpriced on purpose: a figure here would be a price nobody is paying. Write one
      // on it if it turns out to be hired rather than lent. The ice itself is bought, and is priced
      // on the shopping block above. The boxes it sits in are borrowed, and have a day to go back.
      { cat: "food" },
    ),
    block(
      "14:00",
      "The vegetarian food",
      "Two trays: mushrooms, peppers and halloumi on sticks, and a big bean dish that everybody who said they were vegetarian will actually eat. Counted per head, because the number of people who said nothing is a number nobody knows. This is the line a host is most likely to under-buy.",
      "food",
      { cost: 60, basis: "each", cat: "food" },
    ),
    block(
      "15:00",
      "The cake",
      "Somebody is bringing it, so there is no price on it: it is the one thing a template cannot guess at. If it is being bought rather than made, this is where the price goes.",
      "food",
      { cat: "food" },
    ),
    block(
      "17:00",
      "Clear up",
      "The coals go into the bin when they are cold, the food comes in, the tables are wiped and stacked, and everything borrowed is counted back in. Fifty people's worth of clearing up is an hour for four people and three hours for one.",
      "rest",
      { cat: "setup" },
    ),
    block(
      "18:30",
      "Take back what was borrowed",
      "The tables and chairs back to the hall before it is locked, the ice boxes back to whoever lent them, and the grill back on Tuesday. Nothing here can be left in the boot for a week, which is why it is on the day rather than in somebody's head.",
      "transport",
      { cat: "setup" },
    ),
  ],
});

export function bbqPlan(input: BbqSeedInput): TripPack {
  const [year, month, day] = input.date.split("-").map(Number);
  const c = currencyFor(input.currency);

  // Where it is, which a template cannot know. "Our place" names the answer a family gives rather
  // than pretending to know which house — the same bargain the party's "The venue" makes.
  const place = "Our place";

  // WHO the money divides between: whoever is paying for the meat. Fifty people coming and five families
  // paying is an ordinary BBQ, and the guest list — the fifty — is a different list that the create
  // form's number does not fill in.
  const roster = namedSlots(Math.max(1, input.headcount));

  const pack: TripPack = {
    slug: "bbq",
    name: input.name,
    // The event's own numbers; the adapter replaces these from the row it came from.
    year,
    startMonth: month,
    startDay: day,
    // Written down rather than derived, so every id is a stable handle for a link, a role and a block's
    // who's-in from the first screen. See namedSlots().
    participants: roster,
    rosterModel: "sets-v1",
    party: { participantIds: roster.map((person) => person.id) },
    friends: Math.max(1, Math.max(1, input.headcount) - 1),
    you: 1,
    currency: { code: c.code, symbol: c.symbol, name: c.name },

    // What this is called: a braai in this app's voice, not a trip. The same word as BBQ.word in
    // module.ts, which is what a pack written before this existed is read with — see packFor().
    copy: { words: { thing: "braai" } },

    days: [BBQ_DAY(place)],

    budget: {
      // A target is a decision rather than a default, so nothing is set here — the same answer the
      // party's template gives.
      targetPerPerson: 0,
      bufferPerDay: 0,
      categories: [
        // Three arguments, and none of them is a flight or a bed: the shopping, the fire itself
        // (which is a real line at fifty people — coals are not cheap), and everything that has to be
        // fetched, hired or taken back.
        { id: "food", label: "Food & drink", color: "#d9a441" },
        { id: "fire", label: "The fire", color: "#e2603f" },
        { id: "setup", label: "Tables, plates and taking things back", color: "#17756b" },
      ],
    },

    // The three orders that have a date against them, which is what makes a list of errands a plan:
    // the meat wants ordering on the Wednesday, the ice is a Friday-morning job, and the cake is the
    // one thing that is somebody else's to remember.
    bookings: [
      {
        what: "The meat",
        when: "Two days before, on the Wednesday",
        done: false,
        note: "12kg for fifty, ordered from the butcher rather than bought off the shelf. Ask for it in one piece and cut it yourself, or pay for the cutting.",
      },
      {
        what: "The ice",
        when: "The morning of",
        done: false,
        note: "12kg, and a box to keep it in. Ice bought the day before is water by lunchtime.",
      },
      {
        what: "The cake",
        when: "Whenever whoever is bringing it says",
        done: false,
        note: "Not priced here on purpose. It is one line, and it is somebody else's to be asked about.",
      },
      {
        what: "The tables, chairs and the grill",
        when: "Two days before, so there is time to ask somebody else",
        done: false,
        note: "All borrowed, and every one of them has a day it has to go back. Write the day on the block so it is not just in somebody's head.",
      },
    ],

    // The areas a BBQ has, and nobody on any of them. A gap is a real answer, and the thirteen the
    // app knows about are the whole of what this page can say before a family fills them in.
    roles: emptyRoles(),

    // The guest list, empty, and deliberately so: it belongs to the BBQ rather than to the template.
    guests: [],

    // No packing, no links and no weather. A BBQ has no packing list — the module does not declare the
    // page — and the other two are things only a place can answer. The weather is one of the AREAS
    // above, because on the day it is somebody's job to watch the sky, not a page of forecast.
  };

  // BLANK IS THE AFTERNOON, AND NOTHING IN IT. The shopping, the fire going on an hour and a half
  // before anybody eats, the borrowed chairs with a day to go back — that is a good afternoon to be
  // shown and a bad one to have to clear out of the way before you can start.
  if (input.blank) {
    return { ...pack, days: blankDays(1), bookings: [], roles: emptyRoles(), guests: [] };
  }

  return pack;
}
