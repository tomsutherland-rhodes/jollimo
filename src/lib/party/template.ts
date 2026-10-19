import { currencyFor } from "@/lib/currencies";
import { blankDays } from "@/lib/planner/blank";
import { slotForTime } from "@/lib/planner/blocks";
import { namedSlots } from "@/lib/planner/sets";
import type { TripPack } from "@/lib/planner/types";

// The party template — what a new party starts life as.
//
// ONE DAY, because a party is a day. That is not a limitation of the engine: the day editor adds a
// day and the event's dates follow it, so a party that turns into a weekend does that in one press.
// What the template must not do is open with three days of nothing, which is what a holiday's shape
// would give somebody who asked for a party.
//
// This is a party's SHAPE rather than a party: the same decisions every host makes — somewhere to
// hold it, food, drink, a cake, music — in the order the day happens in, and none of anybody's
// actual evening. The words are prompts to be overwritten, not a plan anybody is meant to keep.
//
// Two blocks carry a price and the rest do not. That is the seed being honest rather than clever: a
// template cannot know what a caterer costs in a currency it has not been told, and an unpriced
// block is a better starting point than a wrong number that looks like a right one. What the two
// prices buy is the ordinary case working straight away — a caterer who quotes per head is one
// number in, and the money page has something on it before anybody has edited anything.
//
// NOTHING ABOUT GUESTS IS IN HERE, and that is deliberate. The list is empty because a template is
// copied into everybody's party and the guest list is the one part of it that belongs to somebody.
// The template also cannot tell the difference between a party for eight and a party for eighty,
// which is exactly the gap the guests page reports on and does not paper over.

export interface PartySeedInput {
  name: string;
  /** First day, YYYY-MM-DD. */
  date: string;
  /** How many days it runs. A party is one; the engine can grow it afterwards. */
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
  // while saying 11:00 — which is the app showing a disagreement it invented. slotForTime() is the
  // same function the board uses when somebody types a time by hand, so the seed and the gesture
  // cannot come to different conclusions about what "16:00" is.
  return { time, slot: slotForTime(time) ?? undefined, label, detail, cost: extra.cost ?? 0, kind, ...extra };
}

/**
 * The day.
 *
 * Setup first and clearing up last, because those are the two halves nobody puts on a list and both
 * of them are work. In between: the room, the food, the drink, the cake and the music — the five
 * things a party is actually made of, in the order they arrive.
 *
 * The city is the first field on the day card and the venue is the thing a host knows first, so the
 * day's "city" is the venue and the title says what the day is. It is the same two fields a travel
 * day uses; nothing here is a new shape, only a party's answer in them.
 */
const PARTY_DAY = (venue: string) => ({
  city: venue,
  title: "The party",
  tags: ["One day"],
  note: "One day: everything happens between the first person arriving to set up and the last one leaving with the chairs.",
  items: [
    block(
      "09:00",
      "Set up the venue",
      "Get in early, find the plug sockets, and put the tables where they are actually wanted. Whoever booked the room is the one who knows how to get in.",
      "rest",
      // A room is one price for the room, so it is "once" — the basis that divides it between the
      // people paying rather than multiplying it by them. This is the app's oldest money rule.
      { cost: 1500, basis: "once", cat: "venue" },
    ),
    block(
      "11:00",
      "The food arrives",
      "Whatever the plan is — a caterer, a braai, a hundred trays from the place everybody likes — this is where it is written down and what it costs a head.",
      "food",
      // Per head, and priced as the caterer quotes it: a per-person price on a line is what "each"
      // already means in this engine, so no second kind of money was needed to say it.
      { cost: 85, cat: "food" },
    ),
    block(
      "12:00",
      "Drinks in and cold",
      "Enough for the people who drink and something proper for the ones who do not. Ice is the thing everybody runs out of.",
      "food",
      { cost: 45, cat: "food" },
    ),
    block(
      "14:00",
      "The cake collected",
      "Not priced on purpose: this is the one somebody else is usually bringing, and a made-up figure would be the wrong number in the place a host looks first. If it is being bought, this is where the price goes.",
      "food",
    ),
    block(
      "15:00",
      "Guests arrive",
      "The time on the invitation. Put somebody on the door with the guest list, or leave it open and stop counting.",
      "activity",
    ),
    block(
      "16:00",
      "Music on",
      "A playlist is fine. A person who can read a room is better. Either way, say here what it is.",
      "activity",
    ),
    block(
      "17:30",
      "Eat",
      "The moment everything stops and everybody sits down. Late enough that people have arrived, early enough that nobody has left.",
      "food",
    ),
    block(
      "19:00",
      "The cake",
      "Not priced on purpose: this is the one somebody else is usually bringing, and a made-up figure would be the wrong number in the place a host looks first.",
      "food",
    ),
    block(
      "21:00",
      "Clear up",
      "Somebody has to, and it is never the same somebody who did the morning. Say who, on the Days page, so it is one person's job rather than everybody's assumption.",
      "rest",
    ),
  ],
});

export function partyPlan(input: PartySeedInput): TripPack {
  const [year, month, day] = input.date.split("-").map(Number);
  const c = currencyFor(input.currency);

  // The venue is the day's own field, and a template has no idea what it is. "The venue" names the
  // decision rather than pretending to know the answer — the same bargain as travel's "First base".
  const venue = "The venue";

  // WHO the money divides between: the host and whoever is paying. Forty guests and four people paying
  // is a real party, and this is where that shows.
  const roster = namedSlots(Math.max(1, input.headcount));

  const pack: TripPack = {
    slug: "party",
    name: input.name,
    // The event's own numbers; the adapter replaces these from the row it came from.
    year,
    startMonth: month,
    startDay: day,
    // WRITTEN DOWN RATHER THAN DERIVED, so every id is a stable handle from the first screen: for a
    // link, a role, and a block's who's-in. A derived roster names its people `legacy-person-2`, which
    // is a fact about the format rather than about a person, and a link minted for one had to be looked
    // up through the same derivation to be found at all.
    participants: roster,
    rosterModel: "sets-v1",
    party: { participantIds: roster.map((person) => person.id) },
    friends: Math.max(1, Math.max(1, input.headcount) - 1),
    you: 1,
    currency: { code: c.code, symbol: c.symbol, name: c.name },

    // WHAT THIS IS CALLED. The money page says "whole trip" under a total; a party is not a trip, and
    // the type is the only thing that knows it. The same word as PARTY.word in module.ts, which is what
    // a pack written before this existed is read with — see packFor().
    copy: { words: { thing: "party" } },

    days: [PARTY_DAY(venue)],

    budget: {
      // A target is a decision rather than a default, and a party has exactly one number that
      // matters — what it may cost in total — so nothing is set here either.
      targetPerPerson: 0,
      bufferPerDay: 0,
      categories: [
        // Three, because a party's money is three different arguments. No flights line and no
        // accommodation line: a party has neither, and a category nobody can spend in is a heading
        // waiting to be empty. The venue stands where travel's accommodation does.
        { id: "venue", label: "The venue", color: "#17756b" },
        { id: "food", label: "Food & drink", color: "#d9a441" },
        { id: "music", label: "Music", color: "#e2603f" },
      ],
    },

    // The order is the order a host thinks of them in, and it is the order the page lists them in.
    // Three rather than travel's five, and none of them about a flight.
    bookings: [
      {
        what: "The venue",
        when: "Before anything else is settled",
        done: false,
        note: "A date with nowhere to hold it is not a date. Everything else on this list waits on this one.",
      },
      {
        what: "The food",
        when: "As soon as you know roughly how many",
        done: false,
        note: "Caterers quote per head and want a number about a fortnight out. That number is on the guests page.",
      },
      {
        what: "The cake",
        when: "Three weeks before",
        done: false,
        note: "The good ones are booked out for the whole of December.",
      },
    ],

    // The guest list, empty, and deliberately so: it belongs to the party rather than to the
    // template. See the note at the top of this file.
    guests: [],

    // No packing, no links and no weather. A party has no packing list — the module does not declare
    // the page — and the other two are things only a place can answer.
  };

  // BLANK IS THE DAY, AND NOTHING IN IT. A party's day shape is a host's evening of setup, food and
  // clearing up; somebody who already knows their evening should get the day and no advice.
  if (input.blank) {
    return { ...pack, days: blankDays(1), bookings: [], guests: [] };
  }

  return pack;
}
