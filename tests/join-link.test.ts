import { describe, expect, it } from "vitest";
import { invitationLetter, joinUrl } from "@/lib/invitation";

// The address that lets a planner in.
//
// It is deliberately the plain sign-in page with a `next`, not a token: what grants access is signing in
// with the address an organiser added, and the membership row is matched on that. Which means the same
// link is right for everybody on the event — and means the ONE thing that must hold is that the letter,
// the Share page and the Planners card all say the same address. A link copied by hand in three places
// is a link that is wrong in two of them, so there is one function and these tests pin it.

const ID = "2cd54f52-7b5d-415d-984e-5c356b4422aa";

describe("the join address", () => {
  it("is the sign-in page, carrying the event as where to land", () => {
    const url = joinUrl(ID);
    expect(url).toContain("/login?next=");
    // The event path, encoded, so a query string cannot swallow it.
    expect(url).toContain(encodeURIComponent(`/e/${ID}`));
    expect(url).not.toContain("/join");
    // Nothing personal in it: no address, no token, no id of a person.
    expect(url).not.toContain("@");
  });

  it("is what the invitation letter hands to that person", () => {
    const letter = invitationLetter({
      eventId: ID,
      eventName: "A weekend away",
      organiser: "Sam",
      to: "them@example.com",
    });

    expect(letter.to).toBe("them@example.com");
    // The letter hands over the address-carrying link, so the sign-in page it opens knows who it is for.
    expect(letter.text).toContain(joinUrl(ID, "them@example.com"));
    expect(letter.text).toContain("for=them%40example.com");
  });

  it("still points at the event it was made for, and not another", () => {
    const other = "f00fce63-0000-4000-8000-000000000000";
    expect(joinUrl(ID)).not.toBe(joinUrl(other));
    expect(joinUrl(other)).toContain(encodeURIComponent(`/e/${other}`));
  });
});
