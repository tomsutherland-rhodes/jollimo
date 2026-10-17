import { describe, expect, it } from "vitest";
import { invitationLetter } from "@/lib/invitation";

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
