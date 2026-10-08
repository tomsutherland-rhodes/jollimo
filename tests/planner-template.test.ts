import { describe, expect, it } from "vitest";
import type { PlannerEvent } from "@/lib/events";
import { packFor, tripFor } from "@/lib/planner/fromEvent";
import { buildTrip } from "@/lib/planner/trip";
import { travelPlan, type TravelSeedInput } from "@/lib/planner/template";
import { errorsOnly, validatePack } from "@/lib/planner/validate";
import lisbon from "@trips/lisbon-porto/trip";

// The travel template, and the adapter that puts an event through it.
//
// Two claims are being checked here rather than asserted in a comment: that the template obeys the
// same contract as a hand-written pack, and that none of Portugal is in it.

const seed = (over: Partial<TravelSeedInput> = {}): TravelSeedInput => ({
  name: "Somewhere",
  date: "2026-10-08",
  days: 10,
  headcount: 4,
  currency: "SGD",
  ...over,
});

const LENGTHS = [1, 2, 3, 4, 5, 6, 7, 10, 14, 30];

/* ---------------------------------------------------------------- the contract */

describe("the template obeys the pack contract", () => {
  it.each(LENGTHS)("at %i days, with no errors", (days) => {
    const problems = errorsOnly(validatePack(travelPlan(seed({ days }))));
    expect(problems.map((p) => `${p.where}: ${p.message}`).join("\n")).toBe("");
  });

  it("says nothing about money it cannot know", () => {
    for (const days of LENGTHS) {
      const plan = travelPlan(seed({ days }));
      const costs = (plan.days ?? []).flatMap((d) => (d.items ?? []).map((i) => Number(i.cost) || 0));
      expect(costs.every((c) => c === 0), `${days} days`).toBe(true);
      expect(plan.budget?.flightsPerPerson).toBe(0);
      expect(plan.budget?.bufferPerDay).toBe(0);
      expect(plan.budget?.targetPerPerson).toBe(0);
    }
  });

  it("has no people, no contacts, no links and no weather", () => {
    const plan = travelPlan(seed());
    // The two blocks that belong to somebody rather than to a kind of trip.
    expect(plan.people).toBeUndefined();
    expect(plan.emergency).toBeUndefined();
    // And the two a template genuinely cannot know, because they are about a place.
    expect(plan.links ?? []).toEqual([]);
    expect(plan.weather ?? []).toEqual([]);
    expect(plan.stays ?? []).toEqual([]);
  });
});

/* -------------------------------------------------------------------- the shape */

describe("the template's shape follows the length", () => {
  const titles = (days: number) => (travelPlan(seed({ days })).days ?? []).map((d) => d.title);

  it("gives one day one day", () => {
    const plan = travelPlan(seed({ days: 1 }));
    expect(plan.days).toHaveLength(1);
    expect(plan.days?.[0].title).toBe("The day itself");
    // No arrival, no departure: on a single day there is no travelling to do.
    expect(titles(1)).not.toContain("Arrive");
    expect(titles(1)).not.toContain("The last morning");
  });

  it("starts by arriving and ends by leaving, at every length above one", () => {
    for (const days of [2, 3, 5, 8, 14]) {
      expect(titles(days)[0], `${days} days`).toBe("Arrive");
      expect(titles(days)[days - 1], `${days} days`).toBe("The last morning");
    }
  });

  it("runs for exactly as many days as it was asked for", () => {
    for (const days of LENGTHS) {
      expect(travelPlan(seed({ days })).days, `${days}`).toHaveLength(days);
    }
  });

  it("moves between two bases once the trip is long enough, and not before", () => {
    const cities = (days: number) => new Set((travelPlan(seed({ days })).days ?? []).map((d) => d.city));

    expect(cities(5).size).toBe(1);
    expect(cities(6).size).toBe(2);
    expect(cities(10).size).toBe(2);
    expect(titles(6)).toContain("Move on");
    expect(titles(5)).not.toContain("Move on");
  });

  it("gives every day at least one thing to do, and every thing a label", () => {
    for (const days of LENGTHS) {
      for (const day of travelPlan(seed({ days })).days ?? []) {
        expect((day.items ?? []).length, `${days} days: ${day.title}`).toBeGreaterThan(0);
        for (const it of day.items ?? []) {
          expect(it.label, `${day.title} item`).toBeTruthy();
          expect(it.kind, `${day.title}: ${it.label}`).toBeTruthy();
        }
      }
    }
  });
});

/* ------------------------------------------------------------ none of Portugal */

describe("the template holds the shape and none of the content", () => {
  // Taken from the example itself, so this check cannot go stale: add a Portuguese place to the
  // template and it fails, because Lisbon's own place names are the list it is checked against.
  const places = new Set<string>();
  for (const stay of lisbon.stays ?? []) if (stay.city) places.add(stay.city);
  for (const day of lisbon.days ?? []) {
    for (const part of String(day.city).split("→")) {
      const city = part.trim();
      if (city) places.add(city);
    }
  }
  if (lisbon.friendName) places.add(lisbon.friendName);
  places.add("Portugal");

  it("has something to check against", () => {
    // Without this the next test would pass by checking an empty list.
    expect(places.size).toBeGreaterThan(2);
  });

  it("mentions none of the example's places, or the person it was written for", () => {
    const written = JSON.stringify(travelPlan(seed({ days: 10 }))).toLowerCase();
    const leaked = [...places].filter((p) => written.includes(p.toLowerCase()));
    expect(leaked).toEqual([]);
  });

  it("names the two bases it does use, and nothing else", () => {
    const cities = new Set((travelPlan(seed({ days: 20 })).days ?? []).map((d) => d.city));
    expect([...cities].sort()).toEqual(["First base", "Second base"]);
  });
});

/* -------------------------------------------------------------------- the adapter */

const event = (over: Partial<PlannerEvent> = {}): PlannerEvent => ({
  id: "11111111-2222-4333-8444-555555555555",
  name: "Kyoto in spring",
  module: "travel",
  date: "2026-04-02",
  endDate: "2026-04-04",
  days: 3,
  place: "",
  headcount: 4,
  currency: "ZAR",
  data: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  ...over,
});

describe("what an event says about who is coming", () => {
  it("takes the headcount from the event, not from the plan's copy of it", () => {
    // Same reasoning as the dates: somebody typing a different number in the editor must move every
    // per-person figure, and the plan's own copy would have gone stale.
    expect(buildTrip(packFor(event({ headcount: 2 }))).people).toBe(2);
    expect(buildTrip(packFor(event({ headcount: 5 }))).people).toBe(5);
  });

  it("counts one person as one person", () => {
    // A solo trip used to become two: the floor of one friend in buildTrip() meant a party of one
    // was a party of two, and a shared room was halved for somebody travelling alone.
    const alone = buildTrip(packFor(event({ headcount: 1 })));
    expect(alone.people).toBe(1);
    expect(alone.totalGroup).toBe(alone.perPerson);
  });

  it("says nobody rather than dividing by nobody", () => {
    // A headcount that has not been filled in yet must not put NaN in every figure.
    const unsaid = buildTrip(packFor(event({ headcount: 0 })));
    expect(unsaid.people).toBe(0);
    expect(Number.isFinite(unsaid.perPerson)).toBe(true);
  });

  it("divides a room between however many the event says", () => {
    const stored = {
      slug: "x",
      name: "x",
      year: 2026,
      startMonth: 4,
      startDay: 2,
      days: [
        {
          city: "Osaka",
          title: "One",
          items: [],
          // A shared room says so, because that is what the editor writes when you tell it one.
          lodging: { place: "Hotel", cost: 1000, basis: "once" },
        },
      ],
      budget: {
        categories: [{ id: "stay", label: "Accommodation", color: "#17756b", source: "lodging" }],
      },
    };

    // Two people: the room is 1000 for the room, so 500 each.
    const two = buildTrip(packFor(event({ headcount: 2, data: stored })));
    expect(two.perPerson).toBe(500);
    expect(two.totalGroup).toBe(1000);

    // Four: 250 each, and the same 1000 for the party.
    const four = buildTrip(packFor(event({ headcount: 4, data: stored })));
    expect(four.perPerson).toBe(250);
    expect(four.totalGroup).toBe(1000);
  });
});

describe("an event, as the renderers want it", () => {
  it("takes its name and dates from the event, not from the plan", () => {
    // The plan was built for a different date and name on purpose: a plan is a copy, and the event
    // is the truth about what it is called and when it happens.
    const stored = travelPlan(seed({ name: "Somewhere else", date: "2026-10-08", days: 10 }));
    const pack = packFor(event({ data: stored, name: "Kyoto in spring", date: "2026-04-02", days: 3 }));

    expect(pack.name).toBe("Kyoto in spring");
    expect(pack.slug).toBe("11111111-2222-4333-8444-555555555555");
    expect([pack.year, pack.startMonth, pack.startDay]).toEqual([2026, 4, 2]);
    expect(pack.dayCount).toBe(3);
    expect(tripFor(event({ data: stored })).totalDays).toBe(3);
  });

  it("drops people and contacts even when the stored plan carries them", () => {
    const stored = {
      ...travelPlan(seed()),
      people: [{ email: "somebody@example.com", name: "Somebody" }],
      emergency: { friendPhone: "+44 7000 000000", insurance: "Policy 12345" },
    };
    const pack = packFor(event({ data: stored }));
    expect(pack.people).toBeUndefined();
    expect(pack.emergency).toBeUndefined();
    // And nothing survived into what actually renders.
    expect(JSON.stringify(tripFor(event({ data: stored })).copy)).not.toContain("somebody@example.com");
  });

  it("falls back to the skeleton when an event has no plan stored", () => {
    const trip = tripFor(event({ data: null }));
    expect(trip.totalDays).toBe(3);
    expect(trip.days[0].title).toBe("Arrive");
    expect(trip.days[2].title).toBe("The last morning");
  });

  it("ignores a stored plan that is not a plan", () => {
    for (const junk of [{}, { days: [] }, "a string", 42, { days: "no" }]) {
      expect(tripFor(event({ data: junk })).totalDays, JSON.stringify(junk)).toBe(3);
    }
  });

  it("writes money in the event's currency, from its code alone", () => {
    const trip = tripFor(event({ currency: "ZAR" }));
    expect(trip.symbol).toBe("R");
    expect(trip.money(0)).toBe("R0");
    expect(tripFor(event({ currency: "EUR" })).symbol).toBe("€");
    // A code nobody has heard of prints bare rather than printing the wrong symbol.
    expect(tripFor(event({ currency: "XYZ" })).symbol).toBe("");
  });

  it("says the plan costs nothing rather than inventing a figure", () => {
    const trip = tripFor(event({ data: null }));
    expect(trip.perPerson).toBe(0);
    expect(trip.money(trip.perPerson)).toBe("R0");
  });
});
