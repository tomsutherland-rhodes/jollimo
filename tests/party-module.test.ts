import { describe, expect, it } from "vitest";
import { PARTY } from "@/lib/party/module";
import { partyPlan } from "@/lib/party/template";
import type { EventSeedInput } from "@/lib/modules";
import { buildTrip } from "@/lib/planner/trip";
import { isSlot } from "@/lib/planner/types";
import { errorsOnly, validatePack } from "@/lib/planner/validate";

// The party's seed.
//
// The two claims worth asserting about a template are that it is a valid pack — the same contract
// every pack has to satisfy, checked by the same function the app validates with — and that it is
// the SHAPE the module says it is: one day, a party's blocks rather than a holiday's, some of them
// priced and at least one left as an idea.

const INPUT: EventSeedInput = {
  name: "Gran's 80th",
  date: "2026-08-15",
  days: 1,
  headcount: 40,
  currency: "ZAR",
};

const plan = (over: Partial<EventSeedInput> = {}) => partyPlan({ ...INPUT, ...over });

describe("the party's seed", () => {
  it("passes the contract every pack has to pass", () => {
    // Not "looks fine": the real validator, and no errors from it. A warning about naming nobody is
    // expected and deliberate — a template is copied into everybody's party and has no names in it.
    expect(errorsOnly(validatePack(plan()))).toEqual([]);
  });

  it("is a day, whatever it is asked for", () => {
    expect(plan().days).toHaveLength(1);
    expect(plan({ days: 7 }).days).toHaveLength(1);
    // Built through the module, which is what an event actually gets.
    expect((PARTY.build?.(INPUT) as { days: unknown[] }).days).toHaveLength(1);
  });

  it("puts a party on the day rather than a holiday", () => {
    const [day] = plan().days;
    const labels = day.items?.map((item) => item.label) ?? [];

    // The five things a party is made of, in the order they arrive.
    expect(labels).toContain("Set up the venue");
    expect(labels).toContain("The food arrives");
    expect(labels).toContain("Drinks in and cold");
    expect(labels).toContain("Music on");
    expect(labels).toContain("The cake");

    // None of travel's vocabulary. A seed that opened with "Get there" and "Check in" would be a
    // holiday wearing a party's name.
    expect(labels.join(" ")).not.toMatch(/flight|check in|luggage|bag/i);

    // Every block is on a real part of the day, and a party runs from the morning to the evening.
    expect(day.items?.every((item) => !item.slot || isSlot(item.slot))).toBe(true);
    expect([...new Set(day.items?.map((item) => item.slot))].sort()).toEqual(["afternoon", "evening", "morning"]);
  });

  it("prices a couple of blocks and leaves one as an unpriced idea", () => {
    const items = plan().days[0].items ?? [];
    const priced = items.filter((item) => (item.cost ?? 0) > 0);
    const unpriced = items.filter((item) => (item.cost ?? 0) === 0);

    expect(priced.length).toBeGreaterThanOrEqual(2);
    expect(unpriced.length).toBeGreaterThanOrEqual(1);
    // The room is one price for the room; the food is what a caterer quotes, which is per head.
    expect(priced.some((item) => item.basis === "once")).toBe(true);
    expect(priced.some((item) => item.basis !== "once")).toBe(true);
  });

  it("carries the event's currency, so no figure prints bare", () => {
    const pack = plan();
    expect(pack.currency?.code).toBe("ZAR");
    expect(pack.currency?.symbol).toBe("R");
  });

  it("says its money is three arguments, and none of them is a flight", () => {
    expect(plan().budget?.categories?.map((c) => c.id)).toEqual(["venue", "food", "music"]);
    expect(plan().budget?.categories?.some((c) => c.source === "flights")).toBe(false);
    // And there is no packing list, because a party has none. The module does not declare the page
    // either; this is the other half of the same decision.
    expect(plan().packing).toBeUndefined();
  });

  it("starts with an empty guest list rather than nobody's names", () => {
    // The one block a template must not fill in: a guest list belongs to somebody's party.
    expect(plan().guests).toEqual([]);
  });

  it("writes its roster down, so a link has an id to be signed for", () => {
    // The roster used to be implied by friends/you, which means the ids were derived — `legacy-person-2`
    // — and a link minted for one could only be looked up through the same derivation. Written down,
    // every id is a stable handle from the first screen: for a link, a role, and a block's who's-in.
    const three = plan({ headcount: 3 });
    expect(three.participants?.map((p) => `${p.id}=${p.name}`)).toEqual([
      "person-you=You",
      "person-2=Person 2",
      "person-3=Person 3",
    ]);
    expect(three.party?.participantIds).toEqual(["person-you", "person-2", "person-3"]);
    // And the money divides between exactly those three, which is what friends/you still says.
    expect(three.friends).toBe(2);
    expect(three.you).toBe(1);
  });

  it("renders as a trip, which is what every page does with it", () => {
    // The engine's own facade, called on the party's pack: one day, no nights, and a per-person
    // figure that is a number rather than NaN. This is the check that a party is a lens on the same
    // engine rather than a shape the renderers cannot read.
    const trip = buildTrip({ ...plan(), slug: "party" });
    expect(trip.totalDays).toBe(1);
    expect(trip.nights).toBe(0);
    expect(Number.isFinite(trip.perPerson)).toBe(true);
    expect(trip.perPerson).toBeGreaterThan(0);
    expect(trip.categories.map((c) => c.id)).toEqual(["venue", "food", "music"]);
  });
});
