import { beforeEach, describe, expect, it, vi } from "vitest";

// The editor's actions, with the store and the session faked.
//
// These are the parts a page render cannot check: who is allowed to write, what a write contains,
// and whether the event's dates and the plan's days stay in step when a day is added or removed.
// The store is mocked rather than pointed at the live database on purpose — this file asserts the
// shape of a write, and a write is the one thing a test should not do to production.

const h = vi.hoisted(() => ({
  updates: [] as { table: string; id: string; patch: Record<string, unknown> }[],
  event: null as Record<string, unknown> | null,
  session: null as { account: { id: string }; email: string } | null,
}));

vi.mock("@/lib/auth", () => ({
  getSession: async () => h.session,
}));

vi.mock("@/lib/store", () => ({
  getStore: async () => ({
    // The store's signature is update(table, id, patch). Getting that wrong here would have these
    // tests asserting against an argument list the app never uses.
    update: async (table: string, id: string, patch: Record<string, unknown>) => {
      h.updates.push({ table, id, patch });
      return patch;
    },
    findOne: async () => h.event,
    list: async () => (h.event ? [h.event] : []),
    insert: async (_t: string, row: unknown) => row,
  }),
  newId: () => "11111111-2222-4333-8444-555555555555",
  now: () => "2026-10-08T00:00:00.000Z",
}));

// redirect() throws in a real request. Here it just has to be observable, so the target can be
// asserted: half of every action's contract is where it sends you afterwards.
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));

const { addDay, deleteDay, saveDay, saveDetails } = await import("@/app/(app)/e/[id]/edit/actions");

const EVENT = {
  id: "e1",
  accountId: "acct-1",
  name: "Kyoto in spring",
  type: "travel",
  date: "2026-04-02",
  endDate: "2026-04-04",
  place: "",
  headcount: 4,
  purpose: "",
  target: null,
  currency: "ZAR",
  hotWeather: false,
  data: null,
  publicToken: "abc",
  createdAt: "2026-01-01T00:00:00.000Z",
};

// A one-line FormData. Numbers are allowed because a hidden field for an index is naturally written
// as one, and FormData would have coerced it anyway — the type said no and was right to.
const form = (fields: Record<string, string | number | (string | number)[]>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    for (const one of Array.isArray(v) ? v : [v]) fd.append(k, String(one));
  }
  return fd;
};

/** Run an action and hand back the path it redirected to, or null if it did not. */
async function landedOn(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return message.startsWith("REDIRECT ") ? message.slice("REDIRECT ".length) : null;
  }
}

beforeEach(() => {
  h.updates.length = 0;
  h.event = { ...EVENT };
  h.session = { account: { id: "acct-1" }, email: "somebody@example.com" };
});

/* --------------------------------------------------------------------- access */

describe("who may write", () => {
  it("sends somebody who is not signed in to the login page", async () => {
    h.session = null;
    expect(await landedOn(() => saveDay(form({ eventId: "e1", day: 0 })))).toBe("/login");
    expect(h.updates).toEqual([]);
  });

  it("sends somebody to their events when the event is not theirs", async () => {
    h.event = null; // getEvent() scopes by account, so somebody else's row is no row
    expect(await landedOn(() => saveDay(form({ eventId: "e1", day: 0 })))).toBe("/events");
    expect(h.updates).toEqual([]);
  });

  it("sends an event of another type back to its own page", async () => {
    h.event = { ...EVENT, type: "wedding" };
    expect(await landedOn(() => saveDay(form({ eventId: "e1", day: 0 })))).toBe("/e/e1");
    expect(h.updates).toEqual([]);
  });
});

/* ----------------------------------------------------------------- saving a day */

describe("saving a day", () => {
  it("writes the plan back with the day changed, and nothing else touched", async () => {
    await landedOn(() =>
      saveDay(
        form({
          eventId: "e1",
          day: "0",
          title: "Arrive in Osaka",
          city: "Osaka",
          note: "Nothing ambitious today.",
          lodgingPlace: "Hotel Grape",
          lodgingCost: "120",
          lodgingBasis: "once",
          itemTime: ["11:00"],
          itemLabel: ["Land"],
          itemDetail: ["Terminal 1"],
          itemCost: ["0"],
          itemKind: ["transport"],
        }),
      ),
    );

    expect(h.updates).toHaveLength(1);
    const { table, id, patch } = h.updates[0];
    expect(table).toBe("events");
    expect(id).toBe("e1");

    const days = (
      patch.data as {
        days: { items: { id?: string; label?: string }[]; title?: string; lodging?: unknown }[];
      }
    ).days;
    expect(days).toHaveLength(3);
    expect(days[0]).toMatchObject({ city: "Osaka", title: "Arrive in Osaka", note: "Nothing ambitious today." });
    // A room with no basis said is shared, which is the default that stops accommodation being
    // counted once per head.
    expect(days[0].lodging).toEqual({ place: "Hotel Grape", cost: 120, basis: "once" });
    expect(days[0].items).toHaveLength(1);
    expect(days[0].items[0]).toMatchObject({
      time: "11:00",
      label: "Land",
      detail: "Terminal 1",
      cost: 0,
      basis: "each",
      kind: "transport",
    });
    // A block that never had an id is given one the moment its day is saved, which is how a plan
    // written before blocks had identities acquires them.
    expect(String(days[0].items[0].id)).toMatch(/^block-/);
    // The other two days are the ones that were there.
    expect(days[1].title).toBeDefined();
    expect(days[2].title).toBeDefined();
  });

  it("keeps a block's identity when its row is saved again", async () => {
    // The id is what makes a move a move: without it, renaming a block here would make it a different
    // block to the board, and everything the board knows about where it has been would go with it.
    await landedOn(() =>
      saveDay(
        form({ eventId: "e1", day: "0", title: "One", city: "A", itemId: ["block-keep-me"], itemLabel: ["Renamed"] }),
      ),
    );
    const days = (h.updates[0].patch.data as { days: { items: { id?: string; label?: string }[] }[] }).days;
    expect(days[0].items[0]).toMatchObject({ id: "block-keep-me", label: "Renamed" });
  });

  it("puts a block in the part of the day the form says", async () => {
    await landedOn(() =>
      saveDay(
        form({ eventId: "e1", day: "0", title: "One", city: "A", itemLabel: ["Walk"], itemSlot: ["morning"] }),
      ),
    );
    const days = (h.updates[0].patch.data as { days: { items: { slot?: string }[] }[] }).days;
    expect(days[0].items[0].slot).toBe("morning");
  });

  it("does not touch the event's own columns when only a day changed", async () => {
    await landedOn(() => saveDay(form({ eventId: "e1", day: "0", title: "One", city: "A", itemLabel: [] })));
    expect(Object.keys(h.updates[0].patch)).toEqual(["data"]);
  });

  it("leaves lodging off a day that has none", async () => {
    await landedOn(() => saveDay(form({ eventId: "e1", day: "0", title: "One", city: "A", lodgingPlace: "" })));
    const days = (h.updates[0].patch.data as { days: Record<string, unknown>[] }).days;
    expect(days[0].lodging).toBeUndefined();
  });

  it("goes back to the day it saved", async () => {
    expect(await landedOn(() => saveDay(form({ eventId: "e1", day: "2", title: "Three", city: "C" })))).toBe(
      "/e/e1/edit#day-3",
    );
  });

  it("ignores a day that is not there", async () => {
    expect(await landedOn(() => saveDay(form({ eventId: "e1", day: "99" })))).toBe("/e/e1/edit");
    expect(h.updates).toEqual([]);
  });
});

/* ------------------------------------------------------------------- the dates */

describe("adding and removing days", () => {
  it("appends a day and moves the event's last day out to meet it", async () => {
    await landedOn(() => addDay(form({ eventId: "e1" })));

    const { patch } = h.updates[0];
    expect((patch.data as { days: unknown[] }).days).toHaveLength(4);
    // Three days from 2 April ended on the 4th; four days end on the 5th.
    expect(patch.endDate).toBe("2026-04-05");
  });

  it("removes a day and pulls the last day back in", async () => {
    await landedOn(() => deleteDay(form({ eventId: "e1", day: "1" })));

    const { patch } = h.updates[0];
    expect((patch.data as { days: unknown[] }).days).toHaveLength(2);
    expect(patch.endDate).toBe("2026-04-03");
  });

  it("never leaves a trip with no days", async () => {
    // Delete the same day three times over, as three separate requests would.
    await landedOn(() => deleteDay(form({ eventId: "e1", day: "0" })));
    const twoDays = (h.updates[0].patch.data as { days: unknown[] }).days;
    h.event = { ...EVENT, data: { ...(h.updates[0].patch.data as object) } };

    h.updates.length = 0;
    await landedOn(() => deleteDay(form({ eventId: "e1", day: "0" })));
    h.event = { ...EVENT, data: { ...(h.updates[0].patch.data as object) } };

    h.updates.length = 0;
    await landedOn(() => deleteDay(form({ eventId: "e1", day: "0" })));
    const last = (h.updates[0].patch.data as { days: unknown[] }).days;

    expect(twoDays).toHaveLength(2);
    expect(last).toHaveLength(1);
    expect(h.updates[0].patch.endDate).toBe("2026-04-02");
  });
});

describe("saving the event's own fields", () => {
  it("writes the columns and re-fits the plan to the new length", async () => {
    await landedOn(() =>
      saveDetails(form({ eventId: "e1", name: "Kyoto", date: "2026-04-02", endDate: "2026-04-06", headcount: "6" })),
    );

    const { patch } = h.updates[0];
    expect(patch).toMatchObject({ name: "Kyoto", date: "2026-04-02", endDate: "2026-04-06", headcount: 6 });
    // Five days of dates, so five days of plan.
    expect((patch.data as { days: unknown[] }).days).toHaveLength(5);
  });

  it("shrinks the plan when the trip gets shorter", async () => {
    await landedOn(() => saveDetails(form({ eventId: "e1", name: "Kyoto", date: "2026-04-02", endDate: "2026-04-02" })));
    expect((h.updates[0].patch.data as { days: unknown[] }).days).toHaveLength(1);
  });

  it("writes the currency, which is what every figure on the plan is read in", async () => {
    await landedOn(() =>
      saveDetails(form({ eventId: "e1", name: "Shanghai", date: "2026-12-24", endDate: "2026-12-27", currency: "CNY" })),
    );
    expect(h.updates[0].patch.currency).toBe("CNY");
  });
});
