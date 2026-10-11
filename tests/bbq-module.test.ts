import { describe, expect, it } from "vitest";
import { BBQ } from "@/lib/bbq/module";
import { bbqPlan } from "@/lib/bbq/template";
import type { EventSeedInput } from "@/lib/modules";
import { ROLE_LABELS, roleGaps, rolesOf } from "@/lib/planner/roles";
import { buildTrip } from "@/lib/planner/trip";
import { isSlot } from "@/lib/planner/types";
import { errorsOnly, validatePack } from "@/lib/planner/validate";

// The BBQ's seed.
//
// The seed is the whole of what a third type contributes, so this is where the claims about it live:
// that it is a valid pack by the app's own validator, that it is ONE day whatever it is asked for,
// that it is the day a family actually has rather than a party with different words, that the
// shopping is really in it with quantities and prices, and that "each" and "once" are used for what
// they mean.
//
// It is also the test that says the party and the BBQ are two templates rather than one: the labels
// below are the BBQ's own, and a party's would fail every one of them.

const INPUT: EventSeedInput = {
  name: "Fifty in the garden",
  date: "2026-11-14",
  days: 1,
  headcount: 5,
  currency: "ZAR",
};

const plan = (over: Partial<EventSeedInput> = {}) => bbqPlan({ ...INPUT, ...over });

describe("the BBQ's seed", () => {
  it("passes the contract every pack has to pass", () => {
    // The real validator, and no errors from it. The warning about naming nobody is expected and
    // deliberate — a template is copied into everybody's event and has no names in it.
    expect(errorsOnly(validatePack(plan()))).toEqual([]);
  });

  it("is a day, whatever it is asked for", () => {
    expect(plan().days).toHaveLength(1);
    expect(plan({ days: 5 }).days).toHaveLength(1);
    // Built through the module, which is what an event actually gets.
    expect((BBQ.build?.(INPUT) as { days: unknown[] }).days).toHaveLength(1);
  });

  it("reads like a real day, from the tables going up to the clearing up", () => {
    const [day] = plan().days;
    const found = (label: string) => day.items?.find((item) => item.label === label);

    // Each of these is named by the task as a time the day has, so a block that has gone missing has
    // to fail here rather than pass by reading `undefined` as an absent time.
    const wanted: [string, string][] = [
      ["Get the place ready", "09:00"],
      ["Light the fire", "11:30"],
      ["Everybody arrives", "13:00"],
      ["Eat", "13:30"],
      ["The cake", "15:00"],
      ["Clear up", "17:00"],
    ];
    for (const [label, time] of wanted) {
      expect(found(label), label).toBeDefined();
      expect(found(label)?.time, label).toBe(time);
    }

    // And the day is in the order it happens rather than in the order the seed was written.
    const times = (day.items ?? []).flatMap((item) => (item.time ? [item.time] : []));
    expect(times).toEqual([...times].sort());

    // Every block is in a real part of the day, and the day runs morning to evening.
    expect(day.items?.every((item) => !item.slot || isSlot(item.slot))).toBe(true);
    expect([...new Set(day.items?.map((item) => item.slot))].sort()).toEqual(["afternoon", "evening", "morning"]);
  });

  it("is a BBQ rather than a party wearing a BBQ's name", () => {
    const labels = (plan().days[0].items ?? []).map((item) => item.label);
    const all = labels.join(" | ");

    // The things a fifty-person BBQ is made of.
    expect(all).toMatch(/fire/i);
    expect(all).toMatch(/tables and chairs/i);
    expect(all).toMatch(/plates/i);
    expect(all).toMatch(/veg/i);
    expect(all).toMatch(/borrowed/i);

    // And none of travel's vocabulary, nor the party's own blocks reused wholesale: this is a
    // template of its own, which is the whole reason the third type exists.
    expect(all).not.toMatch(/flight|check in|luggage|packing/i);
    expect(all).not.toMatch(/set up the venue|the food arrives|music on/i);
  });

  it("does the shopping, with the quantities a host would otherwise work out at midnight", () => {
    const day = plan().days[0];
    const notes = (day.items ?? []).map((item) => `${item.label} ${item.detail ?? ""}`).join(" | ");

    for (const wanted of ["12kg", "Sixty rolls", "12kg of ice", "coals", "tables", "chairs", "halloumi", "bean dish"]) {
      expect(notes.toLowerCase(), wanted).toContain(wanted.toLowerCase());
    }
  });

  it("uses each and once for what they mean, and leaves the borrowed things unpriced", () => {
    const items = plan().days[0].items ?? [];
    const priced = items.filter((item) => (item.cost ?? 0) > 0);
    const unpriced = items.filter((item) => (item.cost ?? 0) === 0);

    // Bought as one order and divided between the people paying: the meat, the rolls, the tables.
    // "once" is written down rather than left off, because an absent basis means each.
    expect(priced.some((item) => item.label === "Eat" && item.basis === "once")).toBe(true);
    expect(priced.some((item) => item.label === "Tables and chairs" && item.basis === "once")).toBe(true);
    // Counted per head, because that is how a drinks kitty is actually run.
    expect(priced.some((item) => item.basis === "each")).toBe(true);
    expect(items.filter((item) => item.basis === "each").map((item) => item.label)).toEqual([
      "Drinks",
      "The vegetarian food",
    ]);

    // The cake is somebody else's to bring, the grill is borrowed, and the three blocks that are
    // somebody's time rather than anybody's money — the tables going up, people arriving and the
    // clearing up — carry no figure at all: a price on those would be the wrong number in the place a
    // host looks first.
    expect(unpriced.map((item) => item.label)).toEqual([
      "Get the place ready",
      "Everybody arrives",
      "The veggie grill",
      "The cake",
      "Clear up",
      "Take back what was borrowed",
    ]);
  });

  it("says when everything borrowed goes back", () => {
    // A loan with no return day is the fact that gets forgotten, and this seed is the one place the
    // app can say it before it matters. "Borrowed" and "fetched" are the words that make a loan a
    // loan; an ice box mentioned in passing is not one, and neither is a block about fetching things
    // that names no lender.
    const day = plan().days[0];
    const borrowed = (day.items ?? []).filter((item) => /borrowed from|fetched from/i.test(item.detail ?? ""));

    expect(borrowed.map((item) => item.label)).toEqual(["Tables and chairs", "The veggie grill"]);
    for (const item of borrowed) {
      expect(`${item.label} ${item.detail}`, item.label).toMatch(/\b(Monday|Tuesday|Friday)\b/);
    }
    // The boxes the ice sits in are lent as well, and go back on the same trip.
    expect(day.items?.find((item) => item.label === "The veggie grill")?.detail).toMatch(/ice boxes are borrowed/i);
  });

  it("carries the event's currency, so no figure prints bare", () => {
    expect(plan().currency?.code).toBe("ZAR");
    expect(plan().currency?.symbol).toBe("R");
  });

  it("says its money is three arguments, and none of them is a flight or a bed", () => {
    expect(plan().budget?.categories?.map((c) => c.id)).toEqual(["food", "fire", "setup"]);
    expect(plan().budget?.categories?.some((c) => c.source)).toBe(false);
    // And every priced block lands in one of them, rather than falling to the default.
    const cats = new Set((plan().budget?.categories ?? []).map((c) => c.id));
    for (const item of plan().days[0].items ?? []) {
      if ((item.cost ?? 0) > 0) expect(cats.has(item.cat ?? ""), item.label).toBe(true);
    }
  });

  it("names the areas a BBQ has and puts nobody on any of them", () => {
    // The seed can honestly say which areas a BBQ has and cannot know a single name, so thirteen
    // gaps is the answer — and they are stored as gaps rather than as roles nobody can see.
    expect(Object.keys(rolesOf(plan()))).toEqual([...ROLE_LABELS]);
    expect(roleGaps(plan(), [])).toEqual([...ROLE_LABELS]);
  });

  it("starts with an empty guest list rather than fifty names nobody gave it", () => {
    expect(plan().guests).toEqual([]);
    // And the create form's number is the ROSTER — who the money divides between — not the guests.
    expect(plan({ headcount: 5 }).friends).toBe(4);
  });

  it("has bookings with dates on them, which is what makes a list of errands a plan", () => {
    const bookings = plan().bookings ?? [];
    expect(bookings.length).toBeGreaterThanOrEqual(3);
    expect(bookings.every((booking) => booking.what && booking.when && booking.done === false)).toBe(true);
    expect(bookings.map((booking) => booking.what).join(" ")).toMatch(/meat/i);
  });

  it("renders as a trip, which is what every page does with it", () => {
    // The engine's own facade on the BBQ's pack: one day, no nights, no NaN, and a per-person figure
    // that is a number. This is the check that a third type is a lens on the same engine.
    const trip = buildTrip({ ...plan(), slug: "bbq" });

    expect(trip.totalDays).toBe(1);
    expect(trip.nights).toBe(0);
    expect(Number.isFinite(trip.perPerson)).toBe(true);
    expect(trip.perPerson).toBeGreaterThan(0);
    expect(trip.categories.map((c) => c.id)).toEqual(["food", "fire", "setup"]);
  });
});
