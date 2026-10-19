import { describe, expect, it } from "vitest";
import { HOSTING } from "@/lib/hosting/module";
import { hostingPlan } from "@/lib/hosting/template";
import type { EventSeedInput } from "@/lib/modules";
import { computeBudget } from "@/lib/planner/budget";
import { buildTrip } from "@/lib/planner/trip";
import { errorsOnly, validatePack } from "@/lib/planner/validate";

// The hosting seed, which is the first one that is not a day.
//
// What is worth asserting about a template is what the party's test asserts — that it satisfies the
// same contract every pack does, and that it is the SHAPE its module claims — plus the two things
// this type decides for itself: that a visit is a week rather than a day, and that the person coming
// to stay is on the roster rather than in a guest list.

const INPUT: EventSeedInput = {
  name: "Ana comes to stay",
  date: "2026-04-11",
  days: 7,
  headcount: 2,
  currency: "EUR",
};

const plan = (over: Partial<EventSeedInput> = {}) => hostingPlan({ ...INPUT, ...over });

describe("the hosting seed", () => {
  it("passes the contract every pack has to pass", () => {
    expect(errorsOnly(validatePack(plan()))).toEqual([]);
  });

  it("says a visit is a week, and builds one when it is asked for one", () => {
    // The module's own claim, which is what the create form reads instead of guessing.
    expect(HOSTING.defaultDays).toBe(7);
    expect(plan().days).toHaveLength(7);
    expect(plan({ days: 1 }).days).toHaveLength(1);
    // And one day is what a one-day visit gets — not the first day of a week with the rest missing.
    expect((HOSTING.build?.(INPUT) as { days: unknown[] }).days).toHaveLength(7);
  });

  it("shows the packing page and not the guests page", () => {
    // The engine's three, plus the one the party and the BBQ both refuse. No guests page: there is one
    // visitor and they are on the roster, so there is no list to keep.
    expect(HOSTING.pages.map((p) => p.segment)).toEqual(["", "board", "budget", "packing"]);
    expect(new Set(HOSTING.pages.map((p) => p.key)).size).toBe(HOSTING.pages.length);
    expect(HOSTING.pages.some((p) => p.segment === "guests")).toBe(false);
  });

  it("bookends the stay with arriving and leaving, whatever the length", () => {
    const titles = (over: Partial<EventSeedInput>) => plan(over).days.map((day) => day.title);

    expect(titles({ days: 2 })).toEqual(["They arrive", "They go"]);
    // A three-day visit gets the day the city is for, and not a week's worth of filler.
    expect(titles({ days: 3 })).toEqual(["They arrive", "The city they came for", "They go"]);
    expect(titles({ days: 7 })).toEqual([
      "They arrive",
      "The city they came for",
      "Out of town",
      "A day with nothing in it",
      "The dinner you cook",
      "Their last full day",
      "They go",
    ]);
  });

  it("deals the middle days around rather than running out", () => {
    // A ten-day stay used to come out seven days long: the pool of middles ran out and nothing said so.
    // A plan shorter than the event's own dates is the header disagreeing with the plan, on the first
    // screen, which is the thing asking for a last day is meant to stop.
    const ten = plan({ days: 10 });
    expect(ten.days).toHaveLength(10);
    expect(ten.days[0].title).toBe("They arrive");
    expect(ten.days[9].title).toBe("They go");
    // Every middling day is one of the real shapes, not a blank.
    expect(ten.days.slice(1, 9).every((day) => day.items?.length)).toBe(true);
  });

  it("puts the visitor on the roster, named as a slot, and does not put them on a guest list", () => {
    const pack = plan();
    expect(pack.participants?.map((p) => p.name)).toEqual(["You", "Your guest"]);
    // Both of them pay into the same arithmetic, which is the engine's only kind of money. The pack's
    // copy is what says, in words, that one person is actually paying.
    expect(pack.party?.participantIds).toEqual(["person-you", "person-guest"]);
    expect(pack.guests).toEqual([]);
  });

  it("grows the roster with the headcount rather than always seating two", () => {
    expect(plan({ headcount: 4 }).participants?.map((p) => p.name)).toEqual([
      "You",
      "Your guest",
      "Person 3",
      "Person 4",
    ]);
    // Nobody to host is not a thing a hosting event can be, so the form's zero means two.
    expect(plan({ headcount: 0 }).participants).toHaveLength(2);
  });

  it("prices a few things and leaves the rest as prompts", () => {
    const items = plan().days.flatMap((day) => day.items ?? []);
    const priced = items.filter((item) => (item.cost ?? 0) > 0);
    const unpriced = items.filter((item) => (item.cost ?? 0) === 0);

    expect(priced.length).toBeGreaterThanOrEqual(3);
    expect(unpriced.length).toBeGreaterThanOrEqual(5);
    // A taxi is one fare for the two of them; a museum ticket is per head. Both kinds are in here,
    // because a host pays for both kinds.
    expect(priced.some((item) => item.basis === "once")).toBe(true);
    expect(priced.some((item) => item.basis !== "once")).toBe(true);
    // Every priced block lands in a category the budget actually has.
    const categories = new Set(plan().budget?.categories?.map((c) => c.id));
    for (const item of priced) expect(categories.has(item.cat ?? "food")).toBe(true);
  });

  it("says its money is food, being out, the house and getting about — and never a flight", () => {
    expect(plan().budget?.categories?.map((c) => c.id)).toEqual(["food", "out", "house", "travel"]);
    expect(plan().budget?.categories?.some((c) => c.source === "flights")).toBe(false);
    expect(plan().budget?.categories?.some((c) => c.source === "lodging")).toBe(false);
  });

  it("has a packing list, and the third of it is addressed to the guest", () => {
    // The page the party and the BBQ both refuse. Hosting is the type it means something else on:
    // half of this is the house, and one category is what to TELL them to bring.
    const packing = plan().packing ?? [];
    expect(packing.map((c) => c.category)).toEqual([
      "The spare room",
      "The kitchen",
      "What to tell them to pack",
    ]);
    expect(packing.every((c) => c.items.length >= 3)).toBe(true);
  });

  it("says in its own words that the total is what the host spends", () => {
    // Not decoration: on a trip the per-person figure is the number that matters, and on a visit it is
    // the group total. The copy is the only place that can say so without a second money model.
    expect(plan().copy?.cost?.desc).toMatch(/group total/i);
    expect(plan().copy?.overview?.lede).toMatch(/costs you/i);
    // And the words that would have said "trip" are gone.
    expect(plan().copy?.itinerary?.title).toBe("The week, day by day");
  });

  it("renders as a trip, which is what every page does with it", () => {
    const trip = buildTrip({ ...plan(), slug: "hosting" });
    expect(trip.totalDays).toBe(7);
    expect(trip.nights).toBe(6);
    expect(trip.people).toBe(2);
    expect(trip.perPerson).toBeGreaterThan(0);
    // The group total is the host's bill, and it is SUMMED rather than multiplied: there is no group
    // account, and `perPerson × people` only ever agreed with the sum while the per-person figure was
    // an equal split of everybody's spending.
    const sum = Object.values(computeBudget(trip).byParticipant).reduce((total, amount) => total + amount, 0);
    expect(trip.totalGroup).toBe(Math.round(sum));
  });

  it("reads back through the engine's reader, which is what the calendar asks for", () => {
    const days = HOSTING.plan?.({ data: plan() }) ?? [];
    expect(days).toHaveLength(7);
    expect(days[0].title).toBe("They arrive");
    expect(days[0].blocks.length).toBeGreaterThan(3);
    // The blocks come back in plain terms — a label and who is on it — rather than as a pack.
    expect(days[0].blocks[0].label).toBeTruthy();
    expect(days[0].blocks[0].people).toBe(2);
  });
});
