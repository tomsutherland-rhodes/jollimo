import type { TripPack } from "@/lib/planner/types";
import type { Account, Event, Person } from "./types";

// One event, for working on the app with no database and no account.
//
// The browser tests run against this, and so can a person: JOLLIMO_DEV_STORE=memory with
// JOLLIMO_DEV_LOGIN set to the address below gives a running app with a plan on it, which is the
// difference between being able to look at the board and being able to describe it.
//
// It is a weekend away on purpose — three days, four people, blocks in all four rows, one block that
// is only for two of them, and one idea in the tray. Something to move, something to be counted
// wrongly if the tray ever starts counting, and something with no time on it at all.

/** The account the development login signs in as. The store looks it up by this address. */
export const DEV_EMAIL = "board@jollimo.test";

const ACCOUNT_ID = "11111111-1111-4111-8111-111111111111";
/** Exported for the tests that have to name the fixture's event rather than find it. */
export const EVENT_ID = "22222222-2222-4222-8222-222222222222";

const TAKEN = "2026-10-01T09:00:00.000Z";

const PLAN: TripPack = {
  slug: EVENT_ID,
  name: "A weekend away",
  year: 2026,
  startMonth: 11,
  startDay: 27,
  friends: 3,
  you: 1,
  rosterModel: "sets-v1",
  participants: [
    { id: "p1", name: "Sage" },
    // The development login's own row: with the address on it, the person running the app (and the
    // browser tests) is one of the people coming, and their press link is the link the tests copy.
    { id: "p2", name: "Tom", email: DEV_EMAIL },
    { id: "p3", name: "Dev" },
    { id: "p4", name: "Ada" },
  ],
  party: { participantIds: ["p1", "p2", "p3", "p4"] },
  currency: { code: "ZAR", symbol: "R", name: "rand" },
  budget: {
    categories: [
      { id: "flights", label: "Flights and getting there", color: "#12212e", source: "flights" },
      { id: "stay", label: "Accommodation", color: "#17756b", source: "lodging" },
      { id: "food", label: "Food & drink", color: "#d9a441" },
      { id: "activity", label: "Activities", color: "#e2603f" },
      { id: "transport", label: "Transport", color: "#5b7fa6" },
      { id: "buffer", label: "Buffer", color: "#8ea1b1", source: "buffer" },
    ],
  },
  days: [
    {
      city: "Cape Town",
      title: "Getting there",
      items: [
        { id: "b-arrive", time: "17:00", slot: "evening", label: "Arrive", cost: 100, kind: "transport" },
        // No slot: a thing on the day with no time of its own, which is the row the board draws first.
        { id: "b-firewood", label: "Firewood", cost: 60, basis: "once", kind: "rest" },
      ],
    },
    {
      city: "Cape Town",
      title: "The long day",
      items: [
        { id: "b-walk", time: "09:30", slot: "morning", label: "The long walk", cost: 0, kind: "activity" },
        {
          id: "b-wine",
          time: "14:00",
          slot: "afternoon",
          label: "Wine tasting",
          cost: 300,
          basis: "once",
          kind: "food",
          // Only two of the four: the block that makes the per-person ledger say something.
          participants: { participantIds: ["p1", "p2"] },
        },
        { id: "b-braai", time: "19:00", slot: "evening", label: "Braai", cost: 400, basis: "once", kind: "food" },
      ],
    },
    {
      city: "Cape Town",
      title: "Home again",
      items: [
        { id: "b-pack", slot: "morning", label: "Pack up", cost: 0, kind: "rest" },
        { id: "b-lunch", slot: "afternoon", label: "Lunch on the road", cost: 200, kind: "food" },
      ],
    },
  ],
  pool: [{ id: "b-swim", label: "A swim", cost: 50, kind: "activity" }],
};

const ACCOUNT: Account = {
  id: ACCOUNT_ID,
  email: DEV_EMAIL,
  name: "Board",
  isAdmin: false,
  createdAt: TAKEN,
};

const EVENT: Event = {
  id: EVENT_ID,
  accountId: ACCOUNT_ID,
  name: "A weekend away",
  type: "travel",
  // Planned together — what every event in the table is until somebody says otherwise.
  audience: "us",
  date: "2026-11-27",
  endDate: "2026-11-29",
  place: "Cape Town",
  headcount: 4,
  purpose: "",
  target: null,
  currency: "ZAR",
  hotWeather: false,
  data: PLAN,
  // Migration 0035's token, so the suite exercises the compare-and-set path rather than the fallback. On a
  // database without the column the field is absent and the app behaves as it did before.
  rev: 0,
  publicToken: "dev-token",
  createdAt: TAKEN,
};

/** Somebody else on the event, so the People tab is not empty either. */
const PEOPLE: Person[] = [
  {
    id: "33333333-3333-4333-8333-333333333333",
    eventId: EVENT_ID,
    name: "Sage",
    email: "sage@jollimo.test",
    role: "member",
    userId: null,
    token: "dev-person-token",
    phone: "",
    isAdmin: false,
    createdAt: TAKEN,
  },
];

export function seed() {
  // Copies, so that what a test moved cannot leak into the next seed by being the same object.
  return {
    accounts: [structuredClone(ACCOUNT)],
    events: [structuredClone(EVENT)],
    people: structuredClone(PEOPLE),
  };
}
