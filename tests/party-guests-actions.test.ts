import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TripPack } from "@/lib/planner/types";

// The guest list's writes, with the store and the session faked — the same harness the editor's
// actions are tested with, for the same reason: what is asserted here is the shape of a write, and a
// write is the one thing a test should not do to a real store.
//
// Three things are worth a test rather than a browser:
//
//   WHO MAY WRITE. The guest list is a surface two types share, and the guard is what says so. A
//   party's guests page may be written on a party AND on a trip; travel's day editor may not be
//   written on a party at all — its pages are not declared for one.
//
//   THAT A ROW'S SAVE IS A ROW'S SAVE. A row is a form of its own on the page, so the form posts one
//   guest. Read as the whole list that deleted everybody else, which is exactly what happened the
//   first time this page was driven in a browser.
//
//   THAT UNDO IS FREE. Every write goes through savePlan(), which keeps the plan it replaces as the
//   row's undo point — so nothing here has to implement undo, and this says so out loud.

const h = vi.hoisted(() => ({
  updates: [] as { table: string; id: string; patch: Record<string, unknown> }[],
  event: null as Record<string, unknown> | null,
  session: null as { account: { id: string }; email: string } | null,
}));

vi.mock("@/lib/auth", () => ({ getSession: async () => h.session }));

vi.mock("@/lib/store", () => ({
  getStore: async () => ({
    update: async (table: string, id: string, patch: Record<string, unknown>) => {
      h.updates.push({ table, id, patch });
      return patch;
    },
    get: async () => h.event,
    findOne: async () => h.event,
    list: async () => (h.event ? [h.event] : []),
    insert: async (_t: string, row: unknown) => row,
  }),
  newId: () => "11111111-2222-4333-8444-555555555555",
  now: () => "2026-10-08T00:00:00.000Z",
}));

vi.mock("next/navigation", () => ({
  // redirect() throws in a real request. Here it just has to be observable, so where an action sends
  // you afterwards can be asserted.
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));

// The second half of the entitlement check, faked for the same reason the store is: an event is
// yours because you made it or because you are on its list of people, and "on its list" is a query
// this file has no database for. Nobody here is on anything.
vi.mock("@/lib/members", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/members")>()),
  membership: async () => null,
  membersOf: async () => [],
}));

const { addGuest, removeGuest, saveGuests } = await import("@/app/(app)/e/[id]/guests/actions");

const PLAN: TripPack = {
  slug: "e1",
  name: "Gran's 80th",
  year: 2026,
  startMonth: 8,
  startDay: 15,
  friends: 3,
  you: 1,
  currency: { code: "ZAR", symbol: "R", name: "rand" },
  days: [{ city: "The venue", title: "The party", items: [{ time: "11:00", label: "The food arrives", cost: 85, kind: "food" }] }],
  guests: [
    { id: "g1", name: "Susan", rsvp: "yes", plusOnes: 2 },
    { id: "g2", name: "Ben", rsvp: "waiting" },
  ],
};

const event = (module: string): Record<string, unknown> => ({
  id: "e1",
  accountId: "acct-1",
  name: "Gran's 80th",
  type: module,
  audience: "us",
  date: "2026-08-15",
  endDate: "2026-08-15",
  place: "",
  headcount: 4,
  currency: "ZAR",
  data: structuredClone(PLAN),
  createdAt: "2026-01-01T00:00:00.000Z",
});

/** What the action did: the pack it wrote, and where it sent the person afterwards. */
async function write(action: (form: FormData) => Promise<void>, form: FormData) {
  try {
    await action(form);
    return { pack: null, where: null, threw: null };
  } catch (error) {
    const patch = h.updates.at(-1)?.patch as { data?: TripPack } | undefined;
    return {
      pack: patch?.data ?? null,
      where: error instanceof Error ? error.message.replace("REDIRECT ", "") : null,
      threw: error instanceof Error ? error : null,
    };
  }
}

const form = (fields: Record<string, string | string[]>): FormData => {
  const fd = new FormData();
  fd.set("eventId", "e1");
  for (const [key, value] of Object.entries(fields)) {
    for (const one of Array.isArray(value) ? value : [value]) fd.append(key, one);
  }
  return fd;
};

/** One guest row, as the page posts it: the row's own fields and nothing else. */
const row = (fields: Record<string, string>) =>
  form({ guestId: "g2", guestName: "Ben", guestEmail: "", guestDiet: "", guestRsvp: "waiting", guestPlus: "", removeGuest: "g2", ...fields });

beforeEach(() => {
  h.updates = [];
  h.event = event("party");
  h.session = { account: { id: "acct-1" }, email: "host@example.com" };
});

describe("the guest list's writes", () => {
  it("saves the row it was given and leaves every other guest alone", async () => {
    const { pack, where } = await write(saveGuests, row({ guestRsvp: "yes", guestPlus: "1" }));

    expect(pack?.guests?.map((g) => [g.name, g.rsvp, g.plusOnes])).toEqual([
      ["Susan", "yes", 2],
      ["Ben", "yes", 1],
    ]);
    // And back to the list, at the card the rows live in.
    expect(where).toBe("/e/e1/guests#guests");
  });

  it("keeps the plan's own days and money exactly as they were", async () => {
    // A guest is not a participant and nothing here touches the engine: the write is the guest list,
    // and everything else in the pack rides through untouched.
    const { pack } = await write(saveGuests, row({ guestName: "Benjamin" }));
    expect(pack?.days).toEqual(PLAN.days);
    expect(pack?.budget).toEqual(PLAN.budget);
    expect(pack?.participants).toBeUndefined();
  });

  it("adds a row with an identity already, so the save that fills it in is an edit", async () => {
    const { pack } = await write(addGuest, form({}));
    expect(pack?.guests).toHaveLength(3);
    expect(pack?.guests?.[2].name).toBe("Guest 3");
    expect(pack?.guests?.[2].rsvp).toBe("waiting");
    expect(pack?.guests?.[2].id).toMatch(/^guest-/);
  });

  it("takes one off by id, keeping the edits made on that row on the way past", async () => {
    const { pack } = await write(removeGuest, row({ guestName: "Benjamin", guestRsvp: "no" }));
    expect(pack?.guests?.map((g) => g.name)).toEqual(["Susan"]);
  });

  it("does nothing but send you back when the row names nobody on the list", async () => {
    const { pack, where } = await write(removeGuest, form({ removeGuest: "not-a-guest" }));
    expect(pack).toBeNull();
    expect(where).toBe("/e/e1/guests#guests");
  });

  it("leaves the plan it replaces as the undo point, which is where undo comes from", async () => {
    // The whole of what makes the guest list undoable: savePlan() keeps the row as it was. Nothing in
    // the guests' own actions mentions undo, and this is why they do not have to.
    await write(saveGuests, row({ guestRsvp: "yes" }));
    const point = h.updates.at(-1)?.patch.undoPoint as Record<string, unknown>;
    expect(point).toMatchObject({
      data: PLAN,
      endDate: "2026-08-15",
      headcount: 4,
    });
    // And the event's own columns ride in the point too: a write through this door can change the name,
    // the date, the place and the currency, so undo has to be able to put them back.
    expect(Object.keys(point).sort()).toEqual([
      "currency",
      "data",
      "date",
      "endDate",
      "headcount",
      "name",
      "place",
    ]);
  });
});

describe("who may write a guest list", () => {
  it("lets a trip's guest list be written, because the surface is the engine's", async () => {
    // A trip has no Guests page — travel does not declare one — but the write is the engine's, and a
    // module that added the page tomorrow would not need a second action.
    h.event = event("travel");
    const { pack } = await write(saveGuests, row({ guestRsvp: "yes" }));
    expect(pack?.guests?.[1].rsvp).toBe("yes");
  });

  it("refuses an event whose type nobody registered", async () => {
    h.event = event("birthday");
    const { pack, where } = await write(saveGuests, row({ guestRsvp: "yes" }));
    expect(pack).toBeNull();
    expect(where).toBe("/e/e1");
  });

  it("refuses somebody who is not on the event at all", async () => {
    h.session = { account: { id: "somebody-else" }, email: "stranger@example.com" };
    const { pack, where } = await write(saveGuests, row({ guestRsvp: "yes" }));
    expect(pack).toBeNull();
    // The event EXISTS and is somebody else's, so the list is told which one to explain: somebody who
    // pressed a stale form gets "that plan is not on this account" rather than an empty page with no word.
    expect(where).toBe("/events?notyours=e1");
  });
});
