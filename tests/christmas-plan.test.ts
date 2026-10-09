import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import stored from "../scripts/christmas-plan.json";
import { Budget } from "@/components/planner/Budget";
import { errorsOnly, validatePack } from "@/lib/planner/validate";
import { tripFor } from "@/lib/planner/fromEvent";
import { computeBudget, groupBudgets } from "@/lib/planner/budget";
import { itemShares, lodgingShares } from "@/lib/planner/money";
import { consensusOf, scopeFor } from "@/lib/planner/sets";
import type { PlannerEvent } from "@/lib/events";
import type { TripItem, TripPack } from "@/lib/planner/types";

// The Christmas in Shanghai plan, held to the same standard as a pack in trips/ — because it is
// one: the event's `data` is a pack, and this is the file it is written from.
//
//   scripts/christmas-plan.json  →  the plan
//   scripts/write-event-plan.mjs →  the hand that puts it on the row
//
// If the plan and the event drift — the days change, the roster moves — this is where it is
// caught before the write, not after it renders.

const pack = stored as unknown as TripPack;

/** The event as it lives on the row, with the plan as its data. */
const event: PlannerEvent = {
  id: "325b8fdb-24fd-42a6-8e0a-7b904e7476f7",
  name: "Christmas in Shanghai",
  module: "travel",
  date: "2026-12-23",
  endDate: "2026-12-27",
  days: 5,
  place: "Shanghai, China",
  headcount: 5,
  currency: "CNY",
  data: pack,
  createdAt: "2026-10-09T00:00:00.000Z",
};

const items = (n: number): TripItem[] => pack.days[n].items ?? [];

describe("the Christmas in Shanghai plan", () => {
  it("passes the app's own pack validation", () => {
    const problems = errorsOnly(validatePack(pack));
    expect(problems).toEqual([]);
  });

  it("renders as the event: five days, five people, four nights", () => {
    const trip = tripFor(event);
    expect(trip.days).toHaveLength(5);
    expect(trip.participants.map((p) => p.name)).toEqual(["Tom", "Sage", "Daniel", "Nikki", "Grace"]);
    expect(trip.nights).toBe(4);
  });

  it("keeps the trains and the room on the two who pay for them", () => {
    const scope = scopeFor(pack);

    // The ¥2,500 is both travellers, both ways: ¥1,250 each, and nobody else's.
    const train = items(0).find((i) => i.cat === "trains");
    expect(train).toBeDefined();
    expect(itemShares(train!, scope)).toEqual({ tom: 1250, sage: 1250 });

    // The room is ¥250 a night between the two of them: ¥125 each, a night.
    const room = pack.days[0].lodging;
    expect(room).toBeDefined();
    expect(lodgingShares(room, scope)).toEqual({ tom: 125, sage: 125 });
  });

  it("charges nobody else's trains to the group", () => {
    const scope = scopeFor(pack);
    const nikkiIn = items(1).find((i) => i.id === "d2-nikki");
    expect(itemShares(nikkiIn!, scope)).toEqual({ nikki: 75 });
  });

  it("has no room on the last day — checkout, not another night", () => {
    expect(pack.days[4].lodging).toBeUndefined();
  });

  it("sleeps at one place, and the plan knows its four nights", () => {
    const nights = pack.days.filter((d) => d.lodging?.cost).length;
    expect(nights).toBe(4);
    expect(new Set(pack.days.map((d) => d.lodging?.place)).has("French Concession")).toBe(true);
  });

  it("shows money the pages can total", () => {
    const trip = tripFor(event);
    expect(trip.perPerson).toBeGreaterThan(0);
    expect(Number.isFinite(trip.perPerson)).toBe(true);
    expect(trip.categories.map((c) => c.id)).toContain("trains");
  });

  it("holds the alternatives in the tray, where nothing counts", () => {
    expect(pack.pool?.map((b) => b.id)).toEqual(["p-mass", "p-suzhou", "p-grace"]);
  });

  it("breaks the budget away for the named groups", () => {
    const trip = tripFor(event);
    const b = computeBudget(trip);
    const groups = groupBudgets(trip, b);
    const byName = new Map(groups.map((group) => [group.name, group]));

    // From Beijing: the trains, the room, and their share of everything else.
    const beijing = byName.get("From Beijing")!;
    expect(beijing.members.map((member) => member.id)).toEqual(["tom", "sage"]);
    expect(beijing.combined).toBe(b.byParticipant.tom + b.byParticipant.sage);

    // Daniel & Grace: the Shanghai two, with no trains and no room in theirs.
    const shanghai = byName.get("Daniel & Grace")!;
    expect(shanghai.members.map((member) => member.id)).toEqual(["daniel", "grace"]);
    expect(shanghai.combined).toBe(b.byParticipant.daniel + b.byParticipant.grace);
    expect(shanghai.rows.some((row) => row.id === "trains")).toBe(false);

    // The grouping reads the money; it does not change it.
    const sumOfAll = Object.values(b.byParticipant).reduce((sum, amount) => sum + amount, 0);
    expect(sumOfAll).toBeCloseTo(b.groupTotal, 5);
  });

  it("has no Disney in it — the day is the city's, not a park's", () => {
    const words = JSON.stringify(pack).toLowerCase();
    expect(words).not.toContain("disney");
    expect(items(2).some((i) => i.cost === 720)).toBe(false);
  });

  it("shows no even number on the money page — the comparison is not this plan's", () => {
    // Written down as a decision, not left as an absence: this trip's lines are charged to the
    // people they are for, and nobody is measured against a split nobody agreed to.
    const trip = tripFor(event);
    expect(trip.pack.budget?.evenSplit).toBe(false);

    const shown = renderToStaticMarkup(createElement(Budget, { trip }));
    expect(shown).not.toContain("Against even");
    expect(shown).not.toContain("if it were even");
  });

  it("holds the itinerary until all five have agreed on The Plan", () => {
    // Nobody has agreed yet, so the trip's itinerary is not published.
    const held = consensusOf(pack);
    expect(held.settled).toBe(false);
    expect(held.waiting).toEqual(["tom", "sage", "daniel", "nikki", "grace"]);

    // The five presses that publish it.
    const ids = (pack.participants ?? []).map((person) => person.id);
    expect(consensusOf({ ...pack, agreed: ids }).settled).toBe(true);
  });
});
