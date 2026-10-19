import { beforeEach, describe, expect, it, vi } from "vitest";

// The block-level writes the plan needs, once a day's blocks are their own rows and their own forms.
//
// This is the other half of saveDay(): that one takes a whole day from one form and reads its blocks
// out of arrays by position, which cannot work when every block is a form of its own. What is asserted
// here is the thing that makes the split safe — a form that carries no blocks does not delete them, and
// a form that carries no cost does not zero it.

const h = vi.hoisted(() => ({
  event: null as Record<string, unknown> | null,
  updates: [] as { patch: Record<string, unknown> }[],
}));

vi.mock("@/lib/auth", () => ({
  getSession: async () => ({ account: { id: "a1" }, email: "tom@example.com", userId: "a1" }),
  supabaseServer: async () => ({ auth: {} }),
}));

vi.mock("@/lib/store", () => ({
  getStore: async () => ({
    get: async () => h.event,
    findOne: async () => h.event,
    list: async () => (h.event ? [h.event] : []),
    update: async (_table: string, _id: string, patch: Record<string, unknown>) => {
      h.updates.push({ patch });
      h.event = { ...h.event, ...patch };
      return h.event;
    },
    insert: async (_table: string, row: unknown) => row,
    remove: async () => undefined,
  }),
  newId: () => "id-1",
  now: () => "2026-10-17T00:00:00.000Z",
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NOT FOUND");
  },
}));

const { saveBlock, saveDayFields } = await import("@/app/(app)/e/[id]/edit/actions");

const PLAN = () => ({
  slug: "e1",
  name: "Kyoto in spring",
  year: 2026,
  startMonth: 4,
  startDay: 2,
  friends: 3,
  you: 1,
  rosterModel: "legacy",
  currency: { code: "ZAR", symbol: "R", name: "rand" },
  days: [
    {
      city: "Kyoto",
      title: "Day 1",
      items: [
        { id: "b-land", time: "11:00", slot: "morning", label: "Land", cost: 0, kind: "transport" },
        { id: "b-dinner", time: "19:00", slot: "evening", label: "Dinner", cost: 200, kind: "food" },
      ],
    },
    { city: "Osaka", title: "Day 2", items: [{ id: "b-walk", label: "The walk", cost: 0, kind: "activity" }] },
  ],
});

const event = () => ({
  id: "e1",
  accountId: "a1",
  name: "Kyoto in spring",
  type: "travel",
  audience: "us",
  date: "2026-04-02",
  endDate: "2026-04-03",
  place: "Kyoto",
  headcount: 4,
  purpose: "",
  target: null,
  currency: "ZAR",
  hotWeather: false,
  data: PLAN(),
  publicToken: "t",
  createdAt: "2026-10-01T00:00:00.000Z",
});

const form = (fields: Record<string, string | string[]>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    for (const one of Array.isArray(value) ? value : [value]) data.append(key, one);
  }
  return data;
};

/** Where an action landed, or the thrown error if it threw rather than redirecting. */
async function landedOn(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (!message.startsWith("REDIRECT ")) throw err;
    return message.slice("REDIRECT ".length);
  }
}

type Days = { title?: string; note?: string; lodging?: unknown; items?: { id?: string; label?: string; cost?: number; slot?: string }[] }[];
const written = () => (h.updates.at(-1)?.patch.data as { days: Days }).days;

beforeEach(() => {
  h.updates.length = 0;
  h.event = event();
});

describe("a day's own words, without touching what is on it", () => {
  it("keeps the blocks a form did not mention", async () => {
    expect(await landedOn(() => saveDayFields(form({ eventId: "e1", day: "0", title: "Arrive", city: "Kyoto" })))).toBe(
      "/e/e1/board?day=1#day-1",
    );

    const days = written();
    expect(days[0].title).toBe("Arrive");
    // The whole point of the split: two blocks went in, two blocks are still there.
    expect(days[0].items).toHaveLength(2);
    expect(days[0].items?.map((item) => item.id)).toEqual(["b-land", "b-dinner"]);
    // And the day next to it is untouched.
    expect(days[1].title).toBe("Day 2");
  });

  it("writes only the plan, never the event's own columns", async () => {
    await landedOn(() => saveDayFields(form({ eventId: "e1", day: "0", title: "Arrive" })));
    expect(Object.keys(h.updates[0].patch)).toEqual(["data", "undoPoint"]);
  });

  it("takes the night off when the place is emptied", async () => {
    await landedOn(() => saveDayFields(form({ eventId: "e1", day: "0", title: "One", lodgingPlace: "" })));
    expect(written()[0].lodging).toBeUndefined();
  });

  it("says so rather than inventing a day that is not there", async () => {
    expect(await landedOn(() => saveDayFields(form({ eventId: "e1", day: "99", title: "One" })))).toBe("/e/e1/board");
    expect(h.updates).toEqual([]);
  });
});

describe("one block, by the position it holds on its day", () => {
  it("changes that block and leaves its neighbours alone", async () => {
    await landedOn(() =>
      saveBlock(
        form({
          eventId: "e1",
          day: "0",
          fromIndex: "1",
          blockId: "b-dinner",
          label: "Dinner at the yellow house",
          cost: "240",
        }),
      ),
    );

    const items = written()[0].items ?? [];
    expect(items[0]).toMatchObject({ id: "b-land", label: "Land" });
    expect(items[1]).toMatchObject({ id: "b-dinner", label: "Dinner at the yellow house", cost: 240 });
  });

  it("edits a block that has no id at all, because plans were written before blocks had them", async () => {
    // The bug this fixes: keyed on the id alone, every block in an older plan would have been
    // uneditable on the page that now owns them.
    await landedOn(() => saveBlock(form({ eventId: "e1", day: "1", fromIndex: "0", label: "The long walk" })));
    expect(written()[1].items?.[0]).toMatchObject({ label: "The long walk" });
  });

  it("keeps the fields the form does not carry", async () => {
    // A form with a label and nothing else must not silently zero the cost or drop the slot: the block
    // is being renamed, not rewritten.
    await landedOn(() => saveBlock(form({ eventId: "e1", day: "0", fromIndex: "1", blockId: "b-dinner", label: "Supper" })));

    expect(written()[0].items?.[1]).toMatchObject({ label: "Supper", cost: 200, slot: "evening" });
  });

  it("takes a price on its own, without the rest of the block", async () => {
    // What the tile's own price control posts: an amount and how it is paid, and nothing else. The
    // block is being PRICED, not rewritten — its label, its time and the row it sits in belong to
    // other forms, and none of them may be collateral.
    await landedOn(() =>
      saveBlock(form({ eventId: "e1", day: "0", fromIndex: "1", blockId: "b-dinner", cost: "260", basis: "once" })),
    );

    expect(written()[0].items?.[1]).toMatchObject({
      id: "b-dinner",
      label: "Dinner",
      cost: 260,
      basis: "once",
      slot: "evening",
    });
  });

  it("clears a price to nothing when the box is emptied", async () => {
    // An empty amount is "this costs nothing", which is a different statement from "nobody has said"
    // and is what the card's muted "Add a price" is drawn over.
    await landedOn(() => saveBlock(form({ eventId: "e1", day: "0", fromIndex: "1", blockId: "b-dinner", cost: "" })));
    expect(written()[0].items?.[1].cost).toBe(0);
  });

  it("moves a block's part of the day when the form says so", async () => {
    await landedOn(() =>
      saveBlock(form({ eventId: "e1", day: "0", fromIndex: "0", blockId: "b-land", slot: "evening" })),
    );
    expect(written()[0].items?.[0].slot).toBe("evening");
  });

  it("refuses a position that is not on the day", async () => {
    expect(await landedOn(() => saveBlock(form({ eventId: "e1", day: "0", fromIndex: "99", label: "x" })))).toBe(
      "/e/e1/board",
    );
    expect(h.updates).toEqual([]);
  });

  it("refuses when the block under that position is not the one the form was drawn for", async () => {
    // The id is a confirmation, not the key: if the list moved under the press, the press is about a
    // block that is no longer there.
    expect(
      await landedOn(() =>
        saveBlock(form({ eventId: "e1", day: "0", fromIndex: "0", blockId: "b-dinner", label: "Wrong one" })),
      ),
    ).toBe("/e/e1/board");
    expect(h.updates).toEqual([]);
  });
});
