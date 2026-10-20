import { describe, expect, it } from "vitest";
import {
  ROWS,
  blockSlot,
  blocksIn,
  dayItemsInScheduleOrder,
  locateBlock,
  moveBlockInPack,
  normaliseTime,
  poolOf,
  rowName,
  slotForTime,
  withAnswer,
  withOwner,
  withScope,
  withTime,
  type BlockRef,
  type BlockTarget,
} from "@/lib/planner/blocks";
import { computeBudget } from "@/lib/planner/budget";
import { itemShares } from "@/lib/planner/money";
import { scopeFor } from "@/lib/planner/sets";
import { buildTrip } from "@/lib/planner/trip";
import { validatePack } from "@/lib/planner/validate";
import type { TripItem, TripPack } from "@/lib/planner/types";

// The board's one operation, without a browser and without a gesture.
//
// A move is the thing every gesture ends up doing, so this is where the rules live: what keeps its
// identity, what keeps its time, where a block lands when it is let go, and —the one that would be
// expensive to get wrong —that a block in the tray is counted by nothing.

const block = (label: string, over: Partial<TripItem> = {}): TripItem => ({ id: `id-${label}`, label, ...over });

const pack = (over: Partial<TripPack> = {}): TripPack => ({
  slug: "weekend",
  name: "A weekend away",
  year: 2026,
  startMonth: 5,
  startDay: 15,
  friends: 3,
  you: 1,
  // Named people, because the board is about who is on a block: without a roster there is no id for a
  // scope to name, and every one of these tests would be passing for the wrong reason.
  rosterModel: "sets-v1",
  participants: [
    { id: "p1", name: "Sage" },
    { id: "p2", name: "Tom" },
    { id: "p3", name: "Dev" },
    { id: "p4", name: "Ada" },
  ],
  party: { participantIds: ["p1", "p2", "p3", "p4"] },
  currency: { code: "ZAR", symbol: "R", name: "rand" },
  budget: {
    categories: [
      { id: "stay", label: "Accommodation", color: "#17756b", source: "lodging" },
      { id: "fun", label: "Fun", color: "#654321" },
    ],
  },
  days: [
    {
      city: "First base",
      title: "Friday",
      items: [block("Arrive", { time: "17:00", slot: "evening", cost: 100, kind: "transport" })],
    },
    {
      city: "First base",
      title: "Saturday",
      items: [
        block("The long walk", { time: "09:30", slot: "morning", cost: 200, kind: "activity" }),
        block("Wine tasting", { cost: 300, kind: "food", basis: "once" }),
      ],
    },
  ],
  ...over,
});

/** A move that must work, so the tests below are about what it did rather than whether it did it. */
function moved(p: TripPack, from: BlockRef, to: BlockTarget): TripPack {
  const outcome = moveBlockInPack(p, from, to);
  if (!outcome.ok) throw new Error(`refused: ${outcome.why}`);
  return outcome.pack;
}

const labels = (items: readonly TripItem[] | undefined) => (items ?? []).map((item) => item.label);

/** The blocks on a day. A day always has a list, which the tests should not have to keep saying. */
const itemsOf = (p: TripPack, day: number): TripItem[] => p.days[day]?.items ?? [];

/* ------------------------------------------------------------------------ rows */

describe("the rows of a day", () => {
  it("puts a block in the row its slot names, and an unknown slot in Anytime", () => {
    const items = [
      block("Walk", { slot: "morning" }),
      block("Lunch", { slot: "afternoon" }),
      block("Dinner", { slot: "evening" }),
      block("Firewood"),
      block("Odd", { slot: "nonsense" as never }),
    ];
    expect(labels(blocksIn(items, "morning"))).toEqual(["Walk"]);
    expect(labels(blocksIn(items, "afternoon"))).toEqual(["Lunch"]);
    expect(labels(blocksIn(items, null))).toEqual(["Firewood", "Odd"]);
    expect(blockSlot(items[3])).toBeNull();
  });

  it("names its rows, in the order the board draws them", () => {
    expect(ROWS.map(rowName)).toEqual(["Anytime", "Morning", "Afternoon", "Evening"]);
  });

  it("reads a row by the clock, not by the order things were typed into it", () => {
    // The bug this fixes: a row is a filter over the day's list, and the list is in insertion order, so
    // a buffet added at 19:00 sat above an arrival at 18:00 for ever. Two ways of saying when something
    // is, disagreeing on the same card.
    const items = [
      block("Buffet", { slot: "evening", time: "19:00" }),
      block("Arrival", { slot: "evening", time: "18:00" }),
      block("Last drink", { slot: "evening", time: "21:30" }),
    ];
    expect(labels(blocksIn(items, "evening"))).toEqual(["Arrival", "Buffet", "Last drink"]);
  });

  it("leaves what has no time at the end of the row, in the order it was written", () => {
    // "after lunch" is not a number, and guessing which minute it means would be the app editing the
    // plan. Undated things go last; two of them keep the order somebody wrote them in.
    const items = [
      block("Firewood", { slot: "evening" }),
      block("Buffet", { slot: "evening", time: "19:00" }),
      block("Something after lunch", { slot: "evening", time: "after lunch" }),
      block("Ice", { slot: "evening" }),
    ];
    expect(labels(blocksIn(items, "evening"))).toEqual(["Buffet", "Firewood", "Something after lunch", "Ice"]);
  });

  it("orders a day by part of it, then by the clock, then by entry order", () => {
    const items = [
      block("Evening untimed", { slot: "evening" }),
      block("Afternoon untimed", { slot: "afternoon" }),
      block("Dinner", { time: "19:00", slot: "evening" }),
      block("Morning untimed", { slot: "morning" }),
      block("Lunch", { time: "12:00", slot: "afternoon" }),
      block("Anytime untimed"),
      block("Second dinner", { time: "19:00", slot: "evening" }),
    ];

    // PART OF DAY FIRST: putting clock times at the top would set a 19:00 dinner above the morning note,
    // which is how a day stops reading as a day. Within a part the clock decides, and a time comes before
    // a note that has none.
    expect(dayItemsInScheduleOrder(items).map((item) => item.label)).toEqual([
      "Anytime untimed",
      "Morning untimed",
      "Lunch",
      "Afternoon untimed",
      "Dinner",
      "Second dinner",
      "Evening untimed",
    ]);
  });

  it("does not reorder two blocks that say the same time", () => {
    const items = [
      block("First", { slot: "evening", time: "19:00" }),
      block("Second", { slot: "evening", time: "19:00" }),
    ];
    expect(labels(blocksIn(items, "evening"))).toEqual(["First", "Second"]);
  });

  it("reads which row a time falls in, and refuses to guess at one it cannot read", () => {
    expect(slotForTime("09:30")).toBe("morning");
    expect(slotForTime("11:59")).toBe("morning");
    expect(slotForTime("12:00")).toBe("afternoon");
    expect(slotForTime("16:59")).toBe("afternoon");
    expect(slotForTime("17:00")).toBe("evening");
    expect(slotForTime("23:45")).toBe("evening");
    expect(slotForTime("")).toBeNull();
    expect(slotForTime(undefined)).toBeNull();
    expect(slotForTime("sometime")).toBeNull();
    expect(slotForTime("99:00")).toBeNull();
  });
});

/* ----------------------------------------------------------------------- moves */

describe("moving a block", () => {
  it("moves it to another day and the row it was let go of", () => {
    const after = moved(pack(), { day: 0, index: 0 }, { day: 1, slot: "afternoon" });
    expect(labels(itemsOf(after, 0))).toEqual([]);
    expect(labels(itemsOf(after, 1))).toEqual(["The long walk", "Wine tasting", "Arrive"]);
    expect(itemsOf(after, 1)[2].slot).toBe("afternoon");
  });

  it("keeps the day's own order, and lands the block at the end of the row it joined", () => {
    const after = moved(pack(), { day: 0, index: 0 }, { day: 1, slot: "morning" });
    // Arrive joined Saturday's morning, so it lands after the walk —the last block of that row —    // rather than at the bottom of the day. The wine tasting has no slot and keeps its place.
    expect(labels(itemsOf(after, 1))).toEqual(["The long walk", "Arrive", "Wine tasting"]);
    expect(blocksIn(itemsOf(after, 1), "morning").map((b) => b.label)).toEqual(["The long walk", "Arrive"]);
  });

  it("lands it in front of the block it was dropped on, when the drop says which", () => {
    const after = moved(pack(), { day: 0, index: 0 }, { day: 1, slot: "evening", at: 0 });
    expect(labels(itemsOf(after, 1))).toEqual(["The long walk", "Wine tasting", "Arrive"]);
    // …and at the front of that row, which is the same as the end here because the row was empty.
    expect(itemsOf(after, 1)[2].slot).toBe("evening");
  });

  it("reorders inside one day without losing or duplicating the block", () => {
    const withTwo = {
      ...pack(),
      days: [
        {
          city: "First base",
          title: "Saturday",
          items: [block("A", { slot: "morning" }), block("B", { slot: "morning" }), block("C", { slot: "morning" })],
        },
      ],
    };
    const after = moved(withTwo, { day: 0, index: 2 }, { day: 0, slot: "morning", at: 0 });
    expect(labels(itemsOf(after, 0))).toEqual(["C", "A", "B"]);
    expect(itemsOf(after, 0)).toHaveLength(3);
  });

  it("keeps the time written on it, because the row is not the time", () => {
    // Somebody who drags the 09:30 walk into the afternoon has said two things, and the app does not
    // get to decide which of them they meant. The board points the disagreement out instead.
    const after = moved(pack(), { day: 1, index: 0 }, { day: 1, slot: "evening" });
    const walk = itemsOf(after, 1).find((item) => item.label === "The long walk");
    expect(walk?.time).toBe("09:30");
    expect(walk?.slot).toBe("evening");
  });

  it("keeps a block's identity, and gives one to a block that never had any", () => {
    const after = moved(pack(), { day: 1, index: 0 }, { day: 0, slot: "morning" });
    expect(itemsOf(after, 0).find((item) => item.label === "The long walk")?.id).toBe("id-The long walk");

    const nameless: TripPack = {
      ...pack(),
      days: [{ city: "x", title: "one", items: [{ label: "No id" }] }],
    };
    const given = moved(nameless, { day: 0, index: 0 }, { day: 0, slot: "morning" });
    expect(itemsOf(given, 0)[0].id).toMatch(/^block-/);
  });

  it("takes a block off the plan and into the tray, remembering nothing about the row", () => {
    const after = moved(pack(), { day: 1, index: 0 }, { day: "pool" });
    expect(labels(itemsOf(after, 1))).toEqual(["Wine tasting"]);
    expect(labels(poolOf(after))).toEqual(["The long walk"]);
    expect(poolOf(after)[0].slot).toBeUndefined();
  });

  it("puts a tray block back on a day", () => {
    const withTray = { ...pack(), pool: [block("A swim", { cost: 50 })] };
    const after = moved(withTray, { day: "pool", index: 0 }, { day: 1, slot: "afternoon" });
    expect(poolOf(after)).toEqual([]);
    expect(labels(itemsOf(after, 1))).toEqual(["The long walk", "Wine tasting", "A swim"]);
    expect(itemsOf(after, 1)[2].slot).toBe("afternoon");
    expect(blocksIn(itemsOf(after, 1), "afternoon").map((b) => b.label)).toEqual(["A swim"]);
  });

  it("says why it did nothing rather than moving the wrong block", () => {
    expect(moveBlockInPack(pack(), { day: 5, index: 0 }, { day: 0, slot: null })).toEqual({
      ok: false,
      why: "no-block",
    });
    expect(moveBlockInPack(pack(), { day: 0, index: 9 }, { day: 0, slot: null })).toEqual({
      ok: false,
      why: "no-block",
    });
    expect(moveBlockInPack(pack(), { day: "pool", index: 0 }, { day: 0, slot: null })).toEqual({
      ok: false,
      why: "no-block",
    });
    expect(moveBlockInPack(pack(), { day: 0, index: 0 }, { day: 7, slot: "morning" })).toEqual({
      ok: false,
      why: "no-day",
    });
  });

  it("finds a block where it says it is", () => {
    const p = pack();
    expect(locateBlock(p, { day: 1, index: 1 })?.block.label).toBe("Wine tasting");
    expect(locateBlock(p, { day: "pool", index: 0 })).toBeNull();
  });
});

/* ----------------------------------------------------------------------- money */

describe("what the tray costs", () => {
  it("nothing at all, and the pages agree about it", () => {
    // The whole point of a tray is that an idea can be written down before it is planned, so it must
    // not move a single figure. If this ever fails, somebody's budget says something they did not
    // agree to.
    const without = buildTrip(pack());
    const withTray = buildTrip({ ...pack(), pool: [block("A swim", { cost: 5000 }), block("A spa")] });

    expect(withTray.perPerson).toBe(without.perPerson);
    expect(withTray.totalGroup).toBe(without.totalGroup);
    expect(withTray.people).toBe(without.people);
    expect(computeBudget(withTray).total).toBe(computeBudget(without).total);
    expect(computeBudget(withTray).groupTotal).toBe(computeBudget(without).groupTotal);
    expect(withTray.days.map(without.dayTotal)).toEqual(without.days.map(without.dayTotal));
  });

  it("costs what it says the moment it is placed, and not a cent before", () => {
    const base = pack();
    const before = computeBudget(buildTrip(base)).total;

    const placed = moved(base, { day: 1, index: 1 }, { day: "pool" });
    const withTrayOnly = computeBudget(buildTrip(placed)).total;
    // Moving the wine tasting off the plan takes its 300 with it: it was shared between four.
    expect(withTrayOnly).toBeLessThan(before);

    const back = moved(placed, { day: "pool", index: 0 }, { day: 1, slot: "afternoon" });
    expect(computeBudget(buildTrip(back)).total).toBe(before);
  });
});

/* ------------------------------------------------------------- who is on a block */

describe("who a block is for", () => {
  it("names the people it is put on, and they stay on it when it moves", () => {
    const withTwo = withScope(pack(), { day: 1, index: 1 }, ["p2", "p4"]);
    if (!withTwo.ok) throw new Error(`refused: ${withTwo.why}`);
    expect(itemsOf(withTwo.pack, 1)[1].participants).toEqual({ participantIds: ["p2", "p4"] });

    const movedIt = moved(withTwo.pack, { day: 1, index: 1 }, { day: 0, slot: "evening" });
    const wine = itemsOf(movedIt, 0).find((item) => item.label === "Wine tasting");
    expect(wine?.participants).toEqual({ participantIds: ["p2", "p4"] });
  });

  it("gives everybody back when the set is cleared, rather than listing them", () => {
    // Absent means everybody, and it stays live: somebody added to the trip tomorrow is on every block
    // that never named anybody. A list of today's everybody would be a snapshot instead.
    const scoped = withScope(pack(), { day: 1, index: 1 }, ["p1"]);
    if (!scoped.ok) throw new Error("refused");
    const cleared = withScope(scoped.pack, { day: 1, index: 1 }, null);
    if (!cleared.ok) throw new Error("refused");
    expect(itemsOf(cleared.pack, 1)[1].participants).toBeUndefined();
  });

  it("can leave a block on nobody, which is a real answer rather than an error", () => {
    const nobody = withScope(pack(), { day: 1, index: 1 }, []);
    if (!nobody.ok) throw new Error("refused");
    expect(itemsOf(nobody.pack, 1)[1].participants).toEqual({ participantIds: [] });
  });

  it("does not repeat somebody put on twice", () => {
    const twice = withScope(pack(), { day: 1, index: 1 }, ["p1", "p1", "p2"]);
    if (!twice.ok) throw new Error("refused");
    expect(itemsOf(twice.pack, 1)[1].participants).toEqual({ participantIds: ["p1", "p2"] });
  });

  it("reaches a block in the tray as readily as one on a day", () => {
    const withTray = { ...pack(), pool: [block("A swim", { cost: 50 })] };
    const scoped = withScope(withTray, { day: "pool", index: 0 }, ["p3"]);
    if (!scoped.ok) throw new Error("refused");
    expect(poolOf(scoped.pack)[0].participants).toEqual({ participantIds: ["p3"] });
  });

  it("says why rather than changing the wrong block", () => {
    expect(withScope(pack(), { day: 4, index: 0 }, ["p1"])).toEqual({ ok: false, why: "no-block" });
    expect(withScope(pack(), { day: "pool", index: 0 }, ["p1"])).toEqual({ ok: false, why: "no-block" });
  });

  it("moves the money with them, because a cost was never per block", () => {
    // The wine tasting is 300 and starts on two of the four. Put it on all four: the two who were on
    // it owe less, the two who were not owe more, and the group total is exactly what it was.
    const two = withScope(pack(), { day: 1, index: 1 }, ["p1", "p2"]);
    if (!two.ok) throw new Error("refused");
    const four = withScope(two.pack, { day: 1, index: 1 }, ["p1", "p2", "p3", "p4"]);
    if (!four.ok) throw new Error("refused");

    const before = computeBudget(buildTrip(two.pack)).byParticipant;
    const after = computeBudget(buildTrip(four.pack)).byParticipant;
    const sum = (ledger: Record<string, number>) =>
      Object.values(ledger).reduce((total, amount) => total + amount, 0);

    expect(sum(after)).toBeCloseTo(sum(before), 6);
    expect(after.p4).toBeGreaterThan(before.p4);
    expect(after.p1).toBeLessThan(before.p1);
  });
});

/* -------------------------------------------------------------------- timing */

describe("when a block is, and the row that follows", () => {
  it("puts the block in the row its time falls in", () => {
    // The boundaries, because they are the whole rule: before noon is the morning, before five the
    // afternoon, after that the evening.
    const at = (time: string) => {
      const done = withTime(pack(), { day: 1, index: 0 }, time, "id-The long walk");
      if (!done.ok) throw new Error(`refused: ${done.why}`);
      return done.slot;
    };
    expect(at("08:00")).toBe("morning");
    expect(at("11:59")).toBe("morning");
    expect(at("12:00")).toBe("afternoon");
    expect(at("16:59")).toBe("afternoon");
    expect(at("17:00")).toBe("evening");
    expect(at("23:30")).toBe("evening");
  });

  it("moves the block, rather than only writing the time down", () => {
    // The walk is at 09:30 in the morning. Tell the board it is at seven and it belongs to the evening.
    const done = withTime(pack(), { day: 1, index: 0 }, "19:00", "id-The long walk");
    if (!done.ok) throw new Error(`refused: ${done.why}`);
    expect(done.block.time).toBe("19:00");
    expect(blockSlot(done.block)).toBe("evening");
    // And it is where the board looks for it: the evening row of that day, and not the morning one.
    expect(blocksIn(done.pack.days[1].items, "evening").map((b) => b.label)).toEqual(["The long walk"]);
    expect(blocksIn(done.pack.days[1].items, "morning")).toEqual([]);
  });

  it("pads the hour, so two times in one plan look like each other", () => {
    const done = withTime(pack(), { day: 1, index: 0 }, " 9:30 ", "id-The long walk");
    if (!done.ok) throw new Error(`refused: ${done.why}`);
    expect(done.time).toBe("09:30");
    // Which also means "9:30" and "09:30" are the same row, rather than one of them being unreadable.
    expect(done.slot).toBe("morning");
  });

  it("normalises what it can read, and only that", () => {
    expect(normaliseTime(" 9:30 ")).toBe("09:30");
    expect(normaliseTime("09:30")).toBe("09:30");
    expect(normaliseTime("17:00")).toBe("17:00");
    // Not a time this app understands: left exactly as somebody wrote it.
    expect(normaliseTime("after lunch")).toBe("after lunch");
    expect(normaliseTime("25:00")).toBe("25:00");
    expect(normaliseTime("")).toBe("");
  });

  it("clears the time and the row with it", () => {
    const done = withTime(pack(), { day: 1, index: 0 }, "", "id-The long walk");
    if (!done.ok) throw new Error(`refused: ${done.why}`);
    expect(done.block.time).toBeUndefined();
    expect(blockSlot(done.block)).toBeNull();
    expect(blocksIn(done.pack.days[1].items, null).map((b) => b.label)).toContain("The long walk");
  });

  it("keeps the words and leaves the row alone when it cannot read a time", () => {
    // A plan is allowed to say "after lunch". The app is not the one to decide that means nothing and
    // drop somebody's block into Anytime on the strength of it.
    const done = withTime(pack(), { day: 1, index: 0 }, "after lunch", "id-The long walk");
    if (!done.ok) throw new Error(`refused: ${done.why}`);
    expect(done.block.time).toBe("after lunch");
    expect(blockSlot(done.block)).toBe("morning");
    expect(done.slot).toBeNull();
  });

  it("refuses when the block at that position is not the one the form was drawn for", () => {
    const rearranged = moved(pack(), { day: 1, index: 0 }, { day: "pool" });
    expect(withTime(rearranged, { day: 1, index: 0 }, "19:00", "id-The long walk")).toEqual({
      ok: false,
      why: "moved",
    });
    expect(withTime(pack(), { day: 9, index: 0 }, "19:00")).toEqual({ ok: false, why: "no-block" });
  });
});

/* ------------------------------------------------------------- who looks after it */

describe("who is looking after a block", () => {
  it("attaches a name, and moves nothing", () => {
    const before = pack();
    const done = withOwner(before, { day: 1, index: 1 }, "p3", "id-Wine tasting");
    if (!done.ok) throw new Error(`refused: ${done.why}`);

    expect(done.owner).toBe("p3");
    expect(done.block.owner).toBe("p3");
    // Still the same day, the same row, the same people, the same price: an owner is a pair of hands.
    expect(done.pack.days[1].items?.[1].slot).toBe(before.days[1].items?.[1].slot);
    expect(done.pack.days[1].items?.[1].participants).toEqual(before.days[1].items?.[1].participants);
    expect(done.pack.days[1].items?.[1].cost).toBe(before.days[1].items?.[1].cost);
  });

  it("changes no money at all, which is the promise the form makes on its face", () => {
    const before = buildTrip(pack());
    const done = withOwner(pack(), { day: 1, index: 1 }, "p3", "id-Wine tasting");
    if (!done.ok) throw new Error(`refused: ${done.why}`);
    const after = buildTrip(done.pack);

    expect(after.perPerson).toBe(before.perPerson);
    expect(after.totalGroup).toBe(before.totalGroup);
    expect(computeBudget(after).byParticipant).toEqual(computeBudget(before).byParticipant);
  });

  it("takes the name off again, because somebody dropping out is a real thing", () => {
    const withOne = withOwner(pack(), { day: 1, index: 1 }, "p3", "id-Wine tasting");
    if (!withOne.ok) throw new Error(`refused: ${withOne.why}`);
    const cleared = withOwner(withOne.pack, { day: 1, index: 1 }, "", "id-Wine tasting");
    if (!cleared.ok) throw new Error(`refused: ${cleared.why}`);

    expect(cleared.block.owner).toBeUndefined();
    expect(cleared.pack.days[1].items?.[1].owner).toBeUndefined();
  });

  it("refuses when the block at that position is not the one the form was drawn for", () => {
    const rearranged = moved(pack(), { day: 1, index: 0 }, { day: "pool" });
    expect(withOwner(rearranged, { day: 1, index: 0 }, "p1", "id-The long walk")).toEqual({
      ok: false,
      why: "moved",
    });
    expect(withOwner(pack(), { day: 9, index: 0 }, "p1")).toEqual({ ok: false, why: "no-block" });
  });

  it("refuses an owner who is not coming, rather than showing a name the roster denies", () => {
    const stranger = withOwner(pack(), { day: 1, index: 1 }, "somebody-else", "id-Wine tasting");
    if (!stranger.ok) throw new Error(`refused: ${stranger.why}`);
    const messages = validatePack(stranger.pack)
      .filter((problem) => problem.level === "error")
      .map((problem) => problem.message)
      .join("\n");
    expect(messages).toContain("not on the trip roster");
  });
});

/* ------------------------------------------------------------------ answering */

describe("one person's answer about one block", () => {
  it("writes the answer where the block sits, and leaves everything else alone", () => {
    const before = pack();
    const done = withAnswer(before, { day: 1, index: 1 }, "p3", { in: false, by: "self" }, "id-Wine tasting");
    if (!done.ok) throw new Error(`refused: ${done.why}`);

    expect(done.pack.days[1].items?.[1].answers).toEqual({ p3: { in: false, by: "self" } });
    expect(done.label).toBe("Wine tasting");
    // The block it was not about is untouched, and the pack it was given is not modified in place.
    expect(done.pack.days[1].items?.[0].answers).toBeUndefined();
    expect(before.days[1].items?.[1].answers).toBeUndefined();
  });

  it("REFUSES when the block at that position is not the one the form was drawn for", () => {
    // This is the guard that matters: a press link is answered on a phone days later, and the organiser
    // may have rearranged the plan in between. Somebody's "no" must not land on whatever is there now.
    const rearranged = moved(pack(), { day: 1, index: 0 }, { day: "pool" });
    const done = withAnswer(rearranged, { day: 1, index: 0 }, "p3", { in: false, by: "self" }, "id-The long walk");
    expect(done).toEqual({ ok: false, why: "moved" });
  });

  it("answers about the room by its day, because there is one room a day and no id to check", () => {
    const withRoom = pack({
      days: [
        {
          city: "First base",
          title: "Friday",
          items: [block("Arrive")],
          lodging: { place: "The cottage", cost: 900, basis: "once" },
        },
      ],
    });
    const done = withAnswer(withRoom, { day: 0, lodging: true }, "p2", { in: true, by: "proxy" });
    if (!done.ok) throw new Error(`refused: ${done.why}`);
    expect(done.label).toBe("The cottage");
    expect(done.pack.days[0].lodging?.answers).toEqual({ p2: { in: true, by: "proxy" } });
  });

  it("refuses a block, or a room, that is not there", () => {
    expect(withAnswer(pack(), { day: 9, index: 0 }, "p1", { in: true, by: "self" })).toEqual({
      ok: false,
      why: "no-block",
    });
    expect(withAnswer(pack(), { day: 0, lodging: true }, "p1", { in: true, by: "self" })).toEqual({
      ok: false,
      why: "no-block",
    });
  });

  it("carries the answer through to the money", () => {
    const done = withAnswer(pack(), { day: 1, index: 1 }, "p1", { in: false, by: "self" }, "id-Wine tasting");
    if (!done.ok) throw new Error(`refused: ${done.why}`);

    // The wine is 300 shared between the four. With Sage out of it the three who are left pay 100 each
    // and she pays none of it — which is the whole point of her answer.
    const wine = done.pack.days[1].items?.[1];
    if (!wine) throw new Error("the wine went missing");
    expect(itemShares({ ...wine, cost: 300, basis: "once" }, scopeFor(done.pack))).toEqual({
      p2: 100,
      p3: 100,
      p4: 100,
    });
  });
});

/* -------------------------------------------------------------------- validity */

describe("what validate says about blocks", () => {
  it("accepts a tray of unpriced ideas", () => {
    const quiet = { ...pack(), pool: [block("Maybe a swim"), block("Maybe a spa", { cost: 0 })] };
    expect(validatePack(quiet).filter((p) => p.level === "error")).toEqual([]);
  });

  it("refuses a tray block with no label, a bad slot, or a cost that is not a number", () => {
    const bad: TripPack = {
      ...pack(),
      pool: [
        { id: "a", label: "" },
        { id: "b", label: "Swim", slot: "dawn" as never },
        { id: "c", label: "Spa", cost: "lots" as never },
        { id: "d", label: "Sauna", kind: "nonsense" as never },
      ],
    };
    const said = validatePack(bad).map((p) => `${p.where}: ${p.message}`).join("\n");
    expect(said).toContain("pool[0]: A block in the tray has no label.");
    expect(said).toContain("pool[1].slot");
    expect(said).toContain("pool[2].cost");
    expect(said).toContain("pool[3].kind");
  });

  it("refuses the same block being in two places", () => {
    const twice: TripPack = {
      ...pack(),
      pool: [block("Arrive", { cost: 0 })],
    };
    const said = validatePack(twice).map((p) => `${p.where}: ${p.message}`).join("\n");
    expect(said).toContain("the same id as");
  });

  it("points out a time that disagrees with the row it sits in, without calling it wrong", () => {
    const crossed: TripPack = {
      ...pack(),
      days: [{ city: "x", title: "one", items: [block("Walk", { time: "09:30", slot: "evening" })] }],
    };
    const problems = validatePack(crossed);
    expect(problems.filter((p) => p.level === "error")).toEqual([]);
    expect(problems.map((p) => p.message).join("\n")).toContain("which is in the morning, but it sits in the evening");
  });
});
