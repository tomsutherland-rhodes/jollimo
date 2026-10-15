import { beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";

// The two things that arrive at "/" carrying a query string.
//
// They used to be read by the front page, which could read them while it was a router. Home is the
// calendar now, so the reading moved to the middleware — and it has to happen THERE rather than in a
// page, because the signed-in shell sends anybody without a session to the login page. A failure that
// arrived at the cockpit would be answered with "sign in" and no reason at all, which is the bug this
// code exists to have fixed.

const call = (path: string) => middleware(new NextRequest(new URL(path, "https://jollimo.com")));

beforeEach(() => {
  // No Supabase in the test, so the session refresh is skipped and only this file's rules run.
  process.env.NEXT_PUBLIC_SUPABASE_URL = "";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "";
});

describe("a sign-in link that came back to the front page", () => {
  it("sends a code on to the callback, because that is where a session is made", async () => {
    const res = await call("/?code=abc123");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/auth/callback?code=abc123");
  });

  it("carries the destination along with the code when one came too", async () => {
    const res = await call("/?code=abc123&next=%2Fe%2F1%2Fedit");
    expect(res.headers.get("location")).toContain("next=%2Fe%2F1%2Fedit");
  });

  it("refuses a destination that is not one of ours", async () => {
    // An open redirect is a gift to a phishing email: our own front door, sending people elsewhere.
    const res = await call("/?code=abc123&next=https%3A%2F%2Fexample.com");
    expect(res.headers.get("location")).not.toContain("example.com");
    expect(res.headers.get("location")).toContain("/auth/callback?code=abc123");
  });

  it("says a link expired rather than swallowing the reason", async () => {
    const res = await call("/?error_code=otp_expired");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/login?err=otp_expired");
  });

  it("prefers the reason over the code when Supabase sent both", async () => {
    // A link that expired cannot be exchanged, so the reason is the true one.
    const res = await call("/?error=access_denied&code=abc123");
    expect(res.headers.get("location")).toContain("/login?err=access_denied");
  });
});

describe("an ordinary request", () => {
  it("passes the front page through untouched", async () => {
    const res = await call("/");
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(res.headers.get("location")).toBeNull();
  });

  it("passes a month and a day through, because those are the calendar's own", async () => {
    const res = await call("/?m=2026-11&d=2026-11-28");
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("leaves a code alone when it is not at the front page", async () => {
    // Any other page's query string is that page's business. Only "/" is a sign-in landing site.
    const res = await call("/events?code=abc123");
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(res.headers.get("location")).toBeNull();
  });

  it("still tells the app which page was asked for", async () => {
    const res = await call("/events");
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });
});
