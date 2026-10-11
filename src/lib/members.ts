import { supabaseAdmin } from "@/lib/auth";
import { getStore, newId, now, type Person } from "@/lib/store";
import { appUrl } from "@/lib/url";

// Who else is working on an event.
//
// The deleted product called these people seats on a committee, and a seat meant "this part of the
// event is your job". This is the same idea with the ceremony taken off: somebody whose address is
// on the event can see and change the whole plan, and there are no tiers.
//
// The invitation is matched on the address, which is what lets it be made before the person has ever
// been here. The first time they sign in with that address the row is claimed, and the address stops
// mattering.

export const MEMBER_ROLE = "member";

/** Lower case, trimmed. Addresses are matched, not displayed, in this file. */
export function normaliseEmail(email: string | null | undefined): string {
  return String(email ?? "").trim().toLowerCase();
}

/**
 * Good enough to catch a typo, and deliberately no more than that.
 *
 * Whether an address is real is settled by the link arriving, not by a pattern — and a pattern that
 * is too clever rejects addresses that work.
 */
export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

/**
 * The account that made the event, so the page can name the owner rather than showing a bare uuid.
 *
 * Found through the event rather than passed in, because an event in the app's own words does not
 * carry its owner's account id around and does not need to.
 */
export async function ownerForEvent(eventId: string): Promise<{ name: string; email: string } | null> {
  const store = await getStore();
  const event = await store.get("events", eventId);
  if (!event) return null;

  const account = await store.get("accounts", event.accountId);
  return account ? { name: account.name, email: account.email } : null;
}

/** Everybody on the event, in the order they were asked. */
export async function membersOf(eventId: string): Promise<Person[]> {
  const store = await getStore();
  const rows = await store.list("people", { eventId, role: MEMBER_ROLE });
  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/**
 * Is this person on the event?
 *
 * By address first, because that is how an invitation is made, and by account id second, because
 * that is what it becomes. Both, because somebody who was invited and has signed in should not lose
 * access if they later change the address on their account.
 */
export async function membership(
  eventId: string,
  accountId: string | null,
  email: string | null | undefined,
): Promise<Person | null> {
  const store = await getStore();

  const byEmail = await store.findOne("people", { eventId, email: normaliseEmail(email), role: MEMBER_ROLE });
  if (byEmail) return byEmail;

  if (!accountId) return null;
  return store.findOne("people", { eventId, userId: accountId, role: MEMBER_ROLE });
}

/**
 * Add somebody to the event.
 *
 * Idempotent: asking twice is one person, because a second row for the same address would mean two
 * invitations, two links, and no way to tell which one is real.
 */
export async function inviteMember(eventId: string, rawEmail: string, name = ""): Promise<Person> {
  const store = await getStore();
  const email = normaliseEmail(rawEmail);

  const existing = await store.findOne("people", { eventId, email, role: MEMBER_ROLE });
  if (existing) return existing;

  return store.insert("people", {
    id: newId(),
    eventId,
    name: name.trim().slice(0, 120) || email.split("@")[0],
    email,
    role: MEMBER_ROLE,
    userId: null,
    token: newId().replace(/-/g, ""),
    phone: "",
    isAdmin: false,
    createdAt: now(),
  });
}

/**
 * Take somebody off the event.
 *
 * The row is loaded and checked against the event before it is removed, so an id from somewhere else
 * cannot delete somebody else's membership. The product this replaces was bitten by exactly that.
 */
export async function removeMember(eventId: string, personId: string): Promise<boolean> {
  const store = await getStore();
  const person = await store.findOne("people", { id: personId, eventId, role: MEMBER_ROLE });
  if (!person) return false;
  await store.remove("people", personId);
  return true;
}

/**
 * The link to send somebody, so that pressing it signs them in and lands them on the event.
 *
 * A token hash rather than a code. A code needs the verifier cookie that only the browser which
 * asked for it has, and the whole point of an invitation is that the person pressing it is
 * somewhere else — a different browser, a phone, a link pasted into WeChat. This is the reason
 * invitations do not go through /auth/callback.
 *
 * Returns null rather than throwing: failing to make a link should not lose the membership that was
 * just created. The link can be made again. There are two ways to fail and both are the same answer —
 * the call came back with an error, and the call could not be made at all.
 */
export async function joinLink(eventId: string, rawEmail: string): Promise<string | null> {
  const email = normaliseEmail(rawEmail);

  // AND IT RETURNS NULL WHEN THE MAKING ITSELF FAILS, which is a promise this function could not
  // keep while supabaseAdmin() was called outside a try. That call THROWS when the deployment has no
  // admin keys — which is every deployment running the in-memory store, including the browser suite —
  // so the People page crashed on the render that was supposed to say "the link could not be made"
  // instead of saying it. The page has carried that copy all along; this is the half that made it
  // reachable, and the membership is written before this is called either way.
  try {
    const { data, error } = await supabaseAdmin().auth.admin.generateLink({ type: "magiclink", email });
    const token = data?.properties?.hashed_token;
    if (error || !token) return null;

    const next = encodeURIComponent(`/e/${eventId}`);
    return `${appUrl()}/join?token_hash=${encodeURIComponent(token)}&type=magiclink&next=${next}`;
  } catch {
    // No admin keys, or a Supabase that could not be reached. Neither is the membership's problem.
    return null;
  }
}

/**
 * Bind every invitation that was waiting for this address to the account that just signed in.
 *
 * Called when a session is made — the callback and the join route — and never from a page render,
 * because it writes.
 */
export async function claimInvitations(accountId: string, email: string): Promise<number> {
  const store = await getStore();
  const waiting = await store.list("people", { email: normaliseEmail(email), role: MEMBER_ROLE });

  let claimed = 0;
  for (const person of waiting) {
    if (person.userId) continue;
    await store.update("people", person.id, { userId: accountId });
    claimed++;
  }
  return claimed;
}
