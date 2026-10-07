import type { TripPack } from "./types";

// Who may see a trip, and who may change it.
//
// One rule, and it has no tiers: a pack names people by email, and everybody it names can do
// anything to it. There is no owner, no viewer, and no invitation to accept — a person signs in
// with the address written in the pack and the trip is theirs. That is also how this app has always
// attached a person to a row: by matching an address against a login.
//
// A pack that names nobody is visible to nobody. That is the direction to fail in, because these
// packs carry real telephone numbers and where somebody is sleeping on a given night.

export type Denial = "not-signed-in" | "nobody-named" | "not-listed";

export type Access = { ok: true } | { ok: false; reason: Denial };

export function normaliseEmail(email: string | null | undefined): string {
  return String(email ?? "").trim().toLowerCase();
}

export function canSee(pack: TripPack, email: string | null | undefined): boolean {
  const me = normaliseEmail(email);
  if (!me) return false;
  return (pack.people ?? []).some((p) => normaliseEmail(p.email) === me);
}

export function checkAccess(pack: TripPack, email: string | null | undefined): Access {
  if (!normaliseEmail(email)) return { ok: false, reason: "not-signed-in" };
  if (!(pack.people ?? []).length) return { ok: false, reason: "nobody-named" };
  if (!canSee(pack, email)) return { ok: false, reason: "not-listed" };
  return { ok: true };
}

/**
 * What to tell somebody who cannot get in.
 *
 * It says what to do rather than what they are not allowed, and it never confirms whether a trip
 * they are not on exists — except in the one case where saying so is the only way to fix it, which
 * is a pack that names nobody at all.
 */
export function denialMessage(reason: Denial, packName: string): string {
  switch (reason) {
    case "not-signed-in":
      return "Sign in and this trip will be here.";
    case "nobody-named":
      return `"${packName}" does not name anyone who can see it yet. Add a people list to its trip pack.`;
    case "not-listed":
      return "This trip is not shared with the address you are signed in as. Whoever set it up can add you to its people list.";
  }
}
