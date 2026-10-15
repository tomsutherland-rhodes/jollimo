import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TripPack } from "@/lib/planner/types";

// The whole planning life, assembled.
//
// Everything here is about the JOIN rather than about any one part: a plan's days are 0-based and a
// calendar is made of dates, a person has several events and the app has only ever rendered one, and
// the two gaps are counted per block but shown across everything. The three things worth being
// careful about — a night is not an unowned block, the tray is not on a date, and an event that is not
// yours is not in this object at all — are each asserted rather than assumed.

const h = vi.hoisted(() => ({
  events: [] as Record<string, unknown>[],
  people: [] as Record<string, unknown>[],
}));

vi.mock("@/lib/store", async () => {
  const actual = await vi.importActual<typeof import("@/lib/store")>("@/lib/store");
  const rows = (table: string) => (table === "events" ? h.events : h.people);
  const matches = (row: Record<string, unknown>, where: Record<string, unknown>) =>
    Object.entries(where).every(([key, value]) => row[key] === value);

  return {
    ...actual,
    getStore: async () => ({
      list: async (table: string, where: Record<string, unknown>) =>
        rows(table).filter((row) => matches(row, where)),
      findOne: async (table: string, where: Record<string, unknown>) =>
        rows(table).find((row) => matches(row, where)) ?? null,
      get: async (table: string, id: string) => rows(table).find((row) => row.id === id) ?? null,
    }),
  };
});

const { cockpitFor } = await import("@/lib/cockpit");

const ACCOUNT = "acct-1";
const EMAIL = "tom@example.com";

/** Three days: one block nobody has taken, one night, and one person who has not answered. */
function pack(over: Partial<TripPack> = {}): TripPack {
  return {
    slug: "e1",
    name: "A weekend away",
    year: 2026,
    startMonth: 11,
    startDay: 27,
    rosterModel: "sets-v1",
    participants: [
      { id: "p1", name: "Sage" },
      { id: "p2", name: "Tom" },
      { id: "p3", name: "Dev" },
    ],
    party: { participantIds: ["p1", "p2", "p3"] },
    days: [
      { city: "Cape Town", title: "Getting there", items: [{ id: "b-firewood", label: "Firewood" }] },
      {
        city: "Cape Town",
        title: "The long day",
        items: [
          { id: "b-braai", time: "19:00", slot: "evening", label: "Braai", owner: "p1" },
          {
            id: "b-wine",
            time: "14:00",
            slot: "afternoon",
            label: "Wine tasting",
            participants: { participantIds: ["p1", "p2"] },
          },
        ],
        lodging: { place: "The yellow house" },
      },
      { city: "Cape Town", title: "Home again", items: [{ id: "b-pack", label: "Pack up", owner: "p2" }] },
    ],
    pool: [{ id: "b-swim", label: "A swim" }],
    ...over,
  };
}

function eventRow(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "e1",
    accountId: ACCOUNT,
    name: "A weekend away",
    type: "travel",
    audience: "us",
    date: "2026-11-27",
    endDate: "2026-11-29",
    place: "Cape Town",
    headcount: 3,
    purpose: "",
    target: null,
    currency: "ZAR",
    hotWeather: false,
    data: pack(),
    publicToken: "dev-token",
    createdAt: "2026-10-01T00:00:00.000Z",
    ...over,
  };
}

const today = "2026-10-15";

beforeEach(() => {
  h.events = [eventRow()];
  h.people = [];
});

describe("a person's planning life", () => {
  it("covers every date the event runs, including days with nothing on them", async () => {
    // The span is the event's dates; the blocks are its plan's. An event that runs for three days
    // covers three cells even if only one of them has anything on it.
    const cockpit = await cockpitFor(ACCOUNT, EMAIL, today);

    expect([...cockpit.byDate.keys()].sort()).toEqual(["2026-11-27", "2026-11-28", "2026-11-29"]);
    expect(cockpit.byDate.get("2026-11-29")!.events).toHaveLength(1);
    expect(cockpit.byDate.get("2026-11-29")!.blocks).toHaveLength(1);
  });

  it("puts a block on the date its own day falls on", async () => {
    const cockpit = await cockpitFor(ACCOUNT, EMAIL, today);

    expect(cockpit.byDate.get("2026-11-27")!.blocks.map((b) => b.label)).toEqual(["Firewood"]);
    // Day 1 of an event that starts on the 27th is the 28th, not the 27th — and a night is a block on
    // the day it starts, which is the day the plan keeps it on.
    expect(cockpit.byDate.get("2026-11-28")!.blocks.map((b) => b.label)).toEqual([
      "Wine tasting",
      "Braai",
      "The yellow house",
    ]);
    expect(cockpit.byDate.get("2026-11-28")!.days[0].plan.title).toBe("The long day");
  });

  it("carries the event on every block, so a row can be a link to the plan", async () => {
    const cockpit = await cockpitFor(ACCOUNT, EMAIL, today);
    const [block] = cockpit.byDate.get("2026-11-28")!.blocks;
    expect(block.eventId).toBe("e1");
    expect(block.eventName).toBe("A weekend away");
    expect(block.module).toBe("travel");
    expect(block.date).toBe("2026-11-28");
    expect(block.dayIndex).toBe(1);
  });

  it("counts a block with nobody on it, and never counts a night", async () => {
    // A room has no owner in the engine, so counting nights as "nobody has taken this on" would
    // invent a gap nobody can close. The night is still a block on the day.
    const cockpit = await cockpitFor(ACCOUNT, EMAIL, today);

    expect(cockpit.unowned.map((block) => block.label)).toEqual(["Firewood", "Wine tasting"]);
    expect(cockpit.unowned.some((block) => block.lodging)).toBe(false);
    expect(cockpit.byDate.get("2026-11-28")!.blocks.some((block) => block.lodging)).toBe(true);
    expect(cockpit.byDate.get("2026-11-28")!.unowned).toBe(1);
  });

  it("counts the people who have not answered, not the blocks", async () => {
    const cockpit = await cockpitFor(ACCOUNT, EMAIL, today);

    // Firewood, Braai and Pack up are for all three; the wine is for two; the night for all three.
    // Nobody has answered anything, so every one of them is waiting on somebody.
    expect(cockpit.totals.waiting).toBe(3 + 3 + 2 + 3 + 3);
    expect(cockpit.unanswered).toHaveLength(5);
    expect(cockpit.byDate.get("2026-11-28")!.waiting).toBe(3 + 2 + 3);
  });

  it("leaves the tray off every date", async () => {
    const cockpit = await cockpitFor(ACCOUNT, EMAIL, today);
    const labels = [...cockpit.byDate.values()].flatMap((day) => day.blocks.map((block) => block.label));
    expect(labels).not.toContain("A swim");
  });

  it("draws an event with no plan as dates and nothing else", async () => {
    // A row written before 0032. It is still an event on those days, and the calendar says so —
    // what it must not do is invent a template and draw it as fact.
    h.events = [eventRow({ data: null })];
    const cockpit = await cockpitFor(ACCOUNT, EMAIL, today);

    expect([...cockpit.byDate.keys()].sort()).toEqual(["2026-11-27", "2026-11-28", "2026-11-29"]);
    expect(cockpit.totals.blocks).toBe(0);
    expect(cockpit.byDate.get("2026-11-28")!.days).toEqual([]);
  });

  it("does not draw a plan past the end of its event", async () => {
    // The event's dates decide the length, the same rule packFor() follows: a plan cannot outlive the
    // dates it belongs to, so day 3 of a two-day event is not on anybody's calendar.
    h.events = [
      eventRow({
        date: "2026-11-27",
        endDate: "2026-11-28",
        days: 2,
        data: pack({
          days: [
            { city: "x", title: "one", items: [{ id: "b1", label: "Arrive" }] },
            { city: "x", title: "two", items: [{ id: "b2", label: "Walk" }] },
            { city: "x", title: "three", items: [{ id: "b3", label: "Ghost" }] },
          ],
        }),
      }),
    ];

    const cockpit = await cockpitFor(ACCOUNT, EMAIL, today);
    expect([...cockpit.byDate.keys()].sort()).toEqual(["2026-11-27", "2026-11-28"]);
    expect(cockpit.totals.blocks).toBe(2);
    expect(cockpit.unowned.map((block) => block.label)).toEqual(["Arrive", "Walk"]);
  });

  it("draws dates and no blocks for a type no module knows", async () => {
    // The old product's events name types that no longer exist. They are still rows with dates, and a
    // calendar that dropped them would be hiding somebody's event.
    h.events = [eventRow({ type: "wedding" })];
    const cockpit = await cockpitFor(ACCOUNT, EMAIL, today);

    expect(cockpit.byDate.size).toBe(3);
    expect(cockpit.totals.blocks).toBe(0);
    expect(cockpit.byDate.get("2026-11-27")!.events[0].name).toBe("A weekend away");
  });

  it("leaves out an event that is not yours at all", async () => {
    h.events = [eventRow({ accountId: "somebody-else" })];
    const cockpit = await cockpitFor(ACCOUNT, EMAIL, today);
    expect(cockpit.events).toEqual([]);
    expect(cockpit.byDate.size).toBe(0);
  });

  it("includes an event somebody asked you to help with", async () => {
    h.events = [eventRow({ id: "e2", accountId: "somebody-else", date: "2026-12-05", endDate: "2026-12-05", days: 1, data: null })];
    h.people = [{ id: "person-1", eventId: "e2", email: EMAIL, role: "member" }];

    const cockpit = await cockpitFor(ACCOUNT, EMAIL, today);
    expect(cockpit.events.map((event) => event.id)).toEqual(["e2"]);
    expect(cockpit.byDate.has("2026-12-05")).toBe(true);
  });

  it("keeps both lists in date order across several events", async () => {
    h.events = [
      eventRow({ id: "e-late", name: "Later", date: "2026-12-05", endDate: "2026-12-05", days: 1 }),
      eventRow({ id: "e-soon", name: "Sooner", date: "2026-11-27", endDate: "2026-11-29", days: 3 }),
    ];

    const cockpit = await cockpitFor(ACCOUNT, EMAIL, today);
    expect(cockpit.events.map((event) => event.id)).toEqual(["e-soon", "e-late"]);
    // Events come back soonest first, and the lists follow the same order rather than the registry's.
    expect(cockpit.unowned[0].date <= cockpit.unowned[cockpit.unowned.length - 1].date).toBe(true);
    expect(cockpit.unanswered[0].date <= cockpit.unanswered[cockpit.unanswered.length - 1].date).toBe(true);
  });

  it("counts what the page's headline counts", async () => {
    const cockpit = await cockpitFor(ACCOUNT, EMAIL, today);
    expect(cockpit.today).toBe(today);
    expect(cockpit.totals).toEqual({
      events: 1,
      blocks: 5,
      unowned: 2,
      waiting: 3 + 3 + 2 + 3 + 3,
    });
  });
});
