import { describe, expect, it } from "vitest";
import { guestPath, guestToken, readGuestToken } from "@/lib/planner/guestLink";
import { pressToken, readPressToken } from "@/lib/planner/press";

// A guest's link: signed, derived, and scoped to one guest.
//
// The guest account problem is that a guest has no account and should not need one. The answer is a
// signed claim about one person, which is the same primitive a traveller's press uses — so these tests are
// mostly about the two NAMESPACES not bleeding into each other, which is the failure that would matter.

describe("a guest's link", () => {
  it("round-trips: the token names the event and the guest, and nothing else", () => {
    const token = guestToken("e1", "g1");
    expect(token).toBeTruthy();
    expect(readGuestToken(token)).toEqual({ eventId: "e1", guestId: "g1" });
  });

  it("lives at /rsvp/", () => {
    expect(guestPath("e1", "g1")).toMatch(/^\/rsvp\/[^/]+\.[^/]+$/);
  });

  it("is derived, so the same guest always gets the same link", () => {
    expect(guestToken("e1", "g1")).toBe(guestToken("e1", "g1"));
  });

  it("is a different link for a different guest, even on the same event", () => {
    expect(guestToken("e1", "g1")).not.toBe(guestToken("e1", "g2"));
    expect(guestToken("e1", "g1")).not.toBe(guestToken("e2", "g1"));
  });

  it("refuses a signature that has been edited", () => {
    const token = guestToken("e1", "g1") as string;
    const [payload, signature] = token.split(".");
    const forgedPayload = Buffer.from("guest:e1:g2", "utf8").toString("base64url");

    // The payload swapped for another guest's, keeping the signature: the classic attack on a signed link.
    expect(readGuestToken(`${forgedPayload}.${signature}`)).toBeNull();
    // And the signature edited instead.
    expect(readGuestToken(`${payload}.${signature.slice(0, -2)}xx`)).toBeNull();
  });

  it("refuses rubbish, an empty token, and a missing one", () => {
    expect(readGuestToken("")).toBeNull();
    expect(readGuestToken(null)).toBeNull();
    expect(readGuestToken(undefined)).toBeNull();
    expect(readGuestToken("not-a-token")).toBeNull();
    expect(readGuestToken("a.b.c")).toBeNull();
  });

  it("does not accept a traveller's press token, and a press token does not accept a guest's", () => {
    // The two share a signing key, so the only thing keeping them apart is the payload's shape. Two parts
    // is a press; three parts with the prefix is a guest — and neither reads as the other.
    const press = pressToken("e1", "p1") as string;
    const guest = guestToken("e1", "g1") as string;

    expect(readGuestToken(press)).toBeNull();
    expect(readPressToken(guest)).toBeNull();
    expect(readPressToken(press)).toEqual({ eventId: "e1", participantId: "p1" });
  });
});
