import { beforeEach, describe, expect, it, vi } from "vitest";

// Events and dates, without a database.
//
// The store is mocked rather than faked with a real connection, because these tests are about the
// shape of the row this app writes and the arithmetic it does with dates — not about Postgres. The
// one thing a mock cannot prove is that the live table accepts the row, and that is called out
// where it matters.

const h = vi.hoisted(() => ({
  inserted: [] as Record<string, unknown>[],
  rows: [] as Record<string, unknown>[],
}));

vi.mock("@/lib/store", () => ({
  getStore: async () => ({
    insert: async (_table: string, row: Record<string, unknown>) => {
      h.inserted.push(row);
      return row;
    },
    // The real store applies `where` as a database filter, so this one has to as well. A mock that
    // returns everything would make the "only your own events" test pass while proving nothing —
    // and the first version of this file did exactly that.
    list: async (_table: string, where: Record<string, unknown> = {}) =>
      h.rows.filter((r) => Object.entries(where).every(([k, v]) => r[k] === v)),
    findOne: async (_table: string, where: Record<string, unknown>) =>
      h.rows.find((r) => Object.entries(where).every(([k, v]) => r[k] === v)) ?? null,
    get: async (_table: string, id: string) => h.rows.find((r) => r.id === id) ?? null,
  }),
  newId: () => "11111111-2222-4333-8444-555555555555",
  now: () => "2026-10-08T00:00:00.000Z",
}));

const { addDays, dayCountBetween, dayLabel, daysToGo, isDate, longDate, shortDate, todayISO } =
  await import("@/lib/dates");
const { createEvent, eventFor, eventsFor, toPlannerEvent } = await import("@/lib/events");
const { packFor } = await import("@/lib/planner/fromEvent");

beforeEach(() => {
  h.inserted.length = 0;
  h.rows.length = 0;
});

/* ---------------------------------------------------------------------- dates */

describe("dates", () => {
  it("treats a date as a calendar date and not an instant", () => {
    // The failure this prevents: an event on the 8th becoming the 7th for anybody east of UTC.
    expect(todayISO(new Date("2026-10-07T20:00:00Z"))).toBe("2026-10-08");
    expect(todayISO(new Date("2026-10-07T15:59:00Z"))).toBe("2026-10-07");
  });

  it("counts whole days between dates, in both directions", () => {
    expect(daysToGo("2026-10-08", "2026-10-08")).toBe(0);
    expect(daysToGo("2026-10-09", "2026-10-08")).toBe(1);
    expect(daysToGo("2026-11-01", "2026-10-08")).toBe(24);
    expect(daysToGo("2026-10-01", "2026-10-08")).toBe(-7);
  });

  it("is not confused by a month boundary or a leap year", () => {
    expect(daysToGo("2026-11-01", "2026-10-31")).toBe(1);
    expect(daysToGo("2028-03-01", "2028-02-28")).toBe(2);
    expect(addDays("2028-02-28", 2)).toBe("2028-03-01");
  });

  it("counts a one-day event as one day, not zero", () => {
    expect(dayCountBetween("2026-10-08", "2026-10-08")).toBe(1);
    expect(dayCountBetween("2026-10-08", "2026-10-17")).toBe(10);
  });

  it("knows a real date from a plausible one", () => {
    expect(isDate("2026-10-08")).toBe(true);
    expect(isDate("2026-02-30")).toBe(false);
    expect(isDate("2026-13-01")).toBe(false);
    expect(isDate("08/10/2026")).toBe(false);
    expect(isDate("")).toBe(false);
  });

  it("says it in words", () => {
    expect(longDate("2026-11-27")).toBe("Friday, 27 November 2026");
    expect(shortDate("2026-11-27")).toBe("27 Nov 2026");
    expect(dayLabel(0)).toBe("Today");
    expect(dayLabel(1)).toBe("Tomorrow");
    expect(dayLabel(24)).toBe("24 days to go");
    expect(dayLabel(-3)).toBe("3 days ago");
  });
});

/* --------------------------------------------------------------------- events */

const row = {
  id: "aaaaaaaa-1111-4111-8111-111111111111",
  accountId: "acct-1",
  name: "Weekend away",
  type: "travel",
  date: "2026-10-08",
  endDate: "2026-10-10",
  place: "The coast",
  headcount: 4,
  purpose: "",
  target: null,
  currency: "SGD",
  hotWeather: false,
  data: null,
  publicToken: "abc123",
  createdAt: "2026-10-01T00:00:00.000Z",
};

describe("an event row", () => {
  it("reads the module out of the column called type", () => {
    expect(toPlannerEvent(row).module).toBe("travel");
  });

  it("takes its one word from the type, so a party made before the word existed still reads right", () => {
    // THE WORD USED TO BE WRITTEN ONLY WHEN THE PLAN WAS MADE, which meant every event created before
    // the type had one went on saying "whole trip" for ever — a party created last month is a party
    // today, and its stored plan has no opinion about it. packFor() asks the module instead.
    const party = { ...row, type: "party", data: { days: [{ city: "The garden", title: "The day", items: [] }] } };
    expect(packFor(toPlannerEvent(party)).copy?.words?.thing).toBe("party");

    // A pack that says its own word keeps it, whatever the type would have said.
    const said = { ...party, data: { ...party.data, copy: { words: { thing: "shindig" } } } };
    expect(packFor(toPlannerEvent(said)).copy?.words?.thing).toBe("shindig");

    // And travel still defaults to its own.
    expect(packFor(toPlannerEvent(row)).copy?.words?.thing).toBe("trip");
  });

  it("counts the days it runs, inclusive of both ends", () => {
    expect(toPlannerEvent(row).days).toBe(3);
  });

  it("treats a missing end date as a one-day event", () => {
    const one = toPlannerEvent({ ...row, endDate: null });
    expect(one.endDate).toBe(one.date);
    expect(one.days).toBe(1);
  });
});

describe("creating an event", () => {
  it("writes every column the table cannot do without", async () => {
    await createEvent({ accountId: "acct-1", name: "Weekend away", date: "2026-10-08", module: "travel" });
    const written = h.inserted[0];

    // public_token is the one column with no default, and the failure it causes is a 500 on the
    // create, so it is the one worth asserting by name.
    expect(typeof written.publicToken).toBe("string");
    expect(String(written.publicToken).length).toBeGreaterThan(0);
    for (const key of ["id", "accountId", "name", "type", "date", "endDate", "currency", "createdAt"]) {
      expect(written[key], key).toBeTruthy();
    }
  });

  it("makes a one-day event for a type with no default length", async () => {
    // A party is a day. It carries no defaultDays, so an event made with a date and nothing else is one
    // day — the module's silence is what says so.
    const event = await createEvent({ accountId: "acct-1", name: "Dinner", date: "2026-10-08", module: "party" });
    expect(event.endDate).toBe("2026-10-08");
    expect(event.days).toBe(1);
  });

  it("gives a trip a weekend, because the last-day field is behind More options", async () => {
    // Travel declares three days (module.ts), so a trip made from the first glance — a name and a start
    // date, no more — is a weekend rather than a single day somebody has to find the dates again to
    // stretch. The form can still set any range; this is only what happens when it is not asked.
    const event = await createEvent({ accountId: "acct-1", name: "Away", date: "2026-10-08", module: "travel" });
    expect(event.endDate).toBe("2026-10-10");
    expect(event.days).toBe(3);
  });

  it("takes the last day when the type spans", async () => {
    // A weekend away is a weekend before it is anything else, so the form asks for the last day and the
    // row and the seed are both built to it rather than one day plus six to add by hand.
    const event = await createEvent({
      accountId: "acct-1",
      name: "Long weekend",
      date: "2026-10-08",
      endDate: "2026-10-11",
      module: "travel",
    });
    expect(event.endDate).toBe("2026-10-11");
    expect(event.days).toBe(4);
    expect((h.inserted[0].data as { days: unknown[] }).days).toHaveLength(4);
  });

  it("drops a last day a one-day type cannot honour", async () => {
    // A party asked for a range would be a header claiming four days over a plan holding one, and the
    // header is the thing everybody reads first. The rule lives here rather than at each door.
    const event = await createEvent({
      accountId: "acct-1",
      name: "Gran's 80th",
      date: "2026-10-08",
      endDate: "2026-10-11",
      module: "party",
    });
    expect(event.endDate).toBe("2026-10-08");
    expect(event.days).toBe(1);
    expect((h.inserted[0].data as { days: unknown[] }).days).toHaveLength(1);
  });

  it("makes it as long as the type says its own type usually runs", async () => {    // A visit is a week, and the module says so rather than the form asking a fourth question. The row
    // is created seven days long and the seed is built for seven days, so the header and the plan
    // cannot disagree on the first screen.
    const event = await createEvent({
      accountId: "acct-1",
      name: "Ana comes to stay",
      date: "2026-10-08",
      module: "hosting",
    });
    expect(event.endDate).toBe("2026-10-14");
    expect(event.days).toBe(7);
    expect((h.inserted[0].data as { days: unknown[] }).days).toHaveLength(7);
  });

  it("does not name the optional columns an ordinary event has no facts for", async () => {
    // 0035 to 0037 say the same thing in their own headers: absent means absent fact, and a database
    // that has not had them keeps working. That was untrue while every insert carried `seated: false`,
    // because PostgREST refuses a row naming a column the table does not have — which is how creating
    // an event came to fail on the live database for everybody, with an error page and a digest.
    await createEvent({ accountId: "acct-1", name: "Dinner", date: "2026-10-08", module: "travel" });
    const written = h.inserted[0];

    expect("seated" in written).toBe(false);
    expect("passFeeOn" in written).toBe(false);
    expect("ticketed" in written).toBe(false);
  });

  it("writes them when they are true, and stops throwing the ticket answer away", async () => {
    // The create form asks "do people pay to come?" and the answer was accepted by createEvent and
    // never put in the row, so a ticketed event was indistinguishable from a free one.
    await createEvent({
      accountId: "acct-1",
      name: "A ticket night",
      date: "2026-10-08",
      module: "party",
      audience: "them",
      ticketed: true,
      seated: true,
      passFeeOn: true,
    });
    const written = h.inserted[0];

    expect(written.seated).toBe(true);
    expect(written.passFeeOn).toBe(true);
    expect(written.ticketed).toBe(true);
  });

  it("refuses an end date before the start", async () => {
    // The end cannot be earlier than the start, so it is not used: the event falls back to its type's
    // default length. Party has none, so this is one day — the point is that "backwards" never wins.
    const event = await createEvent({
      accountId: "acct-1",
      name: "Backwards",
      date: "2026-10-08",
      endDate: "2026-10-01",
      module: "party",
    });
    expect(event.endDate).toBe("2026-10-08");

    // And for a type with a default, the refusal falls through to that rather than to a negative span.
    const trip = await createEvent({
      accountId: "acct-1",
      name: "Backwards trip",
      date: "2026-10-08",
      endDate: "2026-10-01",
      module: "travel",
    });
    expect(trip.endDate).toBe("2026-10-10");
  });

  it("keeps the event type it is given, and has no default", async () => {
    // There is no default: the store writes whatever type it is handed, and the caller is the one that
    // checks it against the registry with moduleFor() first. Travel is registered — see
    // tests/modules.test.ts — so this asserts only that the name it is given is the name in the row.
    const event = await createEvent({
      accountId: "a",
      name: "n",
      date: "2026-10-08",
      module: "travel",
    });
    expect(event.module).toBe("travel");
    expect(h.inserted[0].type).toBe("travel");
  });
});

describe("reading events back", () => {
  it("only ever asks for the account's own events", async () => {
    h.rows.push(row, { ...row, id: "bbbbbbbb-2222-4222-8222-222222222222", accountId: "somebody-else" });
    const mine = await eventsFor("acct-1", "me@example.com");
    expect(mine.map((e) => e.id)).toEqual([row.id]);
  });

  it("cannot be asked for somebody else's event without their account", async () => {
    h.rows.push(row);
    expect(await eventFor(row.id, "somebody-else", "them@example.com")).toBeNull();
    expect(await eventFor(row.id, "acct-1", "me@example.com")).not.toBeNull();
  });

  it("hands back the soonest first", async () => {
    h.rows.push(
      { ...row, id: "c", date: "2026-12-01" },
      { ...row, id: "a", date: "2026-10-08" },
      { ...row, id: "b", date: "2026-11-01" },
    );
    expect((await eventsFor("acct-1", "me@example.com")).map((e) => e.id)).toEqual(["a", "b", "c"]);
  });
});
