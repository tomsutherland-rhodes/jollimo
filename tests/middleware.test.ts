import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";

// A Supabase that answers "nobody is signed in", which is the only thing the front-door rule needs to
// know. The real client is never constructed below unless a test configures an address for it.
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }),
}));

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

// The front door, which used to be a box asking for an email address.
//
// "/" is the calendar for anybody signed in and the landing page for anybody who is not. The choice
// lives here rather than in a layout because this is the only place that can see the session BEFORE
// the signed-in shell decides the visitor is signed out and sends them to the login page.

describe("a stranger at the front door", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
    delete process.env.JOLLIMO_DEV_LOGIN;
  });

  it("is shown the landing page", async () => {
    const res = await call("/");
    expect(res.headers.get("x-middleware-rewrite")).toContain("/welcome");
  });

  it("keeps the address, because a redirect would move them off jollimo.com", async () => {
    const res = await call("/");
    expect(res.headers.get("x-middleware-rewrite")).not.toBeNull();
    expect(res.headers.get("location")).toBeNull();
  });

  it("still reaches every other page as itself", async () => {
    const res = await call("/events");
    expect(res.headers.get("x-middleware-rewrite")).toBeNull();
  });

  it("is NOT shown it when the development switch has signed them in", async () => {
    // JOLLIMO_DEV_LOGIN signs a browser in without Supabase ever hearing about it, so this session
    // looks null and the calendar would be swapped for a marketing page — for every developer using
    // the switch, and for the whole browser suite, which runs on it.
    process.env.JOLLIMO_DEV_LOGIN = "dev@example.com";
    const res = await call("/");
    expect(res.headers.get("x-middleware-rewrite")).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("falls through to the app when there is no Supabase to ask at all", async () => {
    // Nothing configured means nothing can be known, so the front page is left to the app rather than
    // guessed at. Recorded here so it reads as a decision rather than an oversight.
    process.env.NEXT_PUBLIC_SUPABASE_URL = "";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "";
    const res = await call("/");
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });
});
