import { describe, expect, it } from "vitest";
import {
  blankDay,
  budgetFromForm,
  endDateFor,
  eventFields,
  fitDays,
  itemsFromForm,
  lodgingFromForm,
  refFromForm,
  rosterFromForm,
  scopeIdsFromForm,
  targetFromForm,
  undoPointOf,
  undoSwap,
  withMoneyCategories,
} from "@/lib/planner/edit";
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
    expect(items[0]).toMatchObject({
      time: "09:00",
      label: "Breakfast",
      detail: "Somewhere near",
      cost: 12,
      // No basis field in the form means each, which is what every cost used to be.
      basis: "each",
      kind: "food",
    });
    // Every block is given an identity the first time it is saved through a form, and keeps it after.
    expect(items[0].id).toMatch(/^block-/);
    expect(items[1].detail).toBeUndefined();
    expect(items[1].cost).toBe(20);
  });

  it("keeps the identity a row was posted with, rather than minting a new one", () => {
    const items = itemsFromForm(form({ itemId: ["block-abc"], itemLabel: ["Walk"] }));
    expect(items[0].id).toBe("block-abc");
    expect(itemsFromForm(form({ itemLabel: ["Walk"] }))[0].id).toMatch(/^block-/);
  });

  it("reads which part of the day a row sits in, and reads anything else as no time at all", () => {
    const items = itemsFromForm(
      form({ itemLabel: ["Walk", "Dinner", "Sleep"], itemSlot: ["morning", "evening", "nonsense"] }),
    );
    expect(items.map((i) => i.slot)).toEqual(["morning", "evening", undefined]);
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

/* ------------------------------------------------------------- who a line is for */

describe("the lines that are only for some of them", () => {
  it("reads a set of people, and reads Everyone as no set at all", () => {
    const items = itemsFromForm(
      form({
        itemLabel: ["Room", "Dinner"],
        itemKind: ["rest", "food"],
        "itemScopeMode-0": ["some"],
        "itemScope-0": ["p1", "p2"],
        "itemScopeMode-1": ["all"],
        "itemScope-1": ["p3"],
      }),
    );
    expect(items[0].participants).toEqual({ participantIds: ["p1", "p2"] });
    // Everyone is the absence of a set rather than a list of everybody: a line with no set is live,
    // so somebody added to the trip tomorrow is on it. sets.ts keeps that distinction and this is
    // where the form has to honour it.
    expect(items[1].participants).toBeUndefined();
  });

  it("keeps a set with nobody in it, which is a line that costs nothing", () => {
    const items = itemsFromForm(form({ itemLabel: ["Ticket"], "itemScopeMode-0": ["some"] }));
    expect(items[0].participants).toEqual({ participantIds: [] });
  });

  it("does not repeat a person who was ticked twice", () => {
    const items = itemsFromForm(
      form({ itemLabel: ["Taxi"], "itemScopeMode-0": ["some"], "itemScope-0": ["p1", "p1", "p2"] }),
    );
    expect(items[0].participants).toEqual({ participantIds: ["p1", "p2"] });
  });

  it("carries an allocation through a save rather than dropping it", () => {
    // A hand-written pack can say how a set divides. The editor does not offer it — basis already
    // answers that for everybody the form can express — so the least it can do is not lose it.
    expect(itemsFromForm(form({ itemLabel: ["Taxi"], itemAllocation: ["equal"] }))[0].allocation).toBe("equal");
    expect(itemsFromForm(form({ itemLabel: ["Taxi"] }))[0].allocation).toBeUndefined();
    expect(itemsFromForm(form({ itemLabel: ["Taxi"], itemAllocation: ["nonsense"] }))[0].allocation).toBeUndefined();
  });

  it("reads the room's people from the same form as its price", () => {
    const room = lodgingFromForm(
      form({ lodgingCost: ["2400"], lodgingBasis: ["once"], lodgingScopeMode: ["some"], lodgingScope: ["p1", "p2"] }),
      "The house",
    );
    expect(room).toMatchObject({
      place: "The house",
      cost: 2400,
      basis: "once",
      participants: { participantIds: ["p1", "p2"] },
    });
    expect(lodgingFromForm(form({}), "The house")?.participants).toBeUndefined();
  });
});

/* ------------------------------------------------------------------- the roster */

describe("who is coming", () => {
  const pack: TripPack = {
    ...travelPlan({ name: "x", date: "2026-04-02", days: 2, headcount: 3, currency: "SGD" }),
    participants: [
      { id: "p1", name: "Sage" },
      { id: "p2", name: "Tom" },
      { id: "p3", name: "Dev" },
    ],
    party: { participantIds: ["p1", "p2", "p3"] },
    groups: [{ id: "g", name: "pair", participantIds: ["p1", "p2"] }],
    days: [
      {
        city: "Somewhere",
        title: "Day one",
        items: [{ label: "The room", cost: 900, basis: "once", participants: { participantIds: ["p1", "p2"] } }],
      },
    ],
  };

  it("renames somebody without changing who they are", () => {
    const { pack: next, headcount } = rosterFromForm(
      form({ participantId: ["p1", "p2", "p3"], participantName: ["Sage", "Thomas", "Dev"] }),
      pack,
    );
    expect(next.participants?.map((p) => p.id)).toEqual(["p1", "p2", "p3"]);
    expect(next.participants?.[1].name).toBe("Thomas");
    // And the line that named p2 still names p2, which is the whole reason costs refer to ids.
    expect(next.days[0].items?.[0].participants?.participantIds).toEqual(["p1", "p2"]);
    expect(headcount).toBe(3);
  });

  it("keeps a name that was only cleared of its spaces", () => {
    const { pack: next } = rosterFromForm(form({ participantId: ["p1"], participantName: ["   "] }), pack);
    expect(next.participants?.[0].name).toBe("Sage");
  });

  it("keeps an email only when it looks like one", () => {
    // p1 gets a good address, p2 a typo that cannot be one, p3 an empty field.
    const { pack: next } = rosterFromForm(
      form({
        participantId: ["p1", "p2", "p3"],
        participantName: ["Sage", "Tom", "Dev"],
        participantEmail: ["sage@example.com", "not-an-email", ""],
      }),
      pack,
    );
    expect(next.participants?.[0].email).toBe("sage@example.com");
    // A field that cannot be an address is a typo, not a decision: the row keeps what it had.
    expect(next.participants?.[1].email).toBeUndefined();
    expect(next.participants?.[2].email).toBeUndefined();
  });

  it("clears an email by clearing the field, and takes one on a brand new row", () => {
    const withEmail = { ...pack, participants: [{ id: "p1", name: "Sage", email: "old@example.com" }] };
    const { pack: cleared } = rosterFromForm(
      form({ participantId: ["p1"], participantName: ["Sage"], participantEmail: [""] }),
      withEmail,
    );
    expect(cleared.participants?.[0].email).toBeUndefined();

    const { pack: added } = rosterFromForm(
      form({ participantId: ["p1", ""], participantName: ["Sage", "New"], participantEmail: ["", "new@example.com"] }),
      withEmail,
    );
    expect(added.participants?.[1].email).toBe("new@example.com");
  });

  it("takes a removed person out of every set they were in", () => {
    const { pack: next, headcount } = rosterFromForm(
      form({ participantId: ["p1", "p2", "p3"], participantName: ["Sage", "Tom", "Dev"], removeParticipant: ["1"] }),
      pack,
    );
    expect(next.participants?.map((p) => p.id)).toEqual(["p1", "p3"]);
    expect(next.party?.participantIds).toEqual(["p1", "p3"]);
    expect(next.groups?.[0].participantIds).toEqual(["p1"]);
    expect(next.days[0].items?.[0].participants?.participantIds).toEqual(["p1"]);
    expect(headcount).toBe(2);
  });

  it("gives a row that has just been added an identity of its own", () => {
    const { pack: next, headcount } = rosterFromForm(
      form({ participantId: ["p1", ""], participantName: ["Sage", "New"] }),
      pack,
    );
    expect(headcount).toBe(2);
    expect(next.participants?.[1]).toMatchObject({ name: "New" });
    expect(next.participants?.[1].id).toMatch(/^person-/);
  });

  it("allows a trip with nobody on it, which is a plan rather than a mistake", () => {
    const { pack: next, headcount } = rosterFromForm(
      form({ participantId: ["p1"], removeParticipant: ["0"] }),
      pack,
    );
    expect(next.participants).toEqual([]);
    expect(next.party?.participantIds).toEqual([]);
    expect(headcount).toBe(0);
    expect(next.rosterModel).toBe("sets-v1");
  });

  it("turns a pack that only had a headcount into one that names people", () => {
    // What the editor does the first time somebody saves the card on an event made before sets: the
    // anonymous slots it was showing become the roster, keeping the ids it was already dividing by.
    const legacy = travelPlan({ name: "x", date: "2026-04-02", days: 2, headcount: 3, currency: "SGD" });
    const { pack: next, headcount } = rosterFromForm(
      form({ participantId: ["legacy-person-1"], participantName: ["Me"] }),
      legacy,
    );
    expect(next.rosterModel).toBe("sets-v1");
    expect(next.participants).toEqual([{ id: "legacy-person-1", name: "Me" }]);
    expect(headcount).toBe(1);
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

  it("leaves the count alone when the form has no headcount field at all", () => {
    // The field goes away once the plan has a roster, because the list decides who is coming — and a
    // missing field read as a number is how saving a new name would quietly empty the trip.
    const { patch } = eventFields(form({ name: "Kyoto" }), event);
    expect("headcount" in patch).toBe(false);
    expect(eventFields(form({ headcount: [""] }), event).patch.headcount).toBe(0);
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

/* ------------------------------------------------------------------- the board */

describe("where a block is, and where it is going", () => {
  it("reads the position a card was drawn at", () => {
    expect(refFromForm(form({ fromDay: "2", fromIndex: "1" }))).toEqual({ day: 2, index: 1 });
    expect(refFromForm(form({ fromDay: "pool", fromIndex: "0" }))).toEqual({ day: "pool", index: 0 });
  });

  it("refuses a position that is not there rather than reading it as the first one", () => {
    // `Number("")` is zero. A missing index read as zero does not fail — it moves the wrong block,
    // which is worse, so a position that was not posted is refused.
    expect(refFromForm(form({ fromDay: "2" }))).toBeNull();
    expect(refFromForm(form({ fromDay: "2", fromIndex: "" }))).toBeNull();
    expect(refFromForm(form({ fromIndex: "1" }))).toBeNull();
    expect(refFromForm(form({ fromDay: "kitchen", fromIndex: "1" }))).toBeNull();
    expect(refFromForm(form({ fromDay: "2", fromIndex: "-1" }))).toBeNull();
  });

  it("reads an absent position as the end of the row, not the front of it", () => {
    // The bug a browser found: every Move to in the menu put its block at the TOP of the row, because
    // a missing `toAt` field arrived as the number zero. Zero and absent are different answers.
    expect(targetFromForm(form({ toDay: "1", toSlot: "morning" }))).toEqual({
      day: 1,
      slot: "morning",
      at: undefined,
    });
    expect(targetFromForm(form({ toDay: "1", toSlot: "morning", toAt: "" }))).toMatchObject({ at: undefined });
    expect(targetFromForm(form({ toDay: "1", toSlot: "morning", toAt: "0" }))).toMatchObject({ at: 0 });
    expect(targetFromForm(form({ toDay: "1", toSlot: "morning", toAt: "2" }))).toMatchObject({ at: 2 });
    expect(targetFromForm(form({ toDay: "1", toSlot: "morning", toAt: "halfway" }))).toMatchObject({
      at: undefined,
    });
  });

  it("reads the tray and the rows, and an unknown row as no row at all", () => {
    expect(targetFromForm(form({ toDay: "pool" }))).toEqual({ day: "pool" });
    expect(targetFromForm(form({ toDay: "0" }))).toMatchObject({ slot: null });
    expect(targetFromForm(form({ toDay: "0", toSlot: "nonsense" }))).toMatchObject({ slot: null });
    expect(targetFromForm(form({ toDay: "0", toSlot: "evening" }))).toMatchObject({ slot: "evening" });
    expect(targetFromForm(form({}))).toBeNull();
  });

  it("reads a block's people, and tells everybody apart from nobody", () => {
    // The mode is what tells them apart. Without it, a form with every box unticked would read the
    // same as one that was never asked, and the second of those means nobody is on the block.
    expect(scopeIdsFromForm(form({ whoMode: "all", whoId: ["p1", "p2"] }))).toBeNull();
    expect(scopeIdsFromForm(form({ whoMode: "some", whoId: ["p1", "p2"] }))).toEqual(["p1", "p2"]);
    expect(scopeIdsFromForm(form({ whoMode: "some" }))).toEqual([]);
    expect(scopeIdsFromForm(form({ whoId: ["p1"] }))).toBeNull();
    expect(scopeIdsFromForm(form({ whoMode: "some", whoId: ["p1", "p1", ""] }))).toEqual(["p1"]);
  });
});

/* ------------------------------------------------------------------- the money */

describe("the numbers the budget is judged against", () => {
  it("reads a target, a flight estimate and a daily pad", () => {
    expect(budgetFromForm(form({ target: "2500", flights: "4800", buffer: "120" }))).toMatchObject({
      targetPerPerson: 2500,
      flightsPerPerson: 4800,
      bufferPerDay: 120,
    });
  });

  it("leaves a number the form does not mention exactly as it was", () => {
    // A page that shows two of the three, or a form that grows a field later, must not clear the third
    // by saying nothing about it.
    const current = { targetPerPerson: 2500, flightsPerPerson: 4800, bufferPerDay: 120 };
    expect(budgetFromForm(form({ buffer: "200" }), current)).toMatchObject({
      targetPerPerson: 2500,
      flightsPerPerson: 4800,
      bufferPerDay: 200,
    });
  });

  it("reads a cleared box as nothing, which is what no target means", () => {
    const current = { targetPerPerson: 2500, flightsPerPerson: 4800 };
    expect(budgetFromForm(form({ target: "" }), current).targetPerPerson).toBe(0);
    expect(budgetFromForm(form({ target: "   " }), current).targetPerPerson).toBe(0);
  });

  it("refuses a negative or a word rather than storing it", () => {
    expect(budgetFromForm(form({ target: "-100" })).targetPerPerson).toBe(0);
    expect(budgetFromForm(form({ flights: "lots" })).flightsPerPerson).toBe(0);
    expect(budgetFromForm(form({ buffer: "12.345" })).bufferPerDay).toBe(12.35);
  });

  it("keeps the categories and the flight scope, which are not its business", () => {
    const current = {
      categories: [{ id: "fun", label: "Fun", color: "#654321" }],
      flightsParticipants: { participantIds: ["p1"] },
      targetPerPerson: 100,
    };
    const after = budgetFromForm(form({ target: "200" }), current);
    expect(after.categories).toEqual(current.categories);
    expect(after.flightsParticipants).toEqual({ participantIds: ["p1"] });
    expect(after.targetPerPerson).toBe(200);
  });

  it("gives a flight estimate somewhere to land when the budget has no Flights line", () => {
    // computeBudget() counts flights only into a category claiming their source. Without one the
    // figure sits in the pack and appears in no total, which is the one failure this project refuses
    // to allow quietly — and a form can now cause it.
    const after = withMoneyCategories({ flightsPerPerson: 4800, categories: [{ id: "fun", label: "Fun", color: "#654321" }] });
    expect(after.categories?.map((c) => c.id)).toEqual(["fun", "flights"]);
    expect(after.categories?.find((c) => c.id === "flights")?.source).toBe("flights");
  });

  it("does not add a line that is already claimed, or a second one on the next save", () => {
    const already = {
      flightsPerPerson: 100,
      categories: [{ id: "air", label: "Air", color: "#111111", source: "flights" as const }],
    };
    expect(withMoneyCategories(already).categories).toEqual(already.categories);

    const buffer = withMoneyCategories({ bufferPerDay: 50, categories: [] });
    expect(withMoneyCategories(buffer).categories).toHaveLength(1);
  });

  it("takes a free id rather than making two categories with one id", () => {
    const taken = withMoneyCategories({
      bufferPerDay: 50,
      categories: [{ id: "buffer", label: "A category somebody named buffer", color: "#222222" }],
    });
    expect(taken.categories?.map((c) => c.id)).toEqual(["buffer", "buffer-2"]);
    expect(taken.categories?.[1].source).toBe("buffer");
  });

  it("takes the even-split comparison as a choice, and leaves it alone when the form says nothing", () => {
    // The form always says which way the box stands: a hidden "off" under a box that adds "on",
    // so an unticked box is an answer rather than an absence.
    expect(budgetFromForm(form({ evenSplit: ["off", "on"] }))).toMatchObject({ evenSplit: true });
    expect(budgetFromForm(form({ evenSplit: ["off"] }))).toMatchObject({ evenSplit: false });
    // And a form that does not ask at all leaves the plan's own answer exactly as it was.
    expect(budgetFromForm(form({}), { evenSplit: true }).evenSplit).toBe(true);
    expect(budgetFromForm(form({}), { evenSplit: false }).evenSplit).toBe(false);
  });

  it("leaves an empty budget exactly as it found it", () => {
    const quiet = { targetPerPerson: 100, categories: [{ id: "fun", label: "Fun", color: "#654321" }] };
    expect(withMoneyCategories(quiet)).toEqual(quiet);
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

/* --------------------------------------------------------------- the way back */

describe("the way back", () => {
  // A row a write has been through: the plan as it is, the plan as it was, and the two figures that
  // move with a plan write. No form, no session, no database — this is the whole of undo.
  const was = {
    days: [{ city: "Kyoto", title: "Day 1", items: [{ id: "b-room", label: "The room", cost: 400 }] }],
  };
  const now = { days: [{ city: "Kyoto", title: "Day 1", items: [] }] };
  const row = {
    data: now,
    endDate: "2026-04-06",
    headcount: 6,
    undoPoint: { data: was, endDate: "2026-04-04", headcount: 4 },
  };

  it("reads the point a row carries", () => {
    expect(undoPointOf(row)).toEqual({ data: was, endDate: "2026-04-04", headcount: 4 });
  });

  it("has nothing to undo for a row carrying no point, or one it cannot read", () => {
    expect(undoPointOf({ undoPoint: null })).toBeNull();
    expect(undoPointOf({ undoPoint: undefined })).toBeNull();
    expect(undoPointOf({})).toBeNull();
    // A point with a field missing would be written back as an event with a hole in it, and a
    // half-restored plan is worse than one nothing happened to.
    expect(undoPointOf({ undoPoint: { endDate: "2026-04-04", headcount: 4 } })).toBeNull();
    expect(undoPointOf({ undoPoint: { data: now, headcount: 4 } })).toBeNull();
    expect(undoPointOf({ undoPoint: { data: now, endDate: "2026-04-04", headcount: "four" } })).toBeNull();
    expect(undoPointOf({ undoPoint: "yesterday" })).toBeNull();
  });

  it("puts the plan, the last day and the count back, and keeps what it replaced", () => {
    expect(undoSwap(row)).toEqual({
      data: was,
      endDate: "2026-04-04",
      headcount: 4,
      // The other half: the change that was just undone is now the thing to undo.
      undoPoint: { data: now, endDate: "2026-04-06", headcount: 6 },
    });
  });

  it("is its own inverse: applying it twice is exactly where you started", () => {
    const once = { ...row, ...undoSwap(row) };
    const twice = { ...once, ...undoSwap(once) };
    // Without this, a swap that did nothing at all would pass the line below while proving nothing.
    expect(once).not.toEqual(row);
    // Not "the same plan" — the same row, down to the last key: there is no third state for a swap
    // to leave anything in, which is what makes redo free rather than a second mechanism.
    expect(twice).toEqual(row);
  });

  it("has nothing to put back for a plan nobody has changed", () => {
    expect(undoSwap({ data: now, endDate: "2026-04-06", headcount: 6, undoPoint: null })).toBeNull();
  });
});
