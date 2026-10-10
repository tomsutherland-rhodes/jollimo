import { beforeEach, describe, expect, it, vi } from "vitest";

// The front page does three things before it decides where you belong, and all three exist because of
// ways a sign-in link can arrive somewhere unexpected. The deciding is the rest of this file: the rule
// is "land where the next action is", so the tests are the four states a person can be in.

const h = vi.hoisted(() => ({
  session: null as null | { account: { id: string }; email: string },
  events: [] as { id: string; audience?: string }[],
}));

vi.mock("@/lib/auth", () => ({
  getSession: async () => h.session,
  supabaseServer: async () => ({ auth: {} }),
}));

vi.mock("@/lib/events", async () => {
  const actual = await vi.importActual<typeof import("@/lib/events")>("@/lib/events");
  return { ...actual, eventsFor: async () => h.events };
});

const { default: Home } = await import("@/app/page");

// A signed-in person with nothing else arranged, which each test then changes.
beforeEach(() => {
  h.session = { account: { id: "acct-1" }, email: "tom@example.com" };
  h.events = [];
});

const run = async (params: Record<string, string>) => {
  try {
    await Home({ searchParams: Promise.resolve(params) });
    return "no redirect";
  } catch (err) {
    // Next's redirect() throws, carrying where it was going in the digest.
    return String((err as { digest?: string })?.digest ?? err);
  }
};

/**
 * Where it sends you, exactly.
 *
 * The digest wraps the destination ("NEXT_REDIRECT;replace;/e/e1;307;"), so comparing the raw string
 * would let "/e/e1" match a redirect to "/e/e1/board" — which is the difference between the document
 * and the job, and the one thing these tests are here to tell apart.
 */
const dest = async (params: Record<string, string> = {}) =>
  (await run(params)).replace(/^NEXT_REDIRECT;[a-z]+;/, "").replace(/;\d+;$/, "");

describe("the front page", () => {
  it("sends a code on to the callback, because that is where a session is made", async () => {
    // Supabase sends a refused redirect to the project's Site URL, which is the front page. Without
    // this the code arrives, nothing reads it, and the person is bounced to the login page having
    // been signed in by nobody.
    expect(await run({ code: "abc123" })).toContain("/auth/callback?code=abc123");
  });

  it("carries the destination along with the code when one came too", async () => {
    expect(await run({ code: "abc123", next: "/e/1/edit" })).toContain("next=%2Fe%2F1%2Fedit");
  });

  it("refuses a destination that is not one of ours", async () => {
    // An open redirect is a gift to a phishing email: our own login page, sending people elsewhere.
    expect(await run({ code: "abc123", next: "https://example.com" })).not.toContain("example.com");
  });

  it("says a link expired rather than swallowing the reason", async () => {
    expect(await run({ error_code: "otp_expired" })).toContain("/login?err=otp_expired");
  });

  it("prefers the reason over the code when Supabase sent both", async () => {
    expect(await run({ error: "access_denied", code: "abc123" })).toContain("/login?err=access_denied");
  });
});

describe("where the front door puts you", () => {
  it("sends a stranger to the way in, remembering where they were going", async () => {
    h.session = null;
    expect(await run({})).toContain("/login?next=/events");
  });

  it("sends somebody with nothing yet to the question, not to an empty list", async () => {
    // "Nothing here yet" plus a button was two steps where there is one.
    expect(await dest()).toBe("/start");
  });

  it("sends somebody with one event to that event, because it is the thing they came for", async () => {
    h.events = [{ id: "e1", audience: "us" }];
    expect(await dest()).toBe("/e/e1");
  });

  it("sends somebody arranging for OTHER people to the work rather than the travelogue", async () => {
    // The whole reason the way in asks: a trip of ours is a document to read, an event arranged for
    // other people is a job with things outstanding.
    h.events = [{ id: "e1", audience: "them" }];
    expect(await dest()).toBe("/e/e1/board");
  });

  it("sends somebody with several events to the list, which is now a real choice", async () => {
    h.events = [{ id: "e1" }, { id: "e2" }];
    expect(await dest()).toBe("/events");
  });
});
