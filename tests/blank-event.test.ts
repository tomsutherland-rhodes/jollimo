import { describe, expect, it } from "vitest";
import { bbqPlan } from "@/lib/bbq/template";
import { hostingPlan } from "@/lib/hosting/template";
import { partyPlan } from "@/lib/party/template";
import { travelPlan } from "@/lib/planner/template";
import { errorsOnly, validatePack } from "@/lib/planner/validate";

// A new event opens BLANK: the days its dates ask for, and nothing invented in them.
//
// The templates still exist and still matter — they are what "start with an example plan" ticks — so
// what is asserted here is that the two are different answers to the same question, and that blank
// keeps the part that is the EVENT's rather than the template's: its length, its currency, its money
// categories, and its roster.

const INPUT = { name: "The quiet weekend", date: "2026-11-14", days: 4, headcount: 3, currency: "EUR" };

describe("a blank plan", () => {
  it("is the days the dates ask for, and nothing on them", () => {
    const trip = travelPlan({ ...INPUT, blank: true });
    expect(trip.days).toHaveLength(4);
    expect(trip.days.every((day) => (day.items ?? []).length === 0)).toBe(true);

    // A visit is the same week; a party and a BBQ are one day, however long the event runs.
    expect(hostingPlan({ ...INPUT, blank: true }).days).toHaveLength(4);
    expect(partyPlan({ ...INPUT, blank: true }).days).toHaveLength(1);
    expect(bbqPlan({ ...INPUT, blank: true }).days).toHaveLength(1);
  });

  it("does not carry the advice the template would have written", () => {
    // Bookings and packing are the two lists that are somebody's opinion. Blank has neither.
    const travel = travelPlan({ ...INPUT, blank: true });
    expect(travel.bookings).toEqual([]);
    expect(travel.packing).toEqual([]);

    expect(hostingPlan({ ...INPUT, blank: true }).packing).toEqual([]);
    expect(hostingPlan({ ...INPUT, blank: true }).bookings).toEqual([]);

    expect(partyPlan({ ...INPUT, blank: true }).bookings).toEqual([]);
    expect(bbqPlan({ ...INPUT, blank: true }).bookings).toEqual([]);
  });

  it("keeps what belongs to the event rather than to the example", () => {
    const trip = travelPlan({ ...INPUT, blank: true });

    // The money's vocabulary, so the budget page is not empty of headings.
    expect(trip.budget?.categories?.map((c) => c.id)).toEqual([
      "flights",
      "stay",
      "food",
      "activity",
      "transport",
      "buffer",
    ]);
    // The currency the form asked for.
    expect(trip.currency?.code).toBe("EUR");
    // And the dates.
    expect(trip.year).toBe(2026);
    expect(trip.startMonth).toBe(11);
    expect(trip.startDay).toBe(14);

    // A visit still knows it is two people, because the roster is the type's shape, not its content.
    const visit = hostingPlan({ ...INPUT, headcount: 2, blank: true });
    expect(visit.participants?.map((p) => p.name)).toEqual(["You", "Your guest"]);
  });

  it("is still a pack every page can read", () => {
    // The same contract the seeded plans are held to: blank is a plan, not an absence of one.
    for (const plan of [
      travelPlan({ ...INPUT, blank: true }),
      partyPlan({ ...INPUT, blank: true }),
      bbqPlan({ ...INPUT, blank: true }),
      hostingPlan({ ...INPUT, blank: true }),
    ]) {
      expect(errorsOnly(validatePack(plan))).toEqual([]);
    }
  });

  it("leaves the example alone when it is not asked for", () => {
    // The other side of the same switch: no flag, the seed is what it always was.
    expect(travelPlan(INPUT).days[0].items?.length).toBeGreaterThan(0);
    expect(partyPlan({ ...INPUT, days: 1 }).days[0].items?.length).toBeGreaterThan(0);
  });
});
