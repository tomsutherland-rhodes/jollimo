import { beforeEach, describe, expect, it, vi } from "vitest";

// Sending the invitation, from the action's side.
//
// The things being held to, in the order they matter: the letter goes to the address ON THE EVENT and
// nowhere else; an id that is not this event's sends nothing; and when the provider refuses, the page is
// told why rather than being told it worked.

const h = vi.hoisted(() => ({
  event: null as Record<string, unknown> | null,
  people: [] as Record<string, unknown>[],
  sent: [] as { to: string; subject: string; text: string }[],
  answer: { ok: true, providerStatus: 200 } as { ok: true; id?: string; providerStatus: number } | { ok: false; why: string; detail?: string; providerStatus?: number },
}));

vi.mock("@/lib/auth", () => ({
  getSession: async () => ({
    account: { id: "a1", name: "Tom" },
    email: "tom@example.com",
    userId: "u1",
  }),
  supabaseServer: async () => ({ auth: {} }),
}));

vi.mock("@/lib/store", () => {
  const match = (row: Record<string, unknown>, where: Record<string, unknown>) =>
    Object.entries(where).every(([key, value]) => row[key] === value);

  return {
    getStore: async () => ({
      get: async (table: string, id: string) => {
        if (table === "events") return id === "e1" ? h.event : null;
        if (table === "accounts") return { id: "a1", name: "Tom", email: "tom@example.com" };
        return null;
      },
      findOne: async (table: string, where: Record<string, unknown>) => {
        if (table === "events") return h.event && match(h.event, where) ? h.event : null;
        return h.people.find((row) => match(row, where)) ?? null;
      },
      list: async (_table: string, where: Record<string, unknown>) => h.people.filter((row) => match(row, where)),
      update: async () => undefined,
      insert: async (_table: string, row: unknown) => row,
      remove: async () => undefined,
    }),
    newId: () => "id-1",
    now: () => "2026-10-17T00:00:00.000Z",
  };
});

vi.mock("@/lib/mail", () => ({
  mailReady: () => true,
  sendMail: async (letter: { to: string; subject: string; text: string }) => {
    h.sent.push(letter);
    return h.answer;
  },
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NOT FOUND");
  },
}));

const { sendInvitation } = await import("@/app/(app)/e/[id]/people/actions");

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
};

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
  h.sent.length = 0;
  h.answer = { ok: true, id: "msg-1", providerStatus: 200 };
  h.event = {
    id: "e1",
    accountId: "a1",
    name: "Kyoto in spring",
    module: "travel",
    type: "travel",
    audience: "us",
    date: "2026-04-02",
    endDate: "2026-04-04",
    place: "Kyoto",
    headcount: 4,
    currency: "ZAR",
    data: { slug: "e1", days: [] },
  };
  h.people = [
    { id: "p1", eventId: "e1", role: "member", email: "them@example.com", name: "Them", userId: null },
    { id: "p2", eventId: "e1", role: "member", email: "", name: "No address", userId: null },
    { id: "p3", eventId: "other", role: "member", email: "else@example.com", name: "Elsewhere", userId: null },
  ];
});

describe("sending the invitation", () => {
  it("writes to the address that is on the event, in the name of whoever pressed", async () => {
    expect(await landedOn(() => sendInvitation(form({ eventId: "e1", personId: "p1" })))).toBe(
      "/e/e1/people?sent=yes&providerStatus=200&providerMessage=msg-1",
    );

    expect(h.sent).toHaveLength(1);
    expect(h.sent[0].to).toBe("them@example.com");
    expect(h.sent[0].subject).toContain("Tom");
    expect(h.sent[0].subject).toContain("Kyoto in spring");
    // And it points at the sign-in page rather than carrying anything that signs somebody in.
    expect(h.sent[0].text).toContain("/login?next=%2Fe%2Fe1");
    expect(h.sent[0].text).not.toMatch(/token_hash|type=magiclink|access_token/i);
  });

  it("can be pressed again: the first letter landing in a spam folder is not rare", async () => {
    await landedOn(() => sendInvitation(form({ eventId: "e1", personId: "p1" })));
    await landedOn(() => sendInvitation(form({ eventId: "e1", personId: "p1" })));
    expect(h.sent).toHaveLength(2);
  });

  it("sends nothing for a row that is not on this event, and says which nothing it was", async () => {
    expect(await landedOn(() => sendInvitation(form({ eventId: "e1", personId: "p3" })))).toBe(
      "/e/e1/people?sent=nobody",
    );
    expect(h.sent).toEqual([]);
  });

  it("sends nothing to a row with no address", async () => {
    expect(await landedOn(() => sendInvitation(form({ eventId: "e1", personId: "p2" })))).toBe(
      "/e/e1/people?sent=no-address",
    );
    expect(h.sent).toEqual([]);
  });

  it("tells the page the provider refused, rather than telling it the letter went", async () => {
    h.answer = { ok: false, why: "refused", detail: "the provider answered 401", providerStatus: 401 };

    expect(await landedOn(() => sendInvitation(form({ eventId: "e1", personId: "p1" })))).toBe(
      "/e/e1/people?sent=refused&providerStatus=401&providerDetail=the%20provider%20answered%20401",
    );
    expect(h.sent).toHaveLength(1);
  });

});
