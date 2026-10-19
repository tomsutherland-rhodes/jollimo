import { beforeEach, describe, expect, it, vi } from "vitest";

// Taking an event away.
//
// The only write in this app with no way back, so what is asserted is what it takes with it: the event,
// and every row that pointed at it. A member row left behind is an invitation to an event that is not
// there — a person shown a plan that has been deleted.

const h = vi.hoisted(() => ({
  events: [] as Record<string, unknown>[],
  people: [] as Record<string, unknown>[],
  removed: [] as { table: string; id: string }[],
}));

vi.mock("@/lib/auth", () => ({
  getSession: async () => ({ account: { id: "a1" }, email: "tom@example.com", userId: "a1" }),
  supabaseServer: async () => ({ auth: {} }),
}));

vi.mock("@/lib/store", () => ({
  getStore: async () => ({
    get: async (_table: string, id: string) => h.events.find((row) => row.id === id) ?? null,
    findOne: async (table: string, where: Record<string, unknown>) =>
      table === "events" ? (h.events.find((row) => row.id === where.id) ?? null) : null,
    list: async (table: string, where: Record<string, unknown> = {}) =>
      table === "people"
        ? h.people.filter((row) => Object.entries(where).every(([key, value]) => row[key] === value))
        : [],
    remove: async (table: string, id: string) => {
      h.removed.push({ table, id });
    },
    insert: async (_table: string, row: unknown) => row,
    insertMany: async () => [],
    update: async () => ({}),
  }),
  newId: () => "id",
  now: () => "2026-10-19T00:00:00.000Z",
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));

const { deleteEvent } = await import("@/app/(app)/e/[id]/actions");

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

/** Where the action landed, or null if it returned instead of redirecting. */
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

beforeEach(() => {
  h.removed.length = 0;
  h.events = [{ id: "e1", accountId: "a1", name: "Weekend away", type: "travel" }];
  h.people = [
    // Two rows for the event being deleted: a member and a waiting invitation.
    { id: "person-1", eventId: "e1", role: "member" },
    { id: "person-2", eventId: "e1", role: "invite" },
    // And one somebody else's, which must survive.
    { id: "person-3", eventId: "e9", role: "member" },
  ];
});

describe("deleting an event", () => {
  it("takes the event and every row that pointed at it", async () => {
    expect(await landedOn(() => deleteEvent(form({ eventId: "e1" })))).toBe("/events");

    expect(h.removed).toEqual([
      { table: "people", id: "person-1" },
      { table: "people", id: "person-2" },
      // The event goes LAST: a failure part-way through leaves rows to clean up rather than an event
      // whose people have been removed.
      { table: "events", id: "e1" },
    ]);
  });

  it("leaves another event's people alone", async () => {
    await landedOn(() => deleteEvent(form({ eventId: "e1" })));
    expect(h.removed.some((gone) => gone.id === "person-3")).toBe(false);
  });

  it("refuses somebody who was only asked to help", async () => {
    // Belongs to another account. A member can work on a plan; taking it off the owner's list is not
    // theirs to do, and the answer is the same as if it were not there.
    h.events = [{ id: "e9", accountId: "a2", name: "Somebody else's", type: "travel" }];

    expect(await landedOn(() => deleteEvent(form({ eventId: "e9" })))).toBe("/e/e9");
    expect(h.removed).toEqual([]);
  });

  it("says nothing about an event that is not there", async () => {
    expect(await landedOn(() => deleteEvent(form({ eventId: "nope" })))).toBe("/e/nope");
    expect(h.removed).toEqual([]);
  });
});
