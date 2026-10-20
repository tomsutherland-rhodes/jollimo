import { beforeEach, describe, expect, it, vi } from "vitest";
import { ROLE_LABELS } from "@/lib/planner/roles";
import type { TripPack } from "@/lib/planner/types";

// The roster's writes, which are also the roles' writes.
//
// A role is set on the People page's "Who is coming" card — the control sits on the row of the person
// it names, because a role belongs to a person and a person can hold several — so the two are one
// press and one write. What is asserted here is the shape of that write, with the store and the
// session faked the way the guest list's actions are:
//
//   THE ROLES GO THROUGH openForEdit() AND savePlan(), so UNDO COVERS THEM WITHOUT A LINE OF CODE
//   ABOUT UNDO. That is the whole reason the write is shaped this way, and it is asserted by reading
//   the undo point off the write.
//
//   A ROLE CANNOT POINT AT SOMEBODY THE SAME SAVE TOOK OFF THE ROSTER, because both are read from the
//   one form: taking a person off drops their area on the way past, exactly as it drops their share
//   of every cost.
//
//   ADDING SOMEBODY WRITES THE AREAS THAT WERE CHOSEN ON THE OTHER ROWS FIRST, so a role picked while
//   somebody is being added is not thrown away by the press that adds them.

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
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));

vi.mock("@/lib/members", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/members")>()),
  membership: async () => null,
  membersOf: async () => [],
}));

const { addPerson, saveAreas, saveRoster } = await import("@/app/(app)/e/[id]/people/actions");

const PLAN: TripPack = {
  slug: "e1",
  name: "Fifty in the garden",
  year: 2026,
  startMonth: 11,
  startDay: 14,
  you: 1,
  friends: 2,
  participants: [
    { id: "p1", name: "Sue" },
    { id: "p2", name: "Pete" },
    { id: "p3", name: "Ada" },
  ],
  party: { participantIds: ["p1", "p2", "p3"] },
  rosterModel: "sets-v1",
  currency: { code: "ZAR", symbol: "R", name: "rand" },
  days: [{ city: "Our place", title: "The BBQ", items: [{ time: "13:30", label: "Eat", cost: 100, kind: "food" }] }],
  roles: { Money: "p1", "The fire": "p2", "Runs the raffle": "p3" },
};

const event = (module: string, plan: TripPack = PLAN): Record<string, unknown> => ({
  id: "e1",
  accountId: "acct-1",
  name: "Fifty in the garden",
  type: module,
  audience: "us",
  date: "2026-11-14",
  endDate: "2026-11-14",
  place: "Our place",
  headcount: 3,
  currency: "ZAR",
  data: structuredClone(plan),
  createdAt: "2026-01-01T00:00:00.000Z",
});

/** What the action did: the pack it wrote, and where it sent the person afterwards. */
async function write(action: (form: FormData) => Promise<void>, form: FormData) {
  try {
    await action(form);
    return { pack: null, where: null };
  } catch (error) {
    const patch = h.updates.at(-1)?.patch as { data?: TripPack } | undefined;
    return { pack: patch?.data ?? null, where: error instanceof Error ? error.message.replace("REDIRECT ", "") : null };
  }
}

/**
 * Only the areas somebody is actually on.
 *
 * The record also carries every area the event has, gaps and all, because a record of holders cannot
 * tell a removed area from a gap the page should draw. Most of what is asserted here is about WHO is on
 * what, so the gaps are filtered out rather than listed in each expectation.
 */
const held = (pack: TripPack | null): Record<string, string> =>
  Object.fromEntries(Object.entries(pack?.roles ?? {}).filter(([, id]) => Boolean(id)));

const form = (fields: Record<string, string | string[]>): FormData => {
  const fd = new FormData();
  fd.set("eventId", "e1");
  for (const [key, value] of Object.entries(fields)) {
    for (const one of Array.isArray(value) ? value : [value]) fd.append(key, one);
  }
  return fd;
};

/** The card as the page posts it: one row per person, each with a name, an email and its role boxes. */
const rosterForm = (ticks: Record<string, string | string[]>, own: Record<string, string> = {}) =>
  form({
    participantId: ["p1", "p2", "p3"],
    participantName: ["Sue", "Pete", "Ada"],
    participantEmail: ["", "", ""],
    "role-p1": ticks.p1 ?? [],
    "role-p2": ticks.p2 ?? [],
    "role-p3": ticks.p3 ?? [],
    "roleOther-p1": own.p1 ?? "",
    "roleOther-p2": own.p2 ?? "",
    "roleOther-p3": own.p3 ?? "",
  });

beforeEach(() => {
  h.updates = [];
  h.event = event("bbq");
  h.session = { account: { id: "acct-1" }, email: "host@example.com" };
});

describe("giving somebody a role", () => {
  it("writes what each person is on, and the roster with it", async () => {
    const { pack, where } = await write(saveRoster, rosterForm({ p1: "Host", p2: "The fire", p3: "Drinks" }));

    expect(held(pack)).toEqual({ Host: "p1", "The fire": "p2", Drinks: "p3" });
    expect(pack?.participants?.map((person) => person.name)).toEqual(["Sue", "Pete", "Ada"]);
    // And back to the card the control lives on.
    expect(where).toBe("/e/e1/people#who");
  });

  it("lets one person hold several, and keeps somebody's own words", async () => {
    // Two ticks on one row, and Ada's area in her own words. A picker could not post this — one select
    // holds one of the thirteen — which is the bug this shape exists for.
    const { pack } = await write(
      saveRoster,
      rosterForm({ p1: ["Money", "Host"], p3: [] }, { p3: "Runs the raffle" }),
    );

    expect(held(pack)).toEqual({ Money: "p1", Host: "p1", "Runs the raffle": "p3" });
  });

  it("moves an area from one person to another in one press", async () => {
    // the plan holds Money for Sue, and the page that gives it to Pete posts Sue's own tick back with
    // the form — the tick the page drew. So the save has to read the tick that CHANGED rather than the
    // first row that claims it. Without that this is the press that does nothing: Pete ticks Money,
    // Sue's tick arrives first, and Sue keeps an area somebody else was just given.
    h.event = event("bbq", { ...PLAN, roles: { Money: "p1" } });
    const { pack } = await write(saveRoster, rosterForm({ p1: "Money", p2: "Money" }));

    expect(held(pack)).toEqual({ Money: "p2" });
  });

  it("ignores the box when the row ticked one of the app's own areas", async () => {
    // The box is the area of last resort rather than a second slot: a row that ticked The fire is on
    // The fire, and the words beside it are not a second area the plan has to choose between.
    const { pack } = await write(saveRoster, rosterForm({ p1: "The fire" }, { p1: "Chief of the tongs" }));

    expect(held(pack)).toEqual({ "The fire": "p1" });
  });

  it("keeps somebody's own words when they are the only area that person is on", async () => {
    const { pack } = await write(saveRoster, rosterForm({}, { p1: "Chief of the tongs" }));

    expect(held(pack)).toEqual({ "Chief of the tongs": "p1" });
  });

  it("lets one person hold two of the app's own areas", async () => {
    // A person can be on more than one area, which is the whole reason the field is a map of area to
    // person rather than a list of one role each.
    const { pack } = await write(saveRoster, rosterForm({ p1: ["Host", "Money"] }));

    expect(held(pack)).toEqual({ Host: "p1", Money: "p1" });
  });

  it("leaves an area nobody is on as nobody, rather than keeping a stale name", async () => {
    // Every box cleared: the three areas the plan held are all gaps afterwards, and validate.ts has
    // nothing to refuse.
    const { pack } = await write(saveRoster, rosterForm({}));

    expect(held(pack)).toEqual({});
  });

  it("takes a person's area off with the person, because both come off the same form", async () => {
    // Sue is removed from the first row — which the Remove names BY POSITION, the way this card has
    // always done it — and her row's role boxes are not drawn any more. So the write cannot leave a
    // role pointing at somebody who is no longer on the roster, which is the one thing validate.ts
    // refuses about roles, and the area she was on goes back to being nobody's.
    h.event = event("bbq", { ...PLAN, roles: { Money: "p1" } });
    const removed = form({
      participantId: ["p1", "p3"],
      participantName: ["Sue", "Ada"],
      participantEmail: ["", ""],
      removeParticipant: "0",
      "role-p1": "Money",
      "roleOther-p3": "Runs the raffle",
    });
    const { pack } = await write(saveRoster, removed);

    expect(pack?.participants?.map((person) => person.id)).toEqual(["p3"]);
    expect(held(pack)).toEqual({ "Runs the raffle": "p3" });
    // Nobody is left holding an area they are not on, which is what the validator checks.
    expect(Object.values(pack?.roles ?? {})).not.toContain("p1");
  });

  it("keeps the plan it replaced as the undo point, which is where undo comes from", async () => {
    // The whole of what makes a role undoable: savePlan() keeps the row as it was, so nothing in this
    // feature mentions undo and one press on the plan puts an area back to whoever had it.
    await write(saveRoster, rosterForm({ p1: "Money" }));

    // Every field a write through that door can replace, not only the plan: the event's own name, date,
    // place and currency are kept with it now, which is the half that used to be missing.
    const point = h.updates.at(-1)?.patch.undoPoint as Record<string, unknown>;
    expect(point).toMatchObject({ data: PLAN, endDate: "2026-11-14", headcount: 3 });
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

  it("is the roster's write, so it is refused on a type that has no roster to write", async () => {
    // The surface is the engine's editor, and an event whose type nobody registered has none.
    h.event = event("birthday");
    const { pack, where } = await write(saveRoster, rosterForm({ p1: "Host" }));

    expect(pack).toBeNull();
    expect(where).toBe("/e/e1");
  });
});

describe("editing the areas", () => {
  it("renames one and takes one off, and marks the record as a list rather than a list of holders", async () => {
    h.event = event("bbq", { ...PLAN, roles: { Host: "p1", "The fire": "p2" } });
    const { pack, where } = await write(
      saveAreas,
      form({
        "areaOld-0": "Host",
        "areaName-0": "Front of house",
        "areaOld-1": "The fire",
        "areaDrop-1": "on",
      }),
    );

    // The rename keeps its holder, the removed area is gone, and the marker is what makes both of
    // those stick when the page is loaded again.
    expect(pack?.roles).toEqual({ "Front of house": "p1" });
    expect(pack?.rolesModel).toBe("areas-v1");
    // `areas=1` as well as the hash: the card is a disclosure, and a closed one cannot be opened by an
    // anchor, so the page is told to open it. A hash alone came back to what looked like a failed save.
    expect(where).toBe("/e/e1/people?areas=1#roles");
  });

  it("adds one at the end with nobody on it", async () => {
    h.event = event("bbq", { ...PLAN, roles: { Host: "p1" } });
    const { pack } = await write(saveAreas, form({ "areaOld-0": "Host", newArea: "Speeches" }));

    expect(pack?.roles).toEqual({ Host: "p1", Speeches: "" });
  });
});

describe("adding somebody", () => {
  it("keeps the areas chosen on the other rows, and puts the new person on nothing", async () => {
    const { pack } = await write(addPerson, rosterForm({ p1: "Host", p2: "Money" }));

    expect(held(pack)).toEqual({ Host: "p1", Money: "p2" });
    expect(pack?.participants).toHaveLength(4);
    // A person who has only just been written down is on nothing, which is the honest answer about
    // them — the roles are chosen on rows that already have names on them.
    expect(Object.values(pack?.roles ?? {})).not.toContain(pack?.participants?.[3].id);
  });

  it("counts the new person in the event's headcount, which rides the same write", async () => {
    await write(addPerson, rosterForm({ p1: "Host" }));
    expect(h.updates.at(-1)?.patch.headcount).toBe(4);
  });
});

describe("the thirteen areas the app knows about", () => {
  it("are the ones a form can offer, in the order the page draws them", async () => {
    // Not a form test: this is what the row's ticks are built from, and the list is in roles.ts so
    // that the page, the seed and the validator cannot come to different answers about it.
    expect(ROLE_LABELS).toHaveLength(13);
    const { pack } = await write(saveRoster, rosterForm({ p1: [...ROLE_LABELS] }));
    expect(held(pack)).toEqual(Object.fromEntries(ROLE_LABELS.map((role) => [role, "p1"])));
  });
});
