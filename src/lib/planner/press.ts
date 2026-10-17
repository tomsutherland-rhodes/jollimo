import { createHmac, timingSafeEqual } from "node:crypto";

// One person's press, as a link.
//
// The thing this is FOR is a single question — are you in? — asked of somebody who may have no
// account, no password, and no interest in learning either. So the link is the whole of it: it names
// the trip and the person, it is signed, and it grants exactly one thing, which is the right to answer
// as that person. It does NOT grant the event. Somebody holding a press link cannot read the plan,
// cannot see the money, and cannot move a block; they can say yes or no and nothing else.
//
// That distinction is what makes handing it over reasonable ("hand over their proxy to a third
// person"): what you hand over is your answer, not your account. The page says whose answers are being
// given, and the plan records whether an answer came from the person or from somebody holding their
// link.
//
// WHY DERIVED RATHER THAN STORED. There is no token column and no token row: the token is an HMAC over
// `eventId:participantId`, so it works on every plan that already exists — including the ones written
// before this was thought of — with no migration, no write on a page render, and no way for two
// clients to mint two different links for one person. The price is that links cannot be revoked
// individually: revoking means changing the secret, which revokes all of them at once. That is the
// right trade for a yes/no about a holiday, and it is written down here rather than discovered later.

const DEV_SECRET = "jollimo-dev-press";

/**
 * The secret a press link is signed with, or null when there is none good enough.
 *
 * The service-role key stands in when no dedicated secret is configured, because it is the one secret
 * this app is guaranteed to have on the server — but a dedicated JOLLIMO_PRESS_SECRET wins when it is
 * set, so links can be revoked without rotating the database credentials.
 *
 * In production a missing secret means NO LINKS rather than forgeable ones: anybody could compute an
 * HMAC with a key they know, which would let them answer as anybody. Development and test get a fixed
 * key so that a link pasted into a browser test keeps working.
 */
function secret(): string | null {
  const own = process.env.JOLLIMO_PRESS_SECRET?.trim();
  if (own) return own;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (service) return service;
  if (process.env.NODE_ENV === "production") return null;
  return DEV_SECRET;
}

function sign(payload: string, key: string): string {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

/** What a press token names: the trip, and the person answering. */
export interface PressIdentity {
  eventId: string;
  participantId: string;
}

/**
 * A signed payload, as a link-safe token — or null when this deployment has no secret to sign with.
 *
 * Exported because the app has more than one thing that is "a signed claim about one person, answerable
 * without an account": a traveller's press, and a guest's RSVP. They share the signer and the secret, so
 * there is one place that decides what a key is, and one place to rotate.
 */
export function signPayload(payload: string): string | null {
  const key = secret();
  if (!key || !payload) return null;
  const encoded = Buffer.from(payload, "utf8").toString("base64url");
  return `${encoded}.${sign(encoded, key)}`;
}

/**
 * The payload a token carries, or null when it does not verify.
 *
 * A token that does not verify, that is malformed, or that was signed with a different secret is null —
 * the caller shows the same "this link is not ours" answer for all three, because the difference between
 * a wrong signature and a stale one is not the reader's problem.
 */
export function readPayload(token: string | null | undefined): string | null {
  const key = secret();
  const raw = (token ?? "").trim();
  if (!key || !raw.includes(".")) return null;

  const [payload, signature] = raw.split(".");
  if (!payload || !signature) return null;

  const expected = sign(payload, key);
  const a = Buffer.from(signature, "utf8");
  const b = Buffer.from(expected, "utf8");
  // Length first: timingSafeEqual throws on a length mismatch, and a short forgery is still a forgery.
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  return Buffer.from(payload, "base64url").toString("utf8");
}

/**
 * The link that answers for one person, or null when this deployment has no secret to sign with.
 *
 * Null rather than a throw: a page that cannot offer a link should say nothing about one, and a
 * production misconfiguration should not take the plan down with it.
 */
export function pressToken(eventId: string, participantId: string): string | null {
  if (!eventId || !participantId) return null;

  // The payload carries the identity in the clear, base64url'd. It is not a secret — it is the claim,
  // and the signature is what makes it one this app issued.
  return signPayload(`${eventId}:${participantId}`);
}

/** Where a person's press lives. Null when there is no link to give. */
export function pressPath(eventId: string, participantId: string): string | null {
  const token = pressToken(eventId, participantId);
  return token ? `/you/${token}` : null;
}

/**
 * Who a token is for, or null.
 *
 * A token that does not verify, that names nothing, or that was signed with a different secret is
 * null — the caller then shows the same "this link is not ours" page for all three, because the
 * difference between a wrong signature and a stale one is not the reader's problem.
 */
export function readPressToken(token: string | null | undefined): PressIdentity | null {
  const payload = readPayload(token);
  if (!payload) return null;

  // EXACTLY TWO PARTS. A guest's link is signed with the same key and carries a prefix, and without
  // this guard a guest token handed to /you/ would parse as an event called "guest" — a lookup that
  // fails, so nothing breaks, but a namespace that is only kept apart by luck is not kept apart.
  const parts = payload.split(":");
  if (parts.length !== 2) return null;

  const [eventId, participantId] = parts;
  if (!eventId || !participantId) return null;
  return { eventId, participantId };
}
