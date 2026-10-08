import { describe, expect, it } from "vitest";
import { computeBudget, scalingRows } from "@/lib/planner/budget";
import { dayShare, headcount, isShared, itemBasis, lodgingBasis, perPersonShare } from "@/lib/planner/money";
import { buildTrip } from "@/lib/planner/trip";
import { validatePack } from "@/lib/planner/validate";
import type { TripPack } from "@/lib/planner/types";

// Who pays what.
//
// The headline case is two people sharing a room. Before this existed, a room entered as its real
// price was multiplied by two — the accommodation counted twice — and the only way to get the right
// answer was to divide it yourself before typing it in. Every figure in the app is still per person;
// a shared cost is divided on the way in rather than by the person typing.

const TWO = { friends: 1, you: 1 };

const pack = (over: Partial<TripPack> = {}): TripPack => ({
  slug: "cape-town",
  name: "Cape Town",
  year: 2026,
  startMonth: 4,
  startDay: 3,
  ...TWO,
  currency: { code: "ZAR", symbol: "R", name: "rand" },
  budget: {
    categories: [
      { id: "stay", label: "Accommodation", color: "#17756b", source: "lodging" },
      { id: "flights", label: "Flights", color: "#123456", source: "flights" },
      { id: "fun", label: "Fun", color: "#654321" },
    ],
  },
  days: [
    {
      city: "Cape Town",
      title: "Day one",
      items: [{ label: "Dinner", cost: 300, kind: "food", cat: "fun" }],
      // 'once' is what the editor writes when you tell it a room is shared. Nothing is inferred from
      // a missing basis, so a shared room says so.
      lodging: { place: "Hotel", cost: 2000, basis: "once" },
    },
  ],
  ...over,
});

describe("a room between two people", () => {
  it("does not count twice", () => {
    // Sage and Tom. A room at 2000 for the night, and a dinner at 300 each.
    //   per person: 1000 of the room + 300 of dinner = 1300
    //   the party:  2000 of room + 600 of dinner     = 2600
    // Counting the room per head would say 2300 each and 4600 for the two of them, which is 2000
    // more than anybody will actually pay.
    const T = buildTrip(pack());
    const b = computeBudget(T);

    expect(b.totals.stay).toBe(1000);
    expect(b.total).toBe(1300);
    expect(b.groupTotal).toBe(2600);
    expect(T.perPerson).toBe(1300);
    expect(T.totalGroup).toBe(2600);
  });

  it("counts twice when the place really does charge per head", () => {
    const T = buildTrip(
      pack({
        days: [
          {
            city: "Cape Town",
            title: "Day one",
            items: [],
            lodging: { place: "Hostel bed", cost: 300, basis: "each" },
          },
        ],
      }),
    );
    const b = computeBudget(T);
    expect(b.totals.stay).toBe(300);
    expect(b.groupTotal).toBe(600);
  });

  it("divides anything else that is shared — a taxi, a guide, a bottle", () => {
    const T = buildTrip(
      pack({
        days: [
          {
            city: "Cape Town",
            title: "Day one",
            items: [{ label: "Taxi to the hotel", cost: 200, kind: "transport", cat: "fun", basis: "once" }],
          },
        ],
      }),
    );
    const b = computeBudget(T);
    expect(b.totals.fun).toBe(100);
    expect(b.groupTotal).toBe(200);
  });

  it("divides by however many are coming", () => {
    const three = buildTrip(pack({ friends: 2, you: 1 }));
    expect(computeBudget(three).perDay).toBeDefined();
    // 2000 between three people.
    expect(computeBudget(three).totals.stay).toBeCloseTo(2000 / 3, 6);
    expect(computeBudget(three).groupTotal).toBeCloseTo(2000 + 900, 6);
  });
});

describe("the defaults", () => {
  it("treats a cost with no basis as paid by each, room or not", () => {
    // Not a claim about rooms: it is what a figure with no basis has always meant, and every stored
    // one was typed into a field labelled "each". Reading them as shared would divide somebody's
    // accommodation by their party size without asking.
    expect(itemBasis({ label: "Dinner", cost: 300 })).toBe("each");
    expect(itemBasis({ label: "Dinner", cost: 300, basis: "once" })).toBe("once");
    expect(lodgingBasis({ place: "Hotel", cost: 2000 })).toBe("each");
    expect(lodgingBasis({ place: "Hotel", cost: 2000, basis: "once" })).toBe("once");
    expect(lodgingBasis(undefined)).toBe("each");
  });

  it("refuses to divide by nobody", () => {
    // A headcount nobody has filled in yet is one person, not a division by zero — which is how a
    // NaN gets into every figure on the page.
    expect(headcount(0)).toBe(1);
    expect(headcount(undefined)).toBe(1);
    expect(headcount(-4)).toBe(1);
    expect(perPersonShare(500, "once", 0)).toBe(500);
    expect(Number.isFinite(perPersonShare(500, "once", 0))).toBe(true);
  });

  it("knows which side of the line a basis is on", () => {
    expect(isShared("once")).toBe(true);
    expect(isShared("each")).toBe(false);
  });

  it("adds nothing for a cost that is not there", () => {
    expect(perPersonShare(0, "once", 2)).toBe(0);
    expect(perPersonShare(null, "each", 2)).toBe(0);
    expect(perPersonShare(undefined, "each", 2)).toBe(0);
  });
});

describe("the two places that add money up agree", () => {
  // trip.ts answers "what does a day cost" for the pages; budget.ts answers it for the budget page.
  // They are different code doing the same arithmetic, which is exactly the arrangement that drifts.
    const mixed = pack({
    days: [
      {
        city: "Cape Town",
        title: "Day one",
        items: [
          { label: "Dinner", cost: 300, kind: "food", cat: "fun" },
          { label: "Taxi", cost: 200, kind: "transport", cat: "fun", basis: "once" },
        ],
        lodging: { place: "Hotel", cost: 2000, basis: "once" },
      },
      {
        city: "Stellenbosch",
        title: "Day two",
        items: [{ label: "Wine tasting", cost: 150, kind: "activity", cat: "fun" }],
        lodging: { place: "Farm", cost: 1800, basis: "once" },
      },
    ],
    budget: {
      categories: [
        { id: "flights", label: "Flights", color: "#12212e", source: "flights" },
        { id: "stay", label: "Accommodation", color: "#17756b", source: "lodging" },
        { id: "fun", label: "Fun", color: "#654321" },
        { id: "buffer", label: "Buffer", color: "#8ea1b1", source: "buffer" },
      ],
      flightsPerPerson: 4500,
      bufferPerDay: 100,
    },
  });

  const T = buildTrip(mixed);
  const b = computeBudget(T);

  it("agrees on each day", () => {
    T.days.forEach((day, i) => {
      // dayTotal() is the day as the itinerary shows it; dayShare() is the same day without the daily
      // buffer. They are only equal when there is no buffer, so both are checked against the budget.
      expect(T.dayTotal(day), `day ${i + 1}`).toBeCloseTo(b.perDay[i].total, 6);
      expect(dayShare(day, T.people) + T.bufferPerDay, `day ${i + 1} via money.ts`).toBeCloseTo(
        b.perDay[i].total,
        6,
      );
    });
  });

  it("agrees on the whole trip", () => {
    expect(T.perPerson).toBe(Math.round(b.total));
    expect(T.totalGroup).toBe(Math.round(b.total * T.people));
    expect(b.groupTotal).toBeCloseTo(T.totalGroup, 6);
  });

  it("agrees on the rows being the total", () => {
    const sum = b.rows.reduce((s, r) => s + r.amount, 0);
    expect(sum).toBeCloseTo(b.total, 6);
  });

  it("counts the fixed costs once each, not once each per person", () => {
    // Flights and the buffer are per person by definition; only the rooms are shared.
    const withoutRooms = 300 + 200 / 2 + 150 + 4500 + 100 * 2;
    expect(b.total).toBeCloseTo(withoutRooms + 2000 / 2 + 1800 / 2, 6);
  });
});

describe("what a bigger group would cost", () => {
  it("divides the rooms between more people and leaves the rest alone", () => {
    const T = buildTrip(pack());
    const b = computeBudget(T);
    const rows = scalingRows(T, b);
    const three = rows.find((r) => r.travellers === 3);
    expect(three).toBeTruthy();
    // The room is 2000 whoever sleeps in it, so a third person makes it 666.67 each rather than
    // 1000. (Nothing to do with basis: scalingRows only ever runs when rooms are modelled.)
    expect(three?.roomsPerPerson).toBeCloseTo(2000 / 3, 6);
    expect(three?.fixed).toBeCloseTo(300, 6);
    expect(three?.perPerson).toBeCloseTo(300 + 2000 / 3, 6);
  });
});

describe("money with nowhere to land", () => {
  // Found while writing the tests above: a pack can set flightsPerPerson with no category claiming
  // source 'flights', and computeBudget() then leaves the flights out entirely. The figure is in the
  // pack, the trip total quietly does not include it, and nothing said so.
  it("is an error, not a silent omission", () => {
    const noFlightsCat: TripPack = {
      ...pack(),
      budget: {
        categories: [{ id: "fun", label: "Fun", color: "#654321" }],
        flightsPerPerson: 4500,
        bufferPerDay: 100,
      },
    };
    const problems = validatePack(noFlightsCat).map((p) => `${p.where}: ${p.message}`);
    expect(problems.join("\n")).toContain("flightsPerPerson");
    expect(problems.join("\n")).toContain("bufferPerDay");
  });

  it("is not an error when there are no such costs", () => {
    const quiet: TripPack = {
      ...pack(),
      budget: { categories: [{ id: "fun", label: "Fun", color: "#654321" }] },
    };
    expect(validatePack(quiet).filter((p) => p.level === "error")).toEqual([]);
  });
});
