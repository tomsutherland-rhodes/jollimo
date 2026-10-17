import { readPayload, signPayload } from "./press";

// A guest's link, and the answer it is for.
//
// THE GUEST ACCOUNT PROBLEM, RESOLVED WITHOUT ACCOUNTS. A guest is somebody who was asked to come: on a
// party they are forty people, most of whom will never want a login, and asking them to make one to say
// "yes, and I'm vegetarian" is how a guest list ends up in a group chat instead. So a guest gets a link
// instead. It names the event and the guest, it is signed with the same key as a traveller's press, and
// it grants exactly one thing: the right to answer for that one guest.
//
// It is NOT an account and it is NOT the plan. Whoever holds it can read the invitation — what it is,
// when, where — and set that guest's answer and dietary note. They cannot see the money, the other
// guests, the running order, or change anything else. That ceiling is the same bargain press.ts makes,
// and it is why the link can be emailed to a stranger.
//
// Derived rather than stored, for the reasons press.ts gives: no token column, no migration for plans
// that already exist, no write on a page render, and no way for two clients to mint two different links
// for one guest. The price is the same one: revoking means rotating the secret, which revokes every link
// at once.

export interface GuestIdentity {
  eventId: string;
  guestId: string;
}

/** The prefix that keeps this namespace apart from a press token's `eventId:participantId`. */
const PREFIX = "guest";

/** The link that answers for one guest, or null when this deployment has no secret to sign with. */
export function guestToken(eventId: string, guestId: string): string | null {
  if (!eventId || !guestId) return null;
  return signPayload(`${PREFIX}:${eventId}:${guestId}`);
}

/** Where a guest's invitation lives. Null when there is no link to give. */
export function guestPath(eventId: string, guestId: string): string | null {
  const token = guestToken(eventId, guestId);
  return token ? `/rsvp/${token}` : null;
}

/**
 * Who a guest token is for, or null.
 *
 * Null for everything that is not ours: a bad signature, a malformed payload, a press token, a token
 * signed with a rotated secret. The caller shows one page for all of them, because the difference is not
 * the reader's problem.
 */
export function readGuestToken(token: string | null | undefined): GuestIdentity | null {
  const payload = readPayload(token);
  if (!payload) return null;

  const parts = payload.split(":");
  if (parts.length !== 3) return null;

  const [prefix, eventId, guestId] = parts;
  if (prefix !== PREFIX || !eventId || !guestId) return null;

  return { eventId, guestId };
}
