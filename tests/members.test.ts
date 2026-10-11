import { beforeEach, describe, expect, it, vi } from "vitest";

// Who is allowed on an event, and what an invitation is.
//
// The store is mocked, so this proves the rules rather than the database — and the rules are the part
// worth proving: that an address on the event is as good as an account id, that asking twice makes
// one person, and that a membership cannot be deleted through somebody else's event.

const h = vi.hoisted(() => ({
  events: [] as Record<string, unknown>[],
  people: [] as Record<string, unknown>[],
  inserted: [] as Record<string, unknown>[],
  updated: [] as { id: string; patch: Record<string, unknown> }[],
  removed: [] as string[],
  /**
   * How the link-making goes. "missing" is a deployment with no admin keys — supabaseAdmin() throws
   * for it rather than returning something that does not work — and "unreachable" is a call that
   * failed on the way out. Both have to read as "no link", because the membership is already written.
   */
  admin: "ok" as "ok" | "missing" | "unreachable",
  // Unique per call, because a mock that hands out one id makes every row the same row — which is
  // how the "already claimed" invitation in the tests below silently matched all three.
  ids: 0,
}));

const table = (name: string) => (name === "people" ? h.people : h.events);
const matches = (where: Record<string, unknown>) => (r: Record<string, unknown>) =>
  Object.entries(where).every(([k, v]) => r[k] === v);

vi.mock("@/lib/store", () => ({
  getStore: async () => ({
    list: async (name: string, where: Record<string, unknown> = {}) => table(name).filter(matches(where)),
    findOne: async (name: string, where: Record<string, unknown>) => table(name).find(matches(where)) ?? null,
    get: async (name: string, id: string) => table(name).find((r) => r.id === id) ?? null,
    insert: async (name: string, row: Record<string, unknown>) => {
      table(name).push(row);
      h.inserted.push(row);
      return row;
    },
    update: async (name: string, id: string, patch: Record<string, unknown>) => {
      const row = table(name).find((r) => r.id === id);
      if (row) Object.assign(row, patch);
      h.updated.push({ id, patch });
      return row;
    },
    remove: async (_name: string, id: string) => {
      h.removed.push(id);
      h.people = h.people.filter((r) => r.id !== id);
    },
  }),
  newId: () => `id-${++h.ids}`,
  now: () => "2026-10-08T00:00:00.000Z",
}));

let n = 0;
vi.mock("@/lib/auth", () => ({
  supabaseAdmin: () => {
    if (h.admin === "missing") throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed");
    return {
      auth: {
        admin: {
          generateLink: async () => {
            if (h.admin === "unreachable") throw new Error("fetch failed");
            n++;
            return { data: { properties: { hashed_token: `tok-${n}` } }, error: null };
          },
        },
      },
    };
  },
}));

const { eventFor } = await import("@/lib/events");
const { claimInvitations, inviteMember, joinLink, looksLikeEmail, membersOf, membership, removeMember } =
  await import("@/lib/members");

const EVENT = {
  id: "e1",
  accountId: "owner-account",
  name: "Lisbon",
  type: "travel",
  date: "2026-04-03",
  endDate: "2026-04-12",
  place: "",
  headcount: 2,
  purpose: "",
  target: null,
  currency: "EUR",
  hotWeather: false,
  data: null,
  publicToken: "pt",
  createdAt: "2026-01-01T00:00:00.000Z",
};

beforeEach(() => {
  h.events = [{ ...EVENT }];
  h.people = [];
  h.inserted = [];
  h.updated = [];
  h.removed = [];
  h.admin = "ok";
});

/* ------------------------------------------------------------------ the rules */

describe("who is on an event", () => {
  it("is nobody but the owner to begin with", async () => {
    expect(await membership("e1", "owner-account", "owner@example.com")).toBeNull();
    expect(await membersOf("e1")).toEqual([]);
    // The owner does not need a membership row: the event is theirs.
    expect(await eventFor("e1", "owner-account", "owner@example.com")).not.toBeNull();
  });

  it("is the address that was invited, before that person has ever signed in", async () => {
    await inviteMember("e1", "sam@example.com", "Sam");
    // No account, no user id — the address alone has to be enough, or an invitation could not be
    // made to somebody who has never been here.
    expect(await membership("e1", null, "SAM@example.com")).not.toBeNull();
    expect(await eventFor("e1", "sam-account", "sam@example.com")).not.toBeNull();
  });

  it("is the account once it has been claimed, even if the address changes", async () => {
    const person = await inviteMember("e1", "sam@example.com", "Sam");
    await claimInvitations("sam-account", "sam@example.com");
    expect(h.people[0].userId).toBe("sam-account");

    // They changed their email later. The membership is by account now, and it holds.
    expect(await membership("e1", "sam-account", "different@example.com")).not.toBeNull();
    expect(person.email).toBe("sam@example.com");
  });

  it("is never somebody on a different event", async () => {
    h.events.push({ ...EVENT, id: "e2", name: "Other" });
    // Sam is on e2, not on e1.
    await inviteMember("e2", "sam@example.com", "Sam");
    expect(await eventFor("e2", "sam-account", "sam@example.com")).not.toBeNull();
    expect(await eventFor("e1", "sam-account", "sam@example.com")).toBeNull();
  });

  it("does not include people whose role is not a member's", async () => {
    // The old product's table is reused, and it holds rows that are not collaborators — a supplier,
    // say. Those must not become a way in.
    h.people.push({
      id: "p9",
      eventId: "e1",
      name: "A supplier",
      email: "supplier@example.com",
      role: "supplier",
      userId: null,
      token: "t",
      phone: "",
      isAdmin: false,
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    expect(await membership("e1", null, "supplier@example.com")).toBeNull();
    expect(await eventFor("e1", "supplier-account", "supplier@example.com")).toBeNull();
    expect(await membersOf("e1")).toEqual([]);
  });
});

/* ------------------------------------------------------------- the invitation */

describe("inviting somebody", () => {
  it("stores the address lower case, because that is how it is matched", async () => {
    const person = await inviteMember("e1", "  Sam@Example.COM ", "Sam");
    expect(person.email).toBe("sam@example.com");
    expect(h.inserted[0].role).toBe("member");
    expect(h.inserted[0].userId).toBeNull();
    expect(String(h.inserted[0].token)).not.toBe("");
  });

  it("makes one person of two asks", async () => {
    const first = await inviteMember("e1", "sam@example.com", "Sam");
    const second = await inviteMember("e1", "SAM@example.com", "Samantha");
    expect(second.id).toBe(first.id);
    expect(h.people).toHaveLength(1);
  });

  it("falls back to the address for a name when none was given", async () => {
    expect((await inviteMember("e1", "sam@example.com")).name).toBe("sam");
  });

  it("refuses what is obviously not an address", () => {
    for (const bad of ["", "sam", "sam@", "@example.com", "sam@example", "a b@example.com"]) {
      expect(looksLikeEmail(bad), bad).toBe(false);
    }
    for (const good of ["sam@example.com", "s.am+tag@sub.example.co.uk"]) {
      expect(looksLikeEmail(good), good).toBe(true);
    }
  });
});

describe("taking somebody off", () => {
  it("removes them, and only from their own event", async () => {
    const person = await inviteMember("e1", "sam@example.com", "Sam");
    h.events.push({ ...EVENT, id: "e2", name: "Other" });

    // Their id, somebody else's event: nothing happens.
    expect(await removeMember("e2", person.id)).toBe(false);
    expect(h.removed).toEqual([]);
    expect(await membership("e1", null, "sam@example.com")).not.toBeNull();

    expect(await removeMember("e1", person.id)).toBe(true);
    expect(await membership("e1", null, "sam@example.com")).toBeNull();
  });

  it("does not remove a row that is not a membership", async () => {
    h.people.push({
      id: "p9",
      eventId: "e1",
      name: "A supplier",
      email: "supplier@example.com",
      role: "supplier",
      userId: null,
      token: "t",
      phone: "",
      isAdmin: false,
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    expect(await removeMember("e1", "p9")).toBe(false);
    expect(h.removed).toEqual([]);
  });
});

/* ------------------------------------------------------------------- the link */

describe("the link to send them", () => {
  it("is a token hash, so it works in whichever browser opens it", async () => {
    const link = await joinLink("e1", "sam@example.com");
    // A code would need the verifier cookie of the browser that asked, which is never the browser
    // that opens an invitation. So: a token hash, and the address of a route that verifies it.
    expect(link).toContain("/join?token_hash=");
    expect(link).toContain("type=magiclink");
    expect(link).toContain(encodeURIComponent("/e/e1"));
    expect(link).not.toContain("code=");
  });

  it("is nothing rather than a crash when no link can be made at all", async () => {
    // Two ways for the making to fail and one answer for both. A deployment with no admin keys is a
    // deployment that cannot make a link — supabaseAdmin() THROWS for it — and the People page has
    // carried the words for "the link could not be made" all along. Letting the throw out took the
    // whole render down instead, on the page somebody lands on the moment they are put on the event,
    // and lost them the membership's own screen rather than the link. The membership is written
    // before this is called: a link can be made again, a page that cannot render cannot.
    h.admin = "missing";
    expect(await joinLink("e1", "sam@example.com")).toBeNull();

    // And the call failing on the way out is the same answer, not a different one.
    h.admin = "unreachable";
    expect(await joinLink("e1", "sam@example.com")).toBeNull();
  });
});

describe("claiming what was waiting", () => {
  it("binds only this address's unclaimed invitations", async () => {
    await inviteMember("e1", "sam@example.com", "Sam");
    await inviteMember("e1", "other@example.com", "Other");
    const already = await inviteMember("e1", "done@example.com", "Done");
    h.people = h.people.map((p) => (p.id === already.id ? { ...p, userId: "already-here" } : p));

    const claimed = await claimInvitations("sam-account", "sam@example.com");

    expect(claimed).toBe(1);
    expect(h.people.find((p) => p.email === "sam@example.com")?.userId).toBe("sam-account");
    expect(h.people.find((p) => p.email === "other@example.com")?.userId).toBeNull();
    expect(h.people.find((p) => p.email === "done@example.com")?.userId).toBe("already-here");
  });

  it("does nothing for somebody nobody invited", async () => {
    await inviteMember("e1", "sam@example.com", "Sam");
    expect(await claimInvitations("stranger-account", "stranger@example.com")).toBe(0);
    expect(h.updated).toEqual([]);
  });
});
