import { currencyFor } from "@/lib/currencies";
import { blankDays } from "@/lib/planner/blank";
import { slotForTime } from "@/lib/planner/blocks";
import type { TripDay, TripPack, TripParticipant } from "@/lib/planner/types";

// The hosting template — what a new "friend comes to stay" starts life as.
//
// SEVEN DAYS, and that is the one place this seed is unlike the other three. A party is a day and a
// trip is however long the form said; a visit is a week, so the module declares `defaultDays: 7` and
// the event is created a week long rather than one day with six to add by hand. Everything after
// that is the engine: the person adds a day, moves one, or shortens it, and the days page re-fits it.
//
// THE SHAPE OF A WEEK, not a week: arrival, the day the city is for, a day out of town, one day with
// nothing in it, the dinner you cook, the last full day, and the morning they leave. Which day is
// which depends on how long they stay, so the middles are dealt out of a pool rather than fixed to a
// day number — a four-day visit gets the city and the dinner, not a house with nothing in it.
//
// TWO PEOPLE ON THE ROSTER, NAMED AS SLOTS. "You" and "Your guest" are prompts to be renamed, in the
// same bargain as travel's "First base" and the party's "The venue". They are on the roster rather
// than in the guest list because of what the roster unlocks: a person on it gets a link, with no
// account, to see the week and say what they are in for — which for a visit is the whole point.
//
// THE MONEY IS THE ONE THING WORTH SAYING OUT LOUD. On a trip the figures divide between everybody,
// and that is right. Here you are paying for most of it, and the engine still divides. So the honest
// number for a host is the GROUP TOTAL, and the per-person figure is what it would cost each if you
// split it — which is why this pack's own copy says so in the two places a person reads a total. It
// is not a second money model; it is the same arithmetic with the right sentence in front of it.

export interface HostingSeedInput {
  name: string;
  /** First day, YYYY-MM-DD. */
  date: string;
  /** How many days they stay. A visit is a week; the module says so when it creates the event. */
  days: number;
  headcount: number;
  /** Leave the plan empty: the week, and nothing in it. See EventSeedInput.blank. */
  blank?: boolean;
  currency: string;
}

type Kind = "activity" | "food" | "transport" | "rest";

/** A block on a day: when, what, the sentence that says what it means, and what kind of thing it is. */
function block(
  time: string,
  label: string,
  detail: string,
  kind: Kind,
  extra: { cost?: number; basis?: "each" | "once"; cat?: string } = {},
) {
  // The row comes from the time, written down rather than inferred, exactly as the party's seed does:
  // the board draws rows by slot, and a block with a time and no slot would sit in Anytime while
  // saying 09:00. slotForTime() is the same function the board uses when a time is typed by hand.
  return { time, slot: slotForTime(time) ?? undefined, label, detail, cost: extra.cost ?? 0, kind, ...extra };
}

// A weekday in somebody else's city, which the template cannot know. "Your city" names the decision
// rather than pretending to know it, and it is the first field somebody overwrites.
const CITY = "Your city";

/** The day they land. Nothing ambitious, on purpose. */
const arrival = (): TripDay => ({
  city: CITY,
  title: "They arrive",
  tags: ["Arrival"],
  note: "Nothing ambitious on the first day on purpose. They have been travelling and you have been cleaning, and both of you are worse company than you will be tomorrow.",
  items: [
    block(
      "09:00",
      "The spare room, final check",
      "Fresh sheets, a towel, somewhere to put a case that is not the middle of the floor, and the wifi written down. Do it the night before if you can \u2014 the morning is when you will remember something else.",
      "rest",
    ),
    block(
      "14:30",
      "Meet them at the station",
      "Airport, station, or the end of the road. Check the arrival time the night before rather than trusting a message from last week.",
      "transport",
      { cost: 35, basis: "once", cat: "travel" },
    ),
    block(
      "15:30",
      "Home, bag down, first cup of tea",
      "The part that makes it a visit rather than a meeting. Sit down for twenty minutes before anything gets planned.",
      "rest",
    ),
    block(
      "17:00",
      "The first walk",
      "The short loop from your door that explains why you live here. Nothing on it needs booking, and after a day of travelling that is the whole point.",
      "activity",
    ),
    block(
      "19:30",
      "Dinner somewhere near home",
      "The place you would go on a Tuesday, not the one you take people to when you are trying to impress them. They will be tired, and it is easier to talk in.",
      "food",
    ),
    block("21:30", "An early night", "Say it out loud, so nobody feels rude for going to bed.", "rest"),
  ],
});

/** The day the city is actually for. */
const theCity = (): TripDay => ({
  city: CITY,
  title: "The city they came for",
  tags: ["The main event"],
  note: "The one day worth getting right. Everything here is bookable, and the two that are usually worth booking are the thing you came to see and the table you eat at.",
  items: [
    block("08:30", "Breakfast at home", "Nothing heroic. Coffee, bread, and whatever is in the fridge.", "food"),
    block(
      "10:00",
      "The thing everybody comes to see",
      "Whatever your city is known for, done properly rather than from a bus. Go early: the first hour is worth two later ones.",
      "activity",
      { cost: 20, cat: "out" },
    ),
    block(
      "13:00",
      "Lunch away from the square",
      "Every city has one row of restaurants with the menu in six languages. Walk two streets further.",
      "food",
      { cost: 18, cat: "food" },
    ),
    block("15:00", "The view", "Every city has one, and it is usually free.", "activity"),
    block("17:00", "Sit down properly", "Feet up, a coffee or a beer, and no plan for an hour.", "food"),
    block(
      "20:00",
      "Dinner out",
      "The meal they will talk about on the way home. Book it if you can, and book it for the second night rather than the first.",
      "food",
    ),
  ],
});

/** Out of town for the day, and back for the night. */
const outOfTown = (): TripDay => ({
  // The CITY stays home, and that is not a detail. A day's city is where the day is and where the
  // night is, and the overview draws a route from it — so naming the day trip's destination here put
  // "one night" against a place nobody sleeps, which is the plan telling a small lie about somebody's
  // week. The destination belongs in the title and the blocks.
  city: CITY,
  title: "Out of town",
  tags: ["Day trip"],
  note: "Pick somewhere an hour away rather than three: the day is better for arriving before lunch, and the journey back is not a shift. You are sleeping at home tonight, which is the whole advantage of a visit over a trip.",
  items: [
    block(
      "08:30",
      "The train out",
      "Buy the return in the morning. It is cheaper, and it means nobody is queueing at a machine at ten at night.",
      "transport",
      { cost: 24, basis: "once", cat: "travel" },
    ),
    block(
      "10:30",
      "Whatever is there",
      "The thing the place is known for, or a walk if it is not known for anything. Both are worth the trip.",
      "activity",
      { cost: 15, cat: "out" },
    ),
    block("13:00", "Lunch", "Somewhere with a queue of people who live there.", "food"),
    block("16:00", "One last look, then the train", "Leave before the rush. The last hour of a day out is never the best one.", "transport"),
    block("19:30", "Something easy at home", "Nobody wants to cook after a day out. This is what the freezer is for.", "food"),
  ],
});

/** The day with nothing in it, which a week needs. */
const nothingDay = (): TripDay => ({
  city: CITY,
  title: "A day with nothing in it",
  tags: ["Slow day"],
  note: "A week with somebody in it needs one of these. Two people who have done something every day for four days stop being good company, and this is cheaper than the argument.",
  items: [
    block("09:30", "Slow breakfast", "No time on it for a reason. This is the day that starts when it starts.", "food"),
    block("11:00", "Laundry, and the flat put back", "The visit has a middle and the middle needs tidying. Nobody minds helping.", "rest"),
    block("13:00", "The bakery, the park, a bench", "Somewhere within walking distance. Nothing booked, nothing planned.", "activity"),
    block("16:00", "The sofa, the book, the rain", "Whatever the weather is doing, this is the plan.", "rest"),
    block("19:00", "Whatever is in the fridge", "Not a meal, a clear-out. This is the day the leftovers go.", "food"),
  ],
});

/** The night you cook. */
const dinnerDay = (): TripDay => ({
  city: CITY,
  title: "The dinner you cook",
  tags: ["At home"],
  note: "The evening they will remember is usually this one, not the restaurant. It also costs a fraction of it.",
  items: [
    block(
      "10:00",
      "The shop",
      "The market if there is one, and enough for the next morning too. One trip rather than three.",
      "food",
      { cost: 45, basis: "once", cat: "food" },
    ),
    block("12:00", "Prep, with the radio on", "The bit that is actually nice, if nobody is in a hurry.", "food"),
    block("17:00", "The table", "Real plates, a candle, and the chairs nobody usually uses.", "rest"),
    block("19:30", "Dinner", "Late enough that the afternoon has finished, early enough that nobody is drinking on an empty stomach.", "food"),
    block("22:00", "The washing up, together", "It takes half as long with two, and it is the last thing you will both remember doing.", "rest"),
  ],
});

/** The last full day. */
const lastFullDay = (): TripDay => ({
  city: CITY,
  title: "Their last full day",
  tags: ["Last day"],
  note: "Some of it is admin \u2014 presents, packing \u2014 and that is fine. Put the good part in the evening.",
  items: [
    block("10:00", "Presents for the people at home", "The one shop they have been saving for. Leave room in the case; there never is.", "activity"),
    block("13:00", "The favourite place again", "Something from earlier in the week, done without a camera this time.", "food"),
    block("16:00", "Packing", "Before dinner rather than after it, so the last evening is not spent looking for a charger.", "rest"),
    block(
      "19:30",
      "The last dinner",
      "Out, and booked. The one meal where it is worth ordering the thing you would not normally.",
      "food",
      { cost: 60, basis: "once", cat: "food" },
    ),
  ],
});

/** The morning they leave. */
const departure = (): TripDay => ({
  city: CITY,
  title: "They go",
  tags: ["Departure"],
  note: "The flat will feel enormous. That is the sign it was a good week.",
  items: [
    block("07:30", "Breakfast, and the bag by the door", "The last thing, and the only thing. Everything else waits.", "food"),
    block(
      "09:00",
      "The ride back",
      "Same as the arrival, in reverse. Check the time against the traffic rather than the timetable.",
      "transport",
      { cost: 35, basis: "once", cat: "travel" },
    ),
    block("10:30", "Strip the bed", "Do it now. It is five minutes today and an hour next weekend.", "rest"),
    block("11:00", "The bits they left", "There are always bits. Put them somewhere you will see them rather than somewhere tidy.", "rest"),
  ],
});

/**
 * The middles, in the order a week is best spent.
 *
 * Dealt out by how long the visit is: a three-day stay gets the city and nothing else. Which is the
 * same reasoning as the party's one day — the template must not open with a shape the visit cannot
 * hold.
 */
const MIDDLES = [theCity, outOfTown, nothingDay, dinnerDay, lastFullDay];

export function hostingPlan(input: HostingSeedInput): TripPack {
  const [year, month, day] = input.date.split("-").map(Number);
  const c = currencyFor(input.currency);
  const length = Math.max(1, Math.floor(input.days || 1));

  // Arrival and departure are the two days a visit always has, so they are its ends rather than
  // entries in the pool. A one-day visit is the arrival and nothing else.
  //
  // The middles are DEALT AROUND rather than sliced: a ten-day stay used to come out seven days long,
  // because the pool ran out and nothing said so — an event whose dates and whose plan disagreed, which
  // is the exact failure the create form now asks for a last day to avoid.
  const middles = Array.from({ length: Math.max(0, length - 2) }, (_, i) => MIDDLES[i % MIDDLES.length]());
  const days = length === 1 ? [arrival()] : [arrival(), ...middles, departure()];

  // Who is on the roster. The host, the guest, and however many more the form said. One guest is the
  // floor rather than the form's zero: hosting with nobody to host is not a thing, and a plan with a
  // roster of one cannot give anybody a link.
  const total = Math.max(2, Math.floor(input.headcount) || 2);
  const people: TripParticipant[] = [
    { id: "person-you", name: "You" },
    { id: "person-guest", name: "Your guest" },
    ...Array.from({ length: total - 2 }, (_, i) => ({
      id: `person-${i + 3}`,
      name: `Person ${i + 3}`,
    })),
  ];
  const ids = people.map((person) => person.id);

  const pack: TripPack = {
    slug: "hosting",
    name: input.name,
    // The event's own numbers; the adapter replaces these from the row it came from.
    year,
    startMonth: month,
    startDay: day,

    // Written out rather than left to friends/you, so the plan opens with two names rather than with
    // "Person 2". Every one of them is a slot: the editor renames them, and the ids do not move when
    // somebody does.
    participants: people,
    rosterModel: "sets-v1",
    party: { participantIds: ids },
    you: 1,
    friends: people.length - 1,

    currency: { code: c.code, symbol: c.symbol, name: c.name },

    days,

    budget: {
      // A target is a decision rather than a default. The buffer is the one number a hosting week
      // probably wants and the template cannot guess: it is on the money page, one field.
      targetPerPerson: 0,
      bufferPerDay: 0,
      categories: [
        // Four, and none of them a flight or a room: the guest is sleeping in your spare room and
        // the travelling is a taxi and a train. A category nobody can spend in is a heading waiting
        // to be empty.
        { id: "food", label: "Food & drink", color: "#d9a441" },
        { id: "out", label: "Out & about", color: "#e2603f" },
        { id: "house", label: "The house", color: "#17756b" },
        { id: "travel", label: "Getting about", color: "#5b7fa6" },
      ],
    },

    // Three, in the order they have to happen: somewhere to sleep, the one thing that sells out, and
    // the fridge. The last is the one people leave until the morning.
    bookings: [
      {
        what: "The spare room",
        when: "A week before",
        done: false,
        note: "Sheets, a towel, somewhere to put a case, and a key that works. The rest of the room can stay yours.",
      },
      {
        what: "The one thing worth booking",
        when: "Two or three weeks before",
        done: false,
        note: "Whatever your city sells out of. Two tickets, one date, booked early enough to pick the time.",
      },
      {
        what: "The fridge",
        when: "The day before",
        done: false,
        note: "Breakfast for the first morning, coffee, and whatever they do not eat. The late arrival is where this pays for itself.",
      },
    ],

    // The packing list, and the module's own twist on it: half of this is the house rather than a
    // bag, and the third category is what to TELL them to bring rather than what you take. Same
    // list, same ticks, somebody else's packing.
    packing: [
      {
        category: "The spare room",
        items: [
          { text: "Fresh sheets, and a towel that is not the one you use" },
          { text: "A spare key, and how the front door works" },
          { text: "Somewhere to put a case so the room is still a room" },
          { text: "The wifi password, written down" },
        ],
      },
      {
        category: "The kitchen",
        items: [
          { text: "Coffee, and breakfast for the first morning" },
          { text: "Whatever they do not eat" },
          { text: "Something in the freezer for a late arrival" },
          { text: "Milk. There is never milk." },
        ],
      },
      {
        category: "What to tell them to pack",
        items: [
          { text: "Shoes for walking, because the city is a walking city" },
          { text: "A coat, whatever the forecast says" },
          { text: "Their own toiletries, so nobody is hunting for a spare" },
          { text: "Room in the case for what they take home" },
        ],
      },
    ],

    // The words, where they differ from a trip's. Every other string is the engine's default and
    // reads correctly here; these are the ones that would have said "trip".
    copy: {
      // The one word the money page drops into its own sentences: "whole visit", not "whole trip". The
      // same word as HOSTING.word in module.ts, which is what a pack written before this existed is read
      // with — see packFor().
      words: { thing: "visit" },
      overview: {
        eyebrow: "A week at home",
        lede: "{days} {daysWord}. Costs are per person; the total is what the week costs you.",
        summaryTitle: "The shape of the week",
      },
      cost: {
        title: "What it costs",
        // The sentence that makes the per-person figure honest on an event one person is paying for.
        desc: "Per person, with anything shared divided first. The group total is what you will actually spend.",
      },
      route: {
        title: "Where you are",
        // Travel's line is "where you sleep, and for how long", which is a hotel question. Here the
        // answer is the spare room for every night of it, and saying so is cheaper than a section
        // about beds.
        desc: "The week, by where it happens. Nobody is paying for a bed this time.",
      },
      peek: { title: "The first days", desc: "A taste of the week.", count: 3 },
      itinerary: { title: "The week, day by day", lede: "Times are suggestions, not a timetable." },
      packing: {
        bookingsTitle: "Before they arrive",
        bookingsDesc: "The three things that have to happen, in the order they run out of time.",
        listTitle: "Getting ready",
        listDesc: "The house, the kitchen, and what to tell them to bring.",
      },
    },

    // No guest list. There is one visitor, they are on the roster, and they get a link rather than an
    // invitation — the list is for events where somebody is deciding whether to come.
    guests: [],
  };

  // BLANK IS THE WEEK, AND NOTHING IN IT. The arrival, the dinner you cook, the morning they go — a
  // good week to be shown, and somebody else's week to have to delete. The roster and the money's
  // categories stay: those are the type's shape rather than its content.
  if (input.blank) {
    return { ...pack, days: blankDays(length), bookings: [], packing: [] };
  }

  return pack;
}
