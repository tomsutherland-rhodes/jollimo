import { describe, expect, it } from "vitest";
import { guestInvitationLetter, invitationLetter } from "@/lib/invitation";

// What the invitation says, and — more to the point — what it must never contain.
//
// The bug this replaced minted a Supabase sign-in credential for any address and printed it on a page,
// so anybody on an event could become anybody they had typed the address of. The letter that replaced it
// carries NO credential: the link goes to the sign-in page and the membership row waiting for that
// address is claimed when the person signs in with it. These are the assertions that keep it that way.

const letter = invitationLetter({
  eventId: "e1",
  eventName: "Kyoto in spring",
  organiser: "Tom",
  to: "them@example.com",
});

describe("the invitation letter", () => {
  it("says who sent it, what it is for, and where to go", () => {
    expect(letter.to).toBe("them@example.com");
    expect(letter.subject).toContain("Tom");
    expect(letter.subject).toContain("Kyoto in spring");
    expect(letter.text).toContain("Kyoto in spring");
    expect(letter.text).toContain("Tom");
  });

  it("points at the sign-in page, with the event as where to land afterwards", () => {
    expect(letter.text).toContain("/login?next=%2Fe%2Fe1");
  });

  it("carries nothing worth stealing", () => {
    // No token, no callback, no magic-link parameter, no credential of any kind: the worst a leaked
    // letter can do is tell somebody the name of an event.
    expect(letter.text).not.toMatch(/token_hash|type=magiclink|access_token|refresh_token|generateLink/i);
    expect(letter.text).not.toContain("/auth/callback");
    expect(letter.text).not.toContain("/join");
  });

  it("is safe to send twice, because nothing in it expires", () => {
    const again = invitationLetter({ eventId: "e1", eventName: "Kyoto in spring", organiser: "Tom", to: "them@example.com" });
    expect(again).toEqual(letter);
  });

  it("copes with an organiser who has no name on their account", () => {
    const nameless = invitationLetter({ eventId: "e1", eventName: "The BBQ", organiser: "  ", to: "them@example.com" });
    expect(nameless.subject).toMatch(/^Somebody put you on/);
  });
});

// The guest's letter is the guest account problem in words: a guest has no account, so the letter has to
// carry the facts AND the way to answer, and the link has to be the only authority they need.
describe("the guest invitation letter", () => {
  const guest = guestInvitationLetter({
    to: "guest@example.com",
    guestName: "Sam",
    eventName: "Gran's 80th",
    hostName: "Tom",
    when: "Saturday 15 August 2026",
    where: "The old hall",
    link: "https://jollimo.com/rsvp/abc.def",
  });

  it("says who invited them, to what, and the facts somebody needs to say yes", () => {
    expect(guest.to).toBe("guest@example.com");
    expect(guest.subject).toContain("Tom");
    expect(guest.subject).toContain("Gran's 80th");
    expect(guest.text).toContain("Saturday 15 August 2026");
    expect(guest.text).toContain("The old hall");
    expect(guest.text).toContain("https://jollimo.com/rsvp/abc.def");
  });

  it("says there is no account to make", () => {
    expect(guest.text).toMatch(/No account and no password/);
  });

  it("leaves the where out rather than printing an empty line when there is none", () => {
    const noWhere = guestInvitationLetter({
      to: "guest@example.com",
      guestName: "Sam",
      eventName: "Gran's 80th",
      hostName: "Tom",
      when: "Saturday",
      where: "   ",
      link: "https://jollimo.com/rsvp/abc.def",
    });
    expect(noWhere.text).not.toContain("Where:");
    expect(noWhere.text).not.toMatch(/\n\n\n/);
  });
});
