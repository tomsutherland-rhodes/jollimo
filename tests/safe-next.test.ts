import { describe, expect, it } from "vitest";
import { safeNext } from "@/lib/url";

// Where it is safe to send somebody next.
//
// This is the whole of an open redirect: `startsWith("/")` accepts "//evil.com", and new URL() reads
// that as another site — so a jollimo.com link can land a visitor somewhere else after they sign in,
// which is the shape phishing likes best. The tests below are the shapes that pass a startsWith check
// and still leave the site.

const ORIGIN = "https://jollimo.com";

describe("the destination after a sign-in", () => {
  it("keeps one of our own paths, query and all", () => {
    expect(safeNext("/events", ORIGIN)).toBe("/events");
    expect(safeNext("/e/1/board?x=2", ORIGIN)).toBe("/e/1/board?x=2");
    expect(safeNext("/e/1/people#who", ORIGIN)).toBe("/e/1/people#who");
    expect(safeNext("/", ORIGIN)).toBe("/");
  });

  it("refuses a protocol-relative url, which is the point of the function", () => {
    expect(safeNext("//evil.com", ORIGIN)).toBe("/");
    expect(safeNext("//evil.com/login", ORIGIN)).toBe("/");
    // Browsers normalise the backslash to a slash, so this is the same attack spelled differently.
    expect(safeNext("/\\evil.com", ORIGIN)).toBe("/");
  });

  it("refuses a whole url, in every spelling that gets past a startsWith", () => {
    expect(safeNext("https://evil.com", ORIGIN)).toBe("/");
    expect(safeNext("https://jollimo.com.evil.com/x", ORIGIN)).toBe("/");
    expect(safeNext("javascript:alert(1)", ORIGIN)).toBe("/");
    expect(safeNext("data:text/html,x", ORIGIN)).toBe("/");
  });

  it("answers / for nothing and for rubbish", () => {
    expect(safeNext("", ORIGIN)).toBe("/");
    expect(safeNext(null, ORIGIN)).toBe("/");
    expect(safeNext(undefined, ORIGIN)).toBe("/");
    expect(safeNext("   ", ORIGIN)).toBe("/");
  });

  it("treats a bare path as a path on our own site, because that is what it is", () => {
    expect(safeNext("events", ORIGIN)).toBe("/events");
  });

  it("is a path, never a url — a caller has to be able to put it anywhere", () => {
    for (const value of ["/e/1", "//evil.com", "https://evil.com", "events"]) {
      expect(safeNext(value, ORIGIN).startsWith("/")).toBe(true);
      expect(safeNext(value, ORIGIN).startsWith("//")).toBe(false);
    }
  });
});
