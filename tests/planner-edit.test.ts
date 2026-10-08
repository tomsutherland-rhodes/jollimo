import { describe, expect, it } from "vitest";
import { blankDay, endDateFor, eventFields, fitDays, itemsFromForm } from "@/lib/planner/edit";
import { travelPlan } from "@/lib/planner/template";
import type { PlannerEvent } from "@/lib/events";
import type { TripPack } from "@/lib/planner/types";

// The editor's arithmetic, without a form and without a database.
//
// These are the decisions an edit makes: which rows survive, what a cleared field means, and how the
// plan's days and the event's dates are kept from drifting apart.

// A one-line FormData, with a value that may be one field or many. Iterating a bare string would
// append it a character at a time — "Kyoto" arriving as "K" — which is exactly the kind of bug that
// looks like the thing under test being wrong.
const form = (fields: Record<string, string | string[]>) => {
  const fd = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    for (const one of Array.isArray(value) ? value : [value]) fd.append(name, one);
  }
  return fd;
};

const event: PlannerEvent = {
  id: "e1",
  name: "Kyoto in spring",
  module: "travel",
  date: "2026-04-02",
  endDate: "2026-04-04",
  days: 3,
  place: "Kyoto",
  headcount: 4,
  currency: "ZAR",
  data: null,
  createdAt: "2026-01-01T00:00:00.000Z",
};

/* --------------------------------------------------------------------- rows */

describe("the rows of a day", () => {
  it("lines the fields up by position", () => {
    const items = itemsFromForm(
      form({
        itemTime: ["09:00", "13:00"],
        itemLabel: ["Breakfast", "Lunch"],
        itemDetail: ["Somewhere near", ""],
        itemCost: ["12", "20"],
        itemKind: ["food", "food"],
      }),
    );
    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({
      time: "09:00",
      label: "Breakfast",
      detail: "Somewhere near",
      cost: 12,
      // No basis field in the form means each, which is what every cost used to be.
      basis: "each",
      kind: "food",
    });
    expect(items[1].detail).toBeUndefined();
    expect(items[1].cost).toBe(20);
  });

  it("reads who pays a cost, and treats anything else as each", () => {
    const items = itemsFromForm(
      form({
        itemLabel: ["Room", "Dinner", "Taxi"],
        itemBasis: ["once", "nonsense"],
      }),
    );
    expect(items.map((i) => i.basis)).toEqual(["once", "each", "each"]);
  });

  it("treats a cleared label as a removed row", () => {
    const items = itemsFromForm(
      form({ itemLabel: ["Breakfast", "", "Dinner"], itemKind: ["food", "food", "food"] }),
    );
    expect(items.map((i) => i.label)).toEqual(["Breakfast", "Dinner"]);
  });

  it("drops the row a Remove button names, and keeps the others in order", () => {
    const items = itemsFromForm(
      form({
        itemLabel: ["One", "Two", "Three"],
        itemKind: ["activity", "activity", "activity"],
        removeItem: ["1"],
      }),
    );
    expect(items.map((i) => i.label)).toEqual(["One", "Three"]);
  });

  it("refuses a kind it does not know, rather than storing it", () => {
    const items = itemsFromForm(form({ itemLabel: ["Something"], itemKind: ["nonsense"] }));
    expect(items[0].kind).toBe("activity");
  });

  it("reads a blank cost as nothing rather than as NaN", () => {
    const items = itemsFromForm(form({ itemLabel: ["Free thing"], itemCost: [""], itemKind: ["rest"] }));
    expect(items[0].cost).toBe(0);
  });

  it("has nothing to say about an empty day", () => {
    expect(itemsFromForm(form({}))).toEqual([]);
  });
});

/* --------------------------------------------------------------------- days */

describe("the plan's days and the event's dates", () => {
  const pack = travelPlan({ name: "x", date: "2026-04-02", days: 5, headcount: 2, currency: "SGD" });

  it("trims when the trip gets shorter", () => {
    const days = fitDays(pack, 3);
    expect(days).toHaveLength(3);
    expect(days[0].title).toBe(pack.days?.[0].title);
  });

  it("extends when the trip gets longer, and the new days are honestly empty", () => {
    const days = fitDays(pack, 7);
    expect(days).toHaveLength(7);
    expect(days[6].title).toBe("Day 7");
    expect(days[6].items).toEqual([]);
    // Not a copy of a template day: a day nobody has planned yet.
    expect(days[6].note).toBeUndefined();
  });

  it("leaves a plan the right length alone", () => {
    expect(fitDays(pack, 5).map((d) => d.title)).toEqual(pack.days?.map((d) => d.title));
  });

  it("counts the last day from the first, inclusively", () => {
    expect(endDateFor("2026-04-02", 1)).toBe("2026-04-02");
    expect(endDateFor("2026-04-02", 10)).toBe("2026-04-11");
    expect(endDateFor("2026-04-02", 0)).toBe("2026-04-02");
  });

  it("starts a blank day at day one when there is nothing to go on", () => {
    expect(blankDay("First base", 1)).toEqual({ city: "First base", title: "Day 1", items: [] });
  });
});

/* -------------------------------------------------------------- the event's own */

describe("the event's own fields", () => {
  it("takes a new name and new dates", () => {
    const { patch, days } = eventFields(
      form({ name: "Kyoto", date: "2026-05-01", endDate: "2026-05-03", place: "Kyoto", headcount: ["6"] }),
      event,
    );
    expect(patch).toMatchObject({ name: "Kyoto", date: "2026-05-01", endDate: "2026-05-03", place: "Kyoto", headcount: 6 });
    expect(days).toBe(3);
  });

  it("keeps the old value when a date is not a date", () => {
    const { patch } = eventFields(form({ date: "next Tuesday", endDate: "2026-13-45" }), event);
    expect(patch.date).toBe(event.date);
    expect(patch.endDate).toBe(event.date);
  });

  it("refuses an end before the start", () => {
    const { patch, days } = eventFields(form({ date: "2026-05-10", endDate: "2026-05-01" }), event);
    expect(patch.endDate).toBe("2026-05-10");
    expect(days).toBe(1);
  });

  it("keeps the name it had rather than blanking it", () => {
    expect(eventFields(form({ name: "   " }), event).patch.name).toBe(event.name);
  });

  it("will not take a negative or absurd headcount", () => {
    expect(eventFields(form({ headcount: ["-5"] }), event).patch.headcount).toBe(0);
    expect(eventFields(form({ headcount: ["999999999"] }), event).patch.headcount).toBe(100_000);
    expect(eventFields(form({ headcount: ["not a number"] }), event).patch.headcount).toBe(0);
  });

  it("takes a currency the app offers, however it was written", () => {
    expect(eventFields(form({ currency: "CNY" }), event).patch.currency).toBe("CNY");
    expect(eventFields(form({ currency: "cny" }), event).patch.currency).toBe("CNY");
  });

  it("keeps the currency it had rather than storing one nobody knows", () => {
    // An unknown code would print figures with no symbol at all, which reads as a bug rather than as
    // a currency. Same bargain as a mistyped date: the field is ignored, the rest of the form is not.
    expect(eventFields(form({ currency: "XYZ" }), event).patch.currency).toBe(event.currency);
    expect(eventFields(form({ currency: "" }), event).patch.currency).toBe(event.currency);
    expect(eventFields(form({}), event).patch.currency).toBe(event.currency);
  });
});

/* ------------------------------------------------------------------- sanity */

describe("what the editor writes", () => {
  it("is the plan the renderers read, so a save and a page agree", () => {
    const pack = travelPlan({ name: "x", date: "2026-04-02", days: 4, headcount: 2, currency: "SGD" });
    const saved: TripPack = { ...pack, days: fitDays(pack, 2) };
    // Every field a renderer reaches for is still there after an edit.
    for (const key of ["days", "budget", "packing", "bookings"] as const) {
      expect(saved[key], key).toBeTruthy();
    }
  });
});
