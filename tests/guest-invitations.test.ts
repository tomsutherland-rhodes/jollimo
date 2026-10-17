import { beforeEach, describe, expect, it, vi } from "vitest";
import { guestToken } from "@/lib/planner/guestLink";

// The two halves of the guest account problem, from the writes' side.
//
// A guest has no account and should not need one: the list's invitations go out from the guests page, and
// each letter carries a signed link that answers for one guest. What these hold to is the ceiling — a
// guest's link writes ONE guest's answer, and can do nothing else.

const h = vi.hoisted(() => ({
  event: null as Record<string, unknown> | null,
  updates: [] as { patch: Record<string, unknown> }[],
  sent: [] as { to: string; subject: string; text: string }[],
  mailOk: true,
}));

vi.mock("@/lib/auth", () => ({
  getSession: async () => ({ account: { id: "a1", name: "Tom" }, email: "tom@example.com", userId: "u1" }),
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
        return null;
      },
      list: async () => [],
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
  };
});

vi.mock("@/lib/mail", () => ({
  mailReady: () => true,
  sendMail: async (letter: { to: string; subject: string; text: string }) => {
    h.sent.push(letter);
    return h.mailOk ? { ok: true, id: "msg-1" } : { ok: false, why: "refused", detail: "the provider answered 422" };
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

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

const { sendGuestInvitations } = await import("@/app/(app)/e/[id]/guests/actions");
const { answerGuest } = await import("@/app/rsvp/[token]/actions");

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

/** The plan as it now stands, read back off the write. */
const written = () =>
  (h.updates.at(-1)?.patch.data as { guests?: { id: string; rsvp?: string; diet?: string }[] } | undefined)?.guests ?? [];

const guests = () => [
  { id: "g1", name: "Sam", email: "sam@example.com", rsvp: "waiting" },
  { id: "g2", name: "Ada", email: "", rsvp: "yes" },
];

beforeEach(() => {
  h.updates.length = 0;
  h.sent.length = 0;
  h.mailOk = true;
  h.event = {
    id: "e1",
    accountId: "a1",
    name: "Gran's 80th",
    module: "party",
    type: "party",
    audience: "them",
    date: "2026-08-15",
    endDate: "2026-08-15",
    place: "The old hall",
    headcount: 40,
    currency: "ZAR",
    data: {
      slug: "e1",
      name: "Gran's 80th",
      year: 2026,
      startMonth: 8,
      startDay: 15,
      friends: 40,
      you: 0,
      currency: { code: "ZAR", symbol: "R", name: "rand" },
      days: [{ city: "The old hall", title: "The day", items: [] }],
      guests: guests(),
    },
  };
});

describe("the guests page sends the invitations", () => {
  it("writes to every guest with an address, and counts the ones without", async () => {
    expect(await landedOn(() => sendGuestInvitations(form({ eventId: "e1" })))).toBe(
      "/e/e1/guests?sent=1&failed=0&noAddress=1#invitations",
    );

    expect(h.sent).toHaveLength(1);
    expect(h.sent[0].to).toBe("sam@example.com");
    expect(h.sent[0].subject).toContain("Gran's 80th");
    // The letter carries the guest's own signed link, and nothing that signs anybody in.
    expect(h.sent[0].text).toContain(`/rsvp/${guestToken("e1", "g1")}`);
    expect(h.sent[0].text).not.toMatch(/token_hash|type=magiclink/);
    // Sending a letter writes nothing: the guest list is the page's to change, not the post's.
    expect(h.updates).toEqual([]);
  });

  it("says how many failed rather than claiming they went", async () => {
    h.mailOk = false;
    expect(await landedOn(() => sendGuestInvitations(form({ eventId: "e1" })))).toBe(
      "/e/e1/guests?sent=0&failed=1&noAddress=1#invitations",
    );
  });
});

describe("a guest answers their own invitation", () => {
  const token = () => guestToken("e1", "g1") as string;

  it("records the answer and the note against that guest, and leaves every other guest alone", async () => {
    expect(await landedOn(() => answerGuest(form({ token: token(), rsvp: "no", diet: "  no nuts  " })))).toBe(
      `/rsvp/${token()}?saved=1#answer`,
    );

    const list = written();
    expect(list.find((one) => one.id === "g1")).toMatchObject({ rsvp: "no", diet: "no nuts" });
    expect(list.find((one) => one.id === "g2")).toMatchObject({ rsvp: "yes" });
    expect(list.find((one) => one.id === "g2")?.diet).toBeUndefined();
  });

  it("clears the note when it is emptied, rather than keeping a stale dietary fact", async () => {
    await landedOn(() => answerGuest(form({ token: token(), rsvp: "yes", diet: "" })));
    expect(written().find((one) => one.id === "g1")?.diet).toBeUndefined();
  });

  it("refuses an answer that is not one of the three", async () => {
    expect(await landedOn(() => answerGuest(form({ token: token(), rsvp: "maybe" })))).toBe(
      `/rsvp/${token()}?err=answer`,
    );
    expect(h.updates).toEqual([]);
  });

  it("refuses a token that has been edited, and writes nothing", async () => {
    expect(await landedOn(() => answerGuest(form({ token: "rubbish", rsvp: "yes" })))).toBe("/rsvp/invalid");
    expect(h.updates).toEqual([]);
  });

  it("refuses a token naming a guest who is no longer on the list", async () => {
    const ghost = guestToken("e1", "not-a-guest") as string;
    expect(await landedOn(() => answerGuest(form({ token: ghost, rsvp: "yes" })))).toBe(`/rsvp/${ghost}`);
    expect(h.updates).toEqual([]);
  });
});
