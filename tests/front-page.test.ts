import { describe, expect, it } from "vitest";
import Home from "@/app/page";

// The front page does three things before it sends you to your events, and all three exist because
// of ways a sign-in link can arrive somewhere unexpected.

const run = async (params: Record<string, string>) => {
  try {
    await Home({ searchParams: Promise.resolve(params) });
    return "no redirect";
  } catch (err) {
    // Next's redirect() throws, carrying where it was going in the digest.
    return String((err as { digest?: string })?.digest ?? err);
  }
};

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

  it("sends everybody else to their events", async () => {
    expect(await run({})).toContain("/events");
  });
});
