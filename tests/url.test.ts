import { afterEach, describe, expect, it, vi } from "vitest";
import { appUrl, emailRedirectUrl, isLocalhost } from "@/lib/url";

// The address the app believes it has.
//
// This is the one place where being wrong is invisible: the app works for whoever is looking at it,
// and every emailed link is dead. It has already happened once on this project — the old product's
// "the link you gave me is dead" finding was exactly this — so it is worth a test rather than a
// comment.

afterEach(() => vi.unstubAllEnvs());

const setEnv = (vars: Record<string, string | undefined>) => {
  for (const [k, v] of Object.entries(vars)) vi.stubEnv(k, v);
};

describe("what counts as a laptop address", () => {
  it("knows one when it sees one", () => {
    for (const url of ["http://localhost:3000", "https://localhost", "http://127.0.0.1:8080", "http://[::1]:3000"]) {
      expect(isLocalhost(url), url).toBe(true);
    }
  });

  it("does not mistake a real host for one", () => {
    for (const url of ["https://jollimo.com", "https://localhost.example.com", "https://notlocalhost.com"]) {
      expect(isLocalhost(url), url).toBe(false);
    }
  });
});

describe("the app's address", () => {
  it("uses what is configured, when it is not a deployment", () => {
    setEnv({ NEXT_PUBLIC_APP_URL: "http://localhost:3000", VERCEL: undefined, VERCEL_URL: undefined });
    expect(appUrl()).toBe("http://localhost:3000");
  });

  it("uses what is configured on a deployment, when it is a real address", () => {
    setEnv({ NEXT_PUBLIC_APP_URL: "https://jollimo.com/", VERCEL: "1", VERCEL_PROJECT_PRODUCTION_URL: "jollimo.com" });
    expect(appUrl()).toBe("https://jollimo.com");
  });

  it("refuses a laptop address on a deployment, and uses the deployment's own", () => {
    // The bug this file exists for: a host with NEXT_PUBLIC_APP_URL copied out of .env.local, which
    // emails every sign-in link to a machine nobody else can reach.
    setEnv({
      NEXT_PUBLIC_APP_URL: "http://localhost:3000",
      VERCEL: "1",
      VERCEL_PROJECT_PRODUCTION_URL: "jollimo.com",
    });
    expect(appUrl()).toBe("https://jollimo.com");
  });

  it("prefers the project's production domain over a preview's own hostname", () => {
    setEnv({
      NEXT_PUBLIC_APP_URL: undefined,
      VERCEL: "1",
      VERCEL_URL: "jollimo-abc123.vercel.app",
      VERCEL_PROJECT_PRODUCTION_URL: "jollimo.com",
    });
    expect(appUrl()).toBe("https://jollimo.com");
  });

  it("uses the deployment's own hostname when nothing is configured", () => {
    setEnv({ NEXT_PUBLIC_APP_URL: undefined, VERCEL: "1", VERCEL_URL: "jollimo-abc123.vercel.app", VERCEL_PROJECT_PRODUCTION_URL: undefined });
    expect(appUrl()).toBe("https://jollimo-abc123.vercel.app");
  });

  it("falls back to a laptop when it is one", () => {
    setEnv({ NEXT_PUBLIC_APP_URL: undefined, VERCEL: undefined, VERCEL_URL: undefined });
    expect(appUrl()).toBe("http://localhost:3000");
  });
});

describe("where a sign-in link comes back to", () => {
  // Supabase matches the redirect address EXACTLY. Appending so much as a query string makes it
  // refuse the redirect silently and send the email to its own Site URL — which is how every live
  // sign-in link came back to localhost:3000, and why this is asserted rather than commented.

  it("is the app's address and the callback path, with nothing appended", () => {
    setEnv({ NEXT_PUBLIC_APP_URL: "https://jollimo.com", VERCEL: "1" });
    expect(emailRedirectUrl()).toBe("https://jollimo.com/auth/callback");
  });

  it("has no query string, and no trailing anything", () => {
    setEnv({ NEXT_PUBLIC_APP_URL: "https://jollimo.com", VERCEL: "1" });
    const url = emailRedirectUrl();
    expect(url).not.toContain("?");
    expect(url).not.toContain("#");
    expect(url.endsWith("/auth/callback")).toBe(true);
  });

  it("rides on the app's own address, wherever that is", () => {
    setEnv({ NEXT_PUBLIC_APP_URL: "http://localhost:3000", VERCEL: undefined, VERCEL_URL: undefined });
    expect(emailRedirectUrl()).toBe("http://localhost:3000/auth/callback");
  });
});
