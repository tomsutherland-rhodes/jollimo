import { describe, expect, it } from "vitest";
import { computeBudget, groupBudgets, scalingRows } from "@/lib/planner/budget";
import { answeredIds, dayShare, headcount, isShared, itemBasis, itemShares, lodgingBasis, participantShares, perPersonShare, scopedParticipantIds, stillToAnswer } from "@/lib/planner/money";
import { buildTrip } from "@/lib/planner/trip";
import { errorsOnly, validatePack } from "@/lib/planner/validate";
import type { TripPack } from "@/lib/planner/types";
import { addParticipants, allMembers, consensusOf, intersectMembers, membershipOf, removeParticipant, resolveMembers, resizeRoster, scopeFor, selectedMembers, subtractMembers, unionMembers, viewerParticipant, withAgreement } from "@/lib/planner/sets";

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

describe("set-scoped allocation", () => {
  const participants = [
    { id: "p1", name: "A" },
    { id: "p2", name: "B" },
    { id: "p3", name: "C" },
    { id: "p4", name: "D" },
    { id: "p5", name: "E" },
  ];

  it("splits a fixed shared amount only across its explicit subset", () => {
    const result = participantShares(900, ["p1", "p2", "p3"], { allocation: "equal" });
    expect(result).toEqual({ p1: 300, p2: 300, p3: 300 });
    expect(Object.keys(result)).not.toContain("p4");
  });

  it("charges a per-person amount only to set members", () => {
    expect(participantShares(120, ["p2", "p5"], { allocation: "per-person" })).toEqual({ p2: 120, p5: 120 });
  });

  it("deduplicates memberships and safely ignores ids outside the universe", () => {
    expect(scopedParticipantIds(participants.map((p) => p.id), { participantIds: ["p1", "p1", "stranger"] })).toEqual(["p1"]);
  });

  // Five people with overlapping scopes: a meal shared by four, a room shared by three, and a ticket
  // one person buys for themselves.
  const fivePeople = () =>
    pack({
      participants,
      party: { participantIds: participants.map((p) => p.id) },
      friends: 4,
      you: 1,
      budget: {
        // A room needs a category claiming lodging before it reaches the total at all — validate.ts
        // says so out loud now — and the ledger is built from the same figures as the total, so the
        // same is true of who owes what.
        categories: [
          { id: "stay", label: "Accommodation", color: "#17756b", source: "lodging" },
          { id: "fun", label: "Fun", color: "#654321" },
        ],
      },
      days: [{
        city: "Somewhere",
        title: "Day one",
        items: [
          { label: "Shared meal", cost: 500, cat: "fun", allocation: "equal", participants: { participantIds: ["p1", "p2", "p3", "p4"] } },
          { label: "Solo ticket", cost: 80, cat: "fun", allocation: "per-person", participants: { participantIds: ["p5"] } },
        ],
        lodging: { place: "House", cost: 600, allocation: "equal", participants: { participantIds: ["p1", "p2", "p3"] } },
      }],
    });

  it("charges each of them only for the lines they are on", () => {
    const b = computeBudget(buildTrip(fivePeople()));
    expect(b.byParticipant).toEqual({ p1: 500 / 4 + 600 / 3, p2: 500 / 4 + 600 / 3, p3: 500 / 4 + 600 / 3, p4: 500 / 4, p5: 80 });
  });

  it("keeps the ledger, the group total and the figure the pages print the same money", () => {
    // The ledger is the total kept per head, so the three have to agree. This is the assertion that
    // fails the moment one of them divides by a different number of people, or multiplies twice —
    // which is exactly how the overview came to print a group total under the words "per person".
    const T = buildTrip(fivePeople());
    const b = computeBudget(T);
    const ledger = Object.values(b.byParticipant).reduce((sum, amount) => sum + amount, 0);

    expect(ledger).toBeCloseTo(b.groupTotal, 6);
    expect(b.groupTotal).toBeCloseTo(b.total * b.people, 6);
    expect(b.people).toBe(T.people);
    expect(T.perPerson).toBe(Math.round(b.total));
    // The group total is the rounded per-person figure times the party, which is what gets printed:
    // 236 each for five people is 1,180, and every page says one of those two numbers.
    expect(T.totalGroup).toBe(Math.round(b.total) * b.people);
  });

  it("agrees with the budget on every day of a scoped trip", () => {
    // trip.ts and budget.ts are different code doing the same arithmetic, which is the arrangement
    // that drifts. The scoped case is where it drifted: trip.ts scoped against the whole roster and
    // then multiplied the result by it, so a subset's line was counted whole and the trip was
    // multiplied twice.
    const T = buildTrip(fivePeople());
    const b = computeBudget(T);
    T.days.forEach((day, i) => {
      expect(T.dayTotal(day), `day ${i + 1}`).toBeCloseTo(b.perDay[i].total, 6);
    });
  });
});

describe("dynamic set membership", () => {
  const roster = [
    { id: "p1", name: "Alex" },
    { id: "p2", name: "Bea" },
    { id: "p3", name: "Chris" },
  ];

  it("distinguishes a live all-members set from a selected snapshot", () => {
    const joined = [...roster, { id: "p4", name: "Dev" }];
    expect(resolveMembers(joined, allMembers()).map((p) => p.id)).toEqual(["p1", "p2", "p3", "p4"]);
    expect(resolveMembers(joined, selectedMembers(["p1", "p2", "p3"])).map((p) => p.id)).toEqual(["p1", "p2", "p3"]);
    expect(membershipOf().mode).toBe("all");
  });

  it("supports union, intersection, and difference over stable ids", () => {
    expect(unionMembers(["p1", "p2"], ["p2", "p3"])).toEqual({ mode: "selected", participantIds: ["p1", "p2", "p3"] });
    expect(intersectMembers(["p1", "p2"], ["p2", "p3"])).toEqual({ mode: "selected", participantIds: ["p2"] });
    expect(subtractMembers(["p1", "p2", "p3"], ["p2"])).toEqual({ mode: "selected", participantIds: ["p1", "p3"] });
  });

  it("keeps roster size and editable names dynamic while preserving IDs", () => {
    let plan = resizeRoster({ slug: "x", name: "x", year: 2026, startMonth: 1, startDay: 1, days: [], friends: 2, you: 1 }, 3);
    const ids = plan.participants!.map((p) => p.id);
    plan.participants![1].name = "Bea";
    plan = resizeRoster(plan, 4);
    expect(plan.participants).toHaveLength(4);
    expect(plan.participants![1]).toEqual({ id: ids[1], name: "Bea" });
    expect(plan.participants).toHaveLength(4);
  });

  it("purges a removed person from every explicit set but keeps empty planning blocks", () => {
    const plan: TripPack = {
      slug: "x", name: "x", year: 2026, startMonth: 1, startDay: 1,
      participants: roster,
      groups: [{ id: "g", name: "pair", participantIds: ["p1", "p2"] }, { id: "empty", name: "solo", participantIds: ["p3"] }],
      days: [{
        city: "x", title: "day", items: [{ label: "walk", participants: { participantIds: ["p3"] } }],
        lodging: { place: "inn", participants: { participantIds: ["p3"] } },
      }],
      bookings: [{ what: "train", participants: ["p3"] }],
      packing: [{ category: "bags", items: [{ text: "hat", participants: ["p3"] }] }],
      links: [{ label: "links", items: [{ title: "ticket", participants: ["p3"] }] }],
    };
    const removed = removeParticipant(plan, "p3");
    expect(removed.participants?.map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(removed.groups?.[1].participantIds).toEqual([]);
    expect(removed.days[0].items?.[0].participants?.participantIds).toEqual([]);
    expect(removed.days[0].lodging?.participants?.participantIds).toEqual([]);
    expect(removed.bookings?.[0].participants).toEqual([]);
    expect(removed.packing?.[0].items[0].participants).toEqual([]);
    expect(removed.links?.[0].items[0].participants).toEqual([]);
  });

  it("adding a participant expands live-all sets but leaves explicit groups alone", () => {
    const plan = addParticipants({ slug: "x", name: "x", year: 2026, startMonth: 1, startDay: 1, days: [], participants: roster, groups: [{ id: "g", name: "pair", participantIds: ["p1", "p2"] }] }, [{ id: "p4", name: "Dev" }]);
    expect(resolveMembers(plan.participants!, allMembers())).toHaveLength(4);
    expect(plan.groups?.[0].participantIds).toEqual(["p1", "p2"]);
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
    // No room and no flights, so there is no money without a category to land in. The day is spelled
    // out rather than inherited from pack(), whose default day has a room on it — which is itself the
    // case the next test covers.
    const quiet: TripPack = {
      ...pack({
        days: [
          {
            city: "Cape Town",
            title: "Day one",
            items: [{ label: "Dinner", cost: 300, kind: "food", cat: "fun" }],
          },
        ],
      }),
      budget: { categories: [{ id: "fun", label: "Fun", color: "#654321" }] },
    };
    expect(validatePack(quiet).filter((p) => p.level === "error")).toEqual([]);
  });

  it("is happy when the room does have a category to land in", () => {
    const withStay: TripPack = {
      ...pack(),
      budget: {
        categories: [
          { id: "stay", label: "Accommodation", color: "#17756b", source: "lodging" },
          { id: "fun", label: "Fun", color: "#654321" },
        ],
      },
    };
    expect(validatePack(withStay).filter((p) => p.level === "error")).toEqual([]);
  });

  it("says so for a room as well, because the ledger goes quiet with the total", () => {
    // The room had no such rule until the per-person ledger was built on the same figures. A test
    // asserting a share nobody was charged is what found it: five people, one room, and the money
    // missing from the total and from who owes what, with nothing said.
    const noStayCat: TripPack = {
      ...pack(),
      budget: { categories: [{ id: "fun", label: "Fun", color: "#654321" }] },
    };
    const problems = validatePack(noStayCat).map((p) => `${p.where}: ${p.message}`);
    expect(problems.join("\n")).toContain('no category with source "lodging"');
  });

  it("warns about a line scoped to nobody, which looks priced and costs nothing", () => {
    const nobodyOnIt: TripPack = {
      ...pack({
        participants: [{ id: "p1", name: "A" }],
        party: { participantIds: ["p1"] },
      }),
      budget: {
        categories: [
          { id: "stay", label: "Accommodation", color: "#17756b", source: "lodging" },
          { id: "fun", label: "Fun", color: "#654321" },
        ],
      },
      days: [
        {
          city: "Somewhere",
          title: "Day one",
          items: [{ label: "Ticket", cost: 50, participants: { participantIds: [] } }],
        },
      ],
    };
    const said = validatePack(nobodyOnIt).map((p) => `${p.level} ${p.where}: ${p.message}`).join("\n");
    expect(said).toContain("scoped to nobody");
    expect(computeBudget(buildTrip(nobodyOnIt)).total).toBe(0);
  });
});

/* ------------------------------------------------------------ breakaway budgets
 *
 * A budget line was never per block — it is per person underneath. A named set of people, a
 * group, has a budget of its own: their elements, added together. Nothing is re-priced and
 * nothing is scoped by the grouping, which is what these assert from both sides.
 */

describe("breakaway budgets for named groups", () => {
  // Four people. A dinner for everybody (100 each), a train for two of them (400, shared), and a
  // room for the same two (200, shared):
  //   tom / sage   100 + 200 + 100 = 400
  //   daniel/nikki 100
  const grouped = (over: Partial<TripPack> = {}): TripPack =>
    pack({
      you: 1,
      friends: 3,
      rosterModel: "sets-v1",
      participants: [
        { id: "tom", name: "Tom" },
        { id: "sage", name: "Sage" },
        { id: "daniel", name: "Daniel" },
        { id: "nikki", name: "Nikki" },
      ],
      party: { participantIds: ["tom", "sage", "daniel", "nikki"] },
      groups: [
        { id: "g-pair", name: "The pair", participantIds: ["tom", "sage"] },
        { id: "g-overlap", name: "Across the middle", participantIds: ["sage", "daniel"] },
      ],
      days: [
        {
          city: "Somewhere",
          title: "Day one",
          items: [
            { label: "Dinner", cost: 100, kind: "food", cat: "fun" },
            { label: "Train", cost: 400, basis: "once", kind: "transport", cat: "fun", participants: { participantIds: ["tom", "sage"] } },
          ],
          lodging: { place: "Hotel", cost: 200, basis: "once", participants: { participantIds: ["tom", "sage"] } },
        },
      ],
      ...over,
    });

  it("holds the per-person ledger by category, agreeing with the ledger it comes from", () => {
    const T = buildTrip(grouped());
    const b = computeBudget(T);

    expect(b.byParticipant).toEqual({ tom: 400, sage: 400, daniel: 100, nikki: 100 });

    // The elements by category add back to each person's own total: the two ledgers are the same
    // money, kept two ways, and this is the invariant a breakaway budget is built on.
    for (const id of ["tom", "sage", "daniel", "nikki"]) {
      const byCat = Object.values(b.byCatParticipant).reduce((sum, perCat) => sum + (perCat[id] ?? 0), 0);
      expect(byCat).toBe(b.byParticipant[id]);
    }
  });

  it("adds a group's elements into a combined budget of its own", () => {
    const T = buildTrip(grouped());
    const b = computeBudget(T);
    const byName = new Map(groupBudgets(T, b).map((group) => [group.name, group]));

    const pair = byName.get("The pair")!;
    expect(pair.members.map((member) => member.id)).toEqual(["tom", "sage"]);
    expect(pair.combined).toBe(800);
    // No even-split figure exists on a group, and none ever did anything but judge: the combined
    // budget and the members' own amounts are the whole of it. The shape is pinned so an even
    // column cannot come back without this line being read.
    expect(Object.keys(pair)).toEqual(["id", "name", "members", "combined", "rows"]);

    // The pair's own split: 600 of fun (two dinners and two train shares) over 200 of stay.
    const fun = pair.rows.find((row) => row.id === "fun");
    const stay = pair.rows.find((row) => row.id === "stay");
    expect(fun?.amount).toBe(600);
    expect(stay?.amount).toBe(200);
  });

  it("lets a person be in more than one configuration at once", () => {
    const T = buildTrip(grouped());
    const b = computeBudget(T);
    const across = groupBudgets(T, b).find((group) => group.name === "Across the middle")!;

    // Sage's 400 and Daniel's 100 — the same lines read a second way, not counted twice anywhere.
    expect(across.combined).toBe(500);
    expect(across.members.map((member) => member.amount)).toEqual([400, 100]);
  });

  it("groups against the party, not the roster, and drops a group nobody is in", () => {
    const T = buildTrip(
      grouped({
        party: { participantIds: ["tom", "sage", "daniel", "nikki", "grace"] },
        participants: [
          { id: "tom", name: "Tom" },
          { id: "sage", name: "Sage" },
          { id: "daniel", name: "Daniel" },
          { id: "nikki", name: "Nikki" },
          { id: "grace", name: "Grace" },
        ],
        groups: [
          { id: "g-strangers", name: "Strangers", participantIds: ["someone-else"] },
          { id: "g-pair", name: "The pair", participantIds: ["tom", "sage"] },
        ],
      }),
    );
    const b = computeBudget(T);

    const groups = groupBudgets(T, b);
    expect(groups.map((group) => group.name)).toEqual(["The pair"]);
    // Grace is on the roster and in no group: her lines are in the party's figures and in no
    // group's, which is the difference between a configuration and the trip.
    expect(groups[0].combined).toBe(800);
  });

  it("shows nothing when the plan names no groups", () => {
    const T = buildTrip(grouped({ groups: undefined }));
    expect(groupBudgets(T, computeBudget(T))).toEqual([]);
  });
});

/* ------------------------------------------------------------------ who's in
 *
 * A proposal and an answer are two different facts. The plan says who a thing is FOR — the room is for
 * the two of them — and each person says whether they are in. The answer wins, because it is theirs.
 * These are the money's half of that: what happens to a figure when somebody answers.
 */

describe("what people say about their own place on a block", () => {
  const named = (over: Partial<TripPack> = {}): TripPack =>
    pack({
      friends: 1,
      you: 1,
      rosterModel: "sets-v1",
      participants: [
        { id: "tom", name: "Tom" },
        { id: "sage", name: "Sage" },
      ],
      party: { participantIds: ["tom", "sage"] },
      ...over,
    });

  const withDinner = (answers?: Record<string, { in: boolean; by: "self" | "proxy" }>): TripPack =>
    named({
      days: [
        {
          city: "Cape Town",
          title: "Day one",
          items: [{ label: "Dinner", cost: 300, kind: "food", cat: "fun", answers }],
          lodging: { place: "Hotel", cost: 2000, basis: "once" },
        },
      ],
    });

  it("changes nothing at all until somebody answers", () => {
    // The bargain every backwards-compatible thing in this app makes: a plan written before people
    // could answer behaves exactly as it did.
    const one = withDinner();
    const T = buildTrip(one);
    expect(itemShares({ cost: 300, label: "Dinner" }, scopeFor(one))).toEqual({ tom: 300, sage: 300 });
    expect(T.perPerson).toBe(1300);
  });

  it("takes somebody out of a cost when they say they are out", () => {
    const packWith = withDinner({ sage: { in: false, by: "self" } });
    const T = buildTrip(packWith);
    // Sage is out of the dinner, so Tom pays it alone. The number that matters is that the money
    // follows the answer rather than the proposal.
    expect(
      itemShares({ cost: 300, label: "Dinner", answers: { sage: { in: false, by: "self" } } }, scopeFor(packWith)),
    ).toEqual({ tom: 300 });
    // 1000 of the room each, 300 of dinner for Tom alone.
    expect(computeBudget(T).byParticipant.tom).toBe(1300);
    expect(computeBudget(T).byParticipant.sage).toBe(1000);
  });

  it("puts somebody in a cost nobody proposed them for, when they say they are in", () => {
    // The other direction of the same rule. A thing proposed for Tom alone, and Sage says she is in:
    // she is in, and the money splits.
    const dinnerForTom = named({
      days: [
        {
          city: "Cape Town",
          title: "Day one",
          items: [
            {
              label: "Dinner",
              cost: 300,
              kind: "food",
              cat: "fun",
              basis: "once",
              participants: { participantIds: ["tom"] },
              answers: { sage: { in: true, by: "self" } },
            },
          ],
        },
      ],
    });
    const shares = itemShares(
      {
        label: "Dinner",
        cost: 300,
        basis: "once",
        participants: { participantIds: ["tom"] },
        answers: { sage: { in: true, by: "self" } },
      },
      scopeFor(dinnerForTom),
    );
    expect(shares).toEqual({ tom: 150, sage: 150 });
  });

  it("is what was proposed plus what people put themselves in for, minus the outs", () => {
    const scope = scopeFor(named());
    const answers = { tom: { in: true, by: "self" as const }, sage: { in: false, by: "self" as const } };

    expect(answeredIds(scope, ["tom", "sage"], answers)).toEqual(["tom"]);
    // Proposed for Tom alone: Sage's "out" is about a thing she was never on, so it changes nothing.
    expect(answeredIds(scope, ["tom"], answers)).toEqual(["tom"]);
    // Nothing proposed at all, and somebody says they are in: they are on it. The rule runs both ways.
    expect(answeredIds(scope, [], { sage: { in: true, by: "self" } })).toEqual(["sage"]);
    // And an empty answer set is the proposal, unchanged — the old behaviour, exactly.
    expect(answeredIds(scope, ["sage"], {})).toEqual(["sage"]);
  });

  it("ignores an answer from somebody who is not on the trip", () => {
    // A stale id from a roster that changed must not conjure a share for somebody who is not coming.
    const ghost = withDinner({ ghost: { in: true, by: "self" } });
    const shares = itemShares(
      { label: "Dinner", cost: 300, answers: { ghost: { in: true, by: "self" } } },
      scopeFor(ghost),
    );
    expect(Object.keys(shares)).toEqual(["tom", "sage"]);
  });

  it("says who it is still waiting on, and counts a proxy's answer as an answer", () => {
    const scope = scopeFor(named());
    const proposed = ["tom", "sage"];
    expect(stillToAnswer(scope, proposed, undefined)).toEqual(["tom", "sage"]);
    expect(stillToAnswer(scope, proposed, { tom: { in: true, by: "proxy" } })).toEqual(["sage"]);
    // Somebody who answered about a block they were not proposed for is not "waiting" on it.
    expect(stillToAnswer(scope, ["tom"], { sage: { in: true, by: "self" } })).toEqual(["tom"]);
  });

  it("keeps a proxy's answer distinguishable from the person's own", () => {
    // The plan is allowed to say "Sage is out, and Sage said so" — and to say when it was somebody
    // holding her link instead. That is the whole reason an answer is an object.
    const theirs = withDinner({ sage: { in: false, by: "self" } });
    const byProxy = withDinner({ sage: { in: false, by: "proxy" } });
    expect(errorsOnly(validatePack(theirs))).toEqual([]);
    expect(errorsOnly(validatePack(byProxy))).toEqual([]);
    expect(theirs.days?.[0].items?.[0].answers?.sage.by).toBe("self");
    expect(byProxy.days?.[0].items?.[0].answers?.sage.by).toBe("proxy");
  });

  it("refuses an answer from somebody outside the roster, the same way money never lands nowhere", () => {
    const messages = (p: TripPack) => errorsOnly(validatePack(p)).map((problem) => problem.message).join("\n");
    // answeredIds() ignores a stranger, so nothing would LOOK wrong — the answer would simply count
    // for nothing while the page appeared to have recorded it. That is why this is an error.
    expect(messages(withDinner({ ghost: { in: true, by: "self" } }))).toContain("outside the trip roster");
    expect(messages(withDinner({ sage: { in: true, by: "somebody" as "self" } }))).toContain(
      "nobody can be said to have given",
    );
  });
});

/* ------------------------------------------------------------------ the agreement
 *
 * The plan is settled when everybody named on it has agreed, and the itinerary publishes only
 * then. A pack that names nobody has nobody to ask, and is settled the moment it exists — which
 * is what keeps every plan written before this existed behaving exactly as it always did.
 */

describe("the agreement", () => {
  const named = (over: Partial<TripPack> = {}): TripPack =>
    pack({
      you: 1,
      friends: 3,
      rosterModel: "sets-v1",
      participants: [
        { id: "tom", name: "Tom", email: "tom@example.com" },
        { id: "sage", name: "Sage" },
        { id: "daniel", name: "Daniel" },
        { id: "nikki", name: "Nikki" },
      ],
      party: { participantIds: ["tom", "sage", "daniel", "nikki"] },
      ...over,
    });

  it("settles a plan that names nobody, because there is nobody to ask", () => {
    expect(consensusOf(pack())).toEqual({ settled: true, agreed: [], waiting: [], agreedBy: {} });
  });

  it("remembers that an agreement came through somebody's link rather than from the person", () => {
    // The plan is allowed to say "everybody has agreed" and, when asked, "Sage's came from Tom".
    const theirs = withAgreement(named(), "sage", true, "proxy");
    expect(consensusOf(theirs).agreedBy.sage).toBe("proxy");
    expect(consensusOf(withAgreement(named(), "sage", true)).agreedBy.sage).toBe("self");

    // Taking it back takes the attribution with it, so a stale "by proxy" cannot outlive the agreement.
    const back = withAgreement(theirs, "sage", false, "proxy");
    expect(consensusOf(back).agreedBy.sage).toBeUndefined();
    expect(back.agreed).toEqual([]);
  });

  it("refuses an agreement for somebody who is not on the plan at all", () => {
    // withAgreement is the single write behind both doors, so this is where a stranger is stopped.
    const untouched = withAgreement(named(), "ghost", true);
    expect(untouched.agreed ?? []).toEqual([]);
  });

  it("waits on everybody named, and only on them", () => {
    // A stranger in the agreement list has agreed to nothing, and is not counted either way.
    const c = consensusOf(named({ agreed: ["tom", "sage", "stranger"] }));
    expect(c.settled).toBe(false);
    expect(c.agreed).toEqual(["tom", "sage"]);
    expect(c.waiting).toEqual(["daniel", "nikki"]);
  });

  it("publishes when the last person agrees", () => {
    expect(consensusOf(named({ agreed: ["tom", "sage", "daniel", "nikki"] })).settled).toBe(true);
  });

  it("finds the viewer by the email on their row, and nobody else", () => {
    expect(viewerParticipant(named(), "Tom@Example.com")?.id).toBe("tom");
    // Sage has no email on her row, so there is no press that is hers.
    expect(viewerParticipant(named(), "sage@example.com")).toBeNull();
    // An anonymous roster has no rows to find anybody on.
    expect(viewerParticipant(pack(), "tom@example.com")).toBeNull();
  });

  it("takes an agreement back with the person it belonged to", () => {
    const after = removeParticipant(named({ agreed: ["tom", "sage"] }), "tom");
    expect(after.agreed).toEqual(["sage"]);
    // Sage's agreement survived him; the two who never agreed are still waiting.
    expect(consensusOf(after).waiting).toEqual(["daniel", "nikki"]);
  });

  it("leaves the work they were looking after with nobody, rather than with a ghost", () => {
    // Being taken off the roster takes the agreement AND the jobs: a block that still says Tom is
    // looking after it would be a plan naming somebody who is not coming to do something.
    const withWork = named({
      days: [
        {
          city: "Cape Town",
          title: "Day one",
          items: [
            { id: "b1", label: "Book the boat", owner: "tom" },
            { id: "b2", label: "Bring the wine", owner: "sage" },
          ],
        },
      ],
    });
    const after = removeParticipant(withWork, "tom");
    expect(after.days[0].items?.[0].owner).toBeUndefined();
    expect(after.days[0].items?.[1].owner).toBe("sage");
  });

  it("holds the plan again when somebody new joins it, because they have agreed to nothing", () => {
    const everybody = named({ agreed: ["tom", "sage", "daniel", "nikki"] });
    expect(consensusOf(everybody).settled).toBe(true);

    const plusOne = addParticipants(everybody, [{ id: "grace", name: "Grace" }]);
    expect(consensusOf(plusOne).settled).toBe(false);
    expect(consensusOf(plusOne).waiting).toEqual(["grace"]);
    // Nobody else's agreement is disturbed by somebody arriving: the plan is held for the newcomer,
    // not re-opened for everybody.
    expect(consensusOf(plusOne).agreed).toEqual(["tom", "sage", "daniel", "nikki"]);
  });

  it("refuses an agreement from somebody who is not on the plan, or the same person twice", () => {
    // consensusOf() ignores both, so nothing on the page would look wrong — which is exactly why the
    // pack validator has to say it: an id that is on no row agreed to nothing, and a list that says
    // otherwise is a plan claiming a consensus it does not have.
    const stranger = validatePack(named({ agreed: ["tom", "ghost"] })).map((p) => `${p.where}: ${p.message}`);
    expect(stranger.join("\n")).toContain("agreed");
    expect(stranger.join("\n")).toContain("outside the trip roster");

    const twice = validatePack(named({ agreed: ["tom", "tom"] })).map((p) => p.message);
    expect(twice.join("\n")).toContain("only once in a set");

    expect(errorsOnly(validatePack(named({ agreed: ["tom", "sage"] })))).toEqual([]);
  });
});
