import { describe, expect, it } from "vitest";
import { planDays } from "@/lib/planner/plan";
import type { TripPack } from "@/lib/planner/types";

// A travel plan, read by something that is not travel.
//
// This is the reader the calendar goes through, so what is asserted here is the whole of what the
// calendar is allowed to know: the days in order, the blocks on them, who is looking after each, and
// the two counts. Everything else — costs, categories, the tray — is either not its business or
// covered elsewhere, and the two things it must NOT do are as important as the two it must: it never
// reads the tray, and it never invents a plan for an event that has none.

const pack = (over: Partial<TripPack> = {}): TripPack => ({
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
  currency: { code: "ZAR", symbol: "R", name: "rand" },
  days: [
    {
      city: "Cape Town",
      title: "Getting there",
      items: [
        { id: "b-evening", time: "19:00", slot: "evening", label: "Braai", owner: "p1" },
        { id: "b-anytime", label: "Firewood" },
        { id: "b-morning", time: "09:30", slot: "morning", label: "The long walk" },
      ],
    },
  ],
  ...over,
});

describe("reading a plan", () => {
  it("gives the days in the plan's own order, with their names", () => {
    const days = planDays({ data: pack() });
    expect(days).toHaveLength(1);
    expect(days[0].index).toBe(0);
    expect(days[0].title).toBe("Getting there");
    expect(days[0].city).toBe("Cape Town");
  });

  it("puts a day's blocks in the order somebody reads a day", () => {
    // By the part of the day, then the clock, then whatever the plan had — the same rule the itinerary
    // uses, so the two cannot show one day in two sequences. Firewood has no time of its own, so it is
    // Anytime, and Anytime is the board's first row: it leads. Then the 09:30 walk, then the 19:00 braai.
    // (A room is not part of this sort at all — see blocksOf, and the cockpit test that keeps it last.)
    const labels = planDays({ data: pack() })[0].blocks.map((block) => block.label);
    expect(labels).toEqual(["Firewood", "The long walk", "Braai"]);
  });

  it("names the person looking after a block, and counts the ones nobody has taken", () => {
    const blocks = planDays({ data: pack() })[0].blocks;
    const braai = blocks.find((block) => block.label === "Braai")!;
    expect(braai.owner).toBe("Sage");
    expect(braai.ownerId).toBe("p1");

    const walk = blocks.find((block) => block.label === "The long walk")!;
    expect(walk.ownerId).toBeNull();
    expect(walk.owner).toBeNull();
  });

  it("leaves the name null for an owner who is not on the list, without calling the block unowned", () => {
    // Somebody who was taken off the roster still leaves their id behind. The block HAS an owner —
    // that is what the id means, and it is what "nobody has taken this on" is decided by — and the
    // reader says so by keeping the two fields apart.
    const days = planDays({
      data: pack({
        days: [{ city: "Cape Town", title: "x", items: [{ id: "b1", label: "Braai", owner: "p-gone" }] }],
      }),
    });
    expect(days[0].blocks[0].ownerId).toBe("p-gone");
    expect(days[0].blocks[0].owner).toBeNull();
  });

  it("counts how many people a block is for, and how many have said nothing", () => {
    const days = planDays({
      data: pack({
        days: [
          {
            city: "Cape Town",
            title: "x",
            items: [
              { id: "b1", label: "Wine tasting", participants: { participantIds: ["p1", "p2"] } },
              { id: "b2", label: "Braai" },
              {
                id: "b3",
                label: "The walk",
                answers: { p1: { in: true, by: "self" } },
              },
            ],
          },
        ],
      }),
    });
    const [wine, braai, walk] = days[0].blocks;

    // Two people, neither asked yet.
    expect(wine.people).toBe(2);
    expect(wine.waiting).toBe(2);

    // No participant set means the whole party, which is what every plan written before sets meant.
    expect(braai.people).toBe(3);
    expect(braai.waiting).toBe(3);

    // One of the three has answered; the other two are the organiser's problem.
    expect(walk.people).toBe(3);
    expect(walk.waiting).toBe(2);
  });

  it("reads a night as a block, with no owner and the same counting", () => {
    const days = planDays({
      data: pack({
        days: [
          {
            city: "Cape Town",
            title: "x",
            lodging: { place: "The yellow house", cost: 1200, participants: { participantIds: ["p1"] } },
          },
        ],
      }),
    });
    const [night] = days[0].blocks;
    expect(night.label).toBe("The yellow house");
    expect(night.lodging).toBe(true);
    // A room has no owner in the engine, so there is no gap here for anybody to fill.
    expect(night.ownerId).toBeNull();
    expect(night.people).toBe(1);
    expect(night.waiting).toBe(1);
  });

  it("never reads the tray", () => {
    // A block in the pool is on no day. The money already refuses to count it and the tests assert
    // that; a calendar that showed it would put an idea on a date nobody chose.
    const days = planDays({ data: pack({ pool: [{ id: "b-swim", label: "A swim" }] }) });
    expect(days.flatMap((day) => day.blocks).some((block) => block.label === "A swim")).toBe(false);
  });

  it("reads nothing out of a plan that is not there", () => {
    // The event has dates and no plan — a row written before 0032, or one whose module built nothing.
    // The seeded fallback in fromEvent.ts is for pages that RENDER a plan; a calendar using it would
    // draw a template as though it were a fact.
    expect(planDays({ data: null })).toEqual([]);
    expect(planDays({ data: undefined })).toEqual([]);
    expect(planDays({ data: "a plan, honestly" })).toEqual([]);
    expect(planDays({ data: { days: "yes" } })).toEqual([]);
    expect(planDays({ data: { days: [] } })).toEqual([]);
  });

  it("keeps a day that says almost nothing", () => {
    const days = planDays({ data: pack({ days: [{ city: "", title: "", items: [{ id: "b1", label: "Arrive" }] }] }) });
    expect(days).toHaveLength(1);
    expect(days[0].title).toBe("");
    expect(days[0].blocks[0].label).toBe("Arrive");
  });
});
