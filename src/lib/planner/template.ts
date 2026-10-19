import { currencyFor } from "@/lib/currencies";
import { blankDays } from "./blank";
import type { TripPack, TripDay, TripItem } from "./types";

// The travel template — what a new travel event starts life as.
//
// Lisbon & Porto is the model, and this is its *shape* rather than its content: the same six budget
// categories, the same kinds of day, the same packing categories, the same voice. None of Portugal
// is in here, and neither is anybody's phone number.
//
// It is a function of the length rather than a fixed ten days, because a fixed plan cannot serve a
// single-day event and a single day is the floor this app is built on (n = 0). Ask for one day and
// you get one day. Ask for ten and you get the arrival, eight days of the things days are made of,
// and a last morning — which is what the Lisbon plan is, with the names taken out.
//
// Every cost is zero. A template cannot know what anything costs in a currency it has not been told,
// so it does not pretend: it lays out what has to be decided and leaves the money to the person who
// knows. The same goes for where you sleep, so the days carry no lodging at all.

export interface TravelSeedInput {
  name: string;
  /** First day, YYYY-MM-DD. */
  date: string;
  /** How many days it runs, inclusive of both ends. 1 or more. */
  days: number;
  headcount: number;
  currency: string;
  /** Leave the plan empty: the days, and nothing in them. See EventSeedInput.blank. */
  blank?: boolean;
}

/** One kind of day. The middle of a trip is these, in rotation. */
function item(time: string, label: string, detail: string, kind: TripItem["kind"]): TripItem {
  return { time, label, detail, cost: 0, kind };
}

/** Where the day is. Two bases once a trip is long enough to move between them. */
const FIRST = "First base";
const SECOND = "Second base";

const ARRIVAL: TripDay = {
  city: FIRST,
  title: "Arrive",
  tags: ["Arrival", "Slow start"],
  note: "Nothing ambitious today on purpose. Jet lag plus over-scheduling is how trips get ruined on day one.",
  items: [
    item("11:00", "Get there", "The flight, the train, the drive. Keep the booking to hand.", "transport"),
    item("13:00", "To where you are staying", "How you get from the station or the airport, and roughly what it costs.", "transport"),
    item("14:00", "Check in and drop the bags", "If the room is not ready, ask them to hold the bags — they almost always will.", "rest"),
    item("15:00", "First meal nearby", "Somewhere within walking distance. Nobody wants a project on the first afternoon.", "food"),
    item("17:00", "An easy wander", "No map, no plan. This is how you find the place you will come back to.", "activity"),
    item("20:30", "Early night", "The first day is for arriving, not for spending.", "rest"),
  ],
};

const FIRST_FULL_DAY: TripDay = {
  city: FIRST,
  title: "The thing you came for",
  tags: ["The main event"],
  note: "Whatever this trip is actually about goes here, and it goes early in the trip — the later it is, the more chance something eats it.",
  items: [
    item("08:30", "Breakfast", "Near where you are staying. Ask them where they would go.", "food"),
    item("10:00", "The thing you came for", "Book it in advance if it takes bookings. Say what it costs.", "activity"),
    item("13:00", "Lunch", "Close to the morning, so the afternoon is not spent travelling to it.", "food"),
    item("15:00", "The second thing", "The museum, the walk, the beach. One thing, not three.", "activity"),
    item("18:30", "Sunset, or the view", "Every place has one. Find out where it is before you go.", "activity"),
    item("20:30", "Dinner", "Booked if it needs booking. Otherwise somewhere you walked past earlier.", "food"),
  ],
};

const SLOWER_DAY: TripDay = {
  city: FIRST,
  title: "A slower day",
  tags: ["Rest"],
  note: "Deliberately empty. Every trip that ran somebody into the ground had one of these pencilled in and then filled.",
  items: [
    item("10:00", "A late start", "No alarm.", "rest"),
    item("11:30", "Something close by", "The market, the park, the second-hand shops.", "activity"),
    item("14:00", "A long lunch", "The kind that takes two hours and is the best part of the trip.", "food"),
    item("17:00", "Nothing in particular", "This is the point of the day.", "rest"),
  ],
};

const OUT_OF_TOWN: TripDay = {
  city: FIRST,
  title: "Out of town",
  tags: ["Day trip"],
  note: "One day out and back. Check the last transport home before you leave — that is the mistake everybody makes once.",
  items: [
    item("08:00", "The early one out", "The first train or bus is emptier and gives you the whole day.", "transport"),
    item("10:00", "The place itself", "The reason you are going. Timed entry sells out — book it the week before.", "activity"),
    item("13:00", "Lunch there, not here", "Somewhere local, on the way between the two things.", "food"),
    item("15:30", "The second stop", "Or nothing. One place done properly beats two done badly.", "activity"),
    item("18:00", "Back before dark", "Or plan the last transport and have dinner where you land.", "transport"),
  ],
};

const MOVE_ON: TripDay = {
  city: FIRST,
  title: "Move on",
  tags: ["Travel day"],
  note: "One travel day costs a whole day. Pack the night before, and keep the tickets where you can reach them.",
  items: [
    item("08:00", "Pack and check out", "Leave the bag at the desk if the next place will not take you yet.", "rest"),
    item("10:00", "Travel to the next place", "Booked. The cheap fares go first, and they go weeks out.", "transport"),
    item("14:00", "Arrive and drop the bags", "The same routine as day one, with less patience for it.", "rest"),
    item("16:00", "Get your bearings", "A walk in the new place, ending somewhere you can eat.", "activity"),
    item("20:00", "Dinner near the new base", "Not the famous one. Not on the first night.", "food"),
  ],
};

const LAST_DAY: TripDay = {
  city: SECOND,
  title: "The last morning",
  tags: ["Departure"],
  note: "Nothing on the last morning except leaving. Anything you put here, you will do in a hurry.",
  items: [
    item("09:00", "Breakfast and pack", "Check the room for chargers. It is always a charger.", "rest"),
    item("11:00", "Check out", "Ask whether they will hold the bags, if the journey is later.", "rest"),
    item("12:30", "One last short walk", "Somewhere within twenty minutes of the bags.", "activity"),
    item("15:00", "Home", "The flight, the train, the drive. Leave more time than you think.", "transport"),
  ],
};

const ONE_DAY: TripDay = {
  city: FIRST,
  title: "The day itself",
  tags: ["One day"],
  note: "One day means no travel and no bags: everything happens between arriving and the last person leaving.",
  items: [
    item("09:00", "Set up", "Whatever has to be ready before anybody arrives.", "rest"),
    item("11:00", "The thing you came for", "The reason for the day, and the part that gets the best hours.", "activity"),
    item("13:30", "Eat", "Sit down, all together. It is the part people remember.", "food"),
    item("16:00", "The rest of it", "The second thing, or nothing. Leave room for it to run long.", "activity"),
    item("19:00", "Clear up", "Somebody has to, and it is not the same somebody who did the morning.", "rest"),
  ],
};

/** The middle days, in the order they are used. */
const MIDDLE_ROTATION: TripDay[] = [FIRST_FULL_DAY, SLOWER_DAY, FIRST_FULL_DAY, OUT_OF_TOWN];

/** Every day carries its own copy, because these are templates and they get edited. */
function place(day: TripDay, city: string, note?: string): TripDay {
  return { ...day, city, items: (day.items ?? []).map((i) => ({ ...i })), note: note ?? day.note };
}

/**
 * A trip of this many days.
 *
 *   n = 1        the day itself — no travel, no bags
 *   n = 2        arrive, then the last morning
 *   n >= 3       arrive, the middle, the last morning
 *   n >= 6       a move-on day in the middle, and the second half happens somewhere else
 */
export function travelPlan(input: TravelSeedInput): TripPack {
  const days = Math.max(1, Math.floor(input.days));

  // BLANK IS THE DAYS AND NOTHING ELSE. The skeleton below is the right answer for somebody who wants
  // to be shown what a trip looks like; somebody who knows their own weekend should not have to delete
  // a stranger's. The budget categories stay — they are the type's vocabulary for money rather than
  // content — and the booking and packing lists do not, because those are advice.
  if (input.blank) {
    const pack = skeleton(input, blankDays(days));
    return { ...pack, bookings: [], packing: [] };
  }

  if (days === 1) {
    return skeleton(input, [place(ONE_DAY, FIRST)]);
  }

  if (days === 2) {
    return skeleton(input, [place(ARRIVAL, FIRST), place(LAST_DAY, FIRST)]);
  }

  const middleCount = days - 2;
  const moves = days >= 6;
  // Where the move happens: the middle of the middle. A trip of six moves on day 3.
  const moveAt = Math.floor(middleCount / 2);

  const middle: TripDay[] = [];
  for (let i = 0; i < middleCount; i++) {
    if (moves && i === moveAt) {
      middle.push(place(MOVE_ON, FIRST));
      continue;
    }
    const shape = MIDDLE_ROTATION[Math.max(0, i - (moves && i > moveAt ? 1 : 0)) % MIDDLE_ROTATION.length];
    middle.push(place(shape, moves && i > moveAt ? SECOND : FIRST));
  }

  return skeleton(input, [
    place(ARRIVAL, FIRST),
    ...middle,
    place(LAST_DAY, moves ? SECOND : FIRST),
  ]);
}

/** The parts of a trip that are the same however long it is. */
function skeleton(input: TravelSeedInput, days: TripDay[]): TripPack {
  const [year, month, day] = input.date.split("-").map(Number);
  const people = Math.max(1, input.headcount || 1);
  const c = currencyFor(input.currency);

  return {
    slug: "travel",
    name: input.name,
    // The event's own numbers; the adapter replaces these from the row it came from.
    year,
    startMonth: month,
    startDay: day,
    friends: Math.max(1, people - 1),
    you: 1,
    currency: { code: c.code, symbol: c.symbol, name: c.name },

    days,

    budget: {
      // Six categories, because a trip's money is six different arguments. `targetPerPerson` is left
      // at nothing: a target is a decision, not a default.
      targetPerPerson: 0,
      flightsPerPerson: 0,
      // No buffer by default. A per-day pad in a currency nobody has named yet would be a wrong
      // number that looks like a right one.
      bufferPerDay: 0,
      categories: [
        { id: "flights", label: "Flights and getting there", color: "#12212e", source: "flights" },
        { id: "stay", label: "Accommodation", color: "#17756b", source: "lodging" },
        { id: "food", label: "Food & drink", color: "#d9a441" },
        { id: "activity", label: "Activities", color: "#e2603f" },
        { id: "transport", label: "Transport", color: "#5b7fa6" },
        { id: "buffer", label: "Buffer", color: "#8ea1b1", source: "buffer" },
      ],
    },

    // The order is the order you think of them in, and it is the order the page lists them in.
    bookings: [
      { what: "Getting there", when: "As soon as the dates are fixed", done: false, note: "Flights or trains. The cheap fares go first and they go weeks out." },
      { what: "Somewhere to sleep", when: "As soon as the dates are fixed", done: false, note: "Free cancellation costs nothing and buys you the option to change your mind." },
      { what: "Travel between the places", when: "About 60 days before", done: false, note: "Where it can be booked, it can also sell out." },
      { what: "The things that sell out", when: "About 3 weeks before", done: false, note: "Timed entry, small tours, the restaurant everybody wants." },
      { what: "Travel insurance", when: "Before you go", done: false, note: "Check it actually covers trip interruption, not just the suitcase." },
    ],

    packing: [
      {
        category: "Documents & money",
        items: [
          { text: "Passport, checked for the six-month rule", owner: "all" },
          { text: "Printouts of the bookings, in case the phone dies", owner: "you" },
          { text: "Insurance policy number", owner: "you" },
          { text: "Two bank cards, kept in different bags", owner: "all" },
          { text: "Some cash — small places are cash-first", owner: "all" },
          { text: "Driving licence, as photo ID backup", owner: "you" },
          { text: "A photocopy of the passport, stored separately", owner: "shared" },
        ],
      },
      {
        category: "Clothes",
        items: [
          { text: "A rain shell — check what the month usually does", owner: "all" },
          { text: "Shoes already broken in", owner: "all" },
          { text: "Shoes with grip, if there is any walking on wet ground", owner: "all" },
          { text: "One smarter outfit, for the one evening that wants it", owner: "you" },
          { text: "Layers — the evenings are colder than the afternoons", owner: "all" },
          { text: "Swimsuit, if there is any chance of it", owner: "all" },
          { text: "Sunhat and sunglasses", owner: "all" },
          { text: "Socks and underwear for every day, or a plan to wash", owner: "all" },
        ],
      },
      {
        category: "Toiletries & health",
        items: [
          { text: "Sunscreen", owner: "shared" },
          { text: "Painkillers — somebody will need them", owner: "shared" },
          { text: "Blister plasters", owner: "shared" },
          { text: "Anything for motion sickness, if the road is winding", owner: "shared" },
          { text: "Prescription medication, in its original packaging", owner: "all" },
          { text: "Liquids in a clear one-litre bag, for the cabin", owner: "all" },
        ],
      },
      {
        category: "Tech",
        items: [
          { text: "Plug adapter — check the country's type and voltage", owner: "shared" },
          { text: "Power bank", owner: "all" },
          { text: "Charging cables, and one spare", owner: "all" },
          { text: "Headphones, for however long the journey is", owner: "all" },
          { text: "Camera, and a spare memory card", owner: "you" },
          { text: "Offline maps downloaded before you go", owner: "all" },
        ],
      },
      {
        category: "Trip-specific",
        items: [
          { text: "Reusable water bottle", owner: "all" },
          { text: "A foldable bag for whatever you buy", owner: "shared" },
          { text: "Something to wrap bottles in, if you are bringing any back", owner: "shared" },
          { text: "A padlock, if you are staying anywhere with lockers", owner: "shared" },
          { text: "Something to read for the long leg", owner: "you" },
        ],
      },
    ],

    // Links and weather are the two things a template genuinely cannot know: a url and a forecast
    // are about a place. Both sections hide themselves while they are empty.
    links: [],
    weather: [],

    // No people and no emergency contacts, deliberately. A template is copied into everybody's
    // event, and those two blocks are the only ones that belong to somebody.
  };
}
