import { DEFAULT_SLUG, PACKS, findPack } from "@trips/index";
import { canSee, checkAccess, type Denial } from "./access";
import { buildTrip } from "./trip";
import type { Trip, TripPack, TripRegistryEntry } from "./types";

// Reading the trips the app ships.
//
// Packs are modules, so this is plain data: no filesystem, no runtime evaluation, no path
// resolution, and every pack is checked against the contract by the compiler at build time.
//
// What is in here is somebody's phone number, their insurance policy and where they sleep on a
// given night. It is for server components only. Nothing in src/lib/planner may be imported into a
// `"use client"` component, and tests/planner-boundary.test.ts fails if one does — the alternative
// is a pack's contents landing in a browser bundle.

export { DEFAULT_SLUG };

export function listPacks(): TripPack[] {
  return PACKS;
}

export function getPack(slug: string): TripPack | null {
  return findPack(slug);
}

export function getTrip(slug: string): Trip | null {
  const pack = findPack(slug);
  return pack ? buildTrip(pack) : null;
}

/** Every trip this address may see, built and ready. The access check is not optional here. */
export function tripsFor(email: string | null | undefined): Trip[] {
  return PACKS.filter((p) => canSee(p, email)).map(buildTrip);
}

/**
 * The trips to offer in the switcher.
 *
 * Filtered by access as well, and that is the point: a switcher listing a trip somebody cannot open
 * would leak the fact that it exists, and its name, to somebody it is not for.
 */
export function registryFor(email: string | null | undefined): TripRegistryEntry[] {
  return PACKS.filter((p) => canSee(p, email)).map((p) => ({
    slug: p.slug,
    name: p.name,
    tagline: p.tagline,
  }));
}

export type TripResult =
  | { ok: true; trip: Trip }
  | { ok: false; reason: "no-such-trip" | Denial };

/**
 * The one way a page should reach a trip.
 *
 * It answers with either the trip or the reason it cannot be shown, so a page cannot accidentally
 * skip the access check by reaching for getTrip() — and so a denial can be explained rather than
 * rendered as a blank page or a 404 that pretends the trip does not exist.
 */
export function getTripFor(slug: string, email: string | null | undefined): TripResult {
  const pack = findPack(slug);
  if (!pack) return { ok: false, reason: "no-such-trip" };
  const access = checkAccess(pack, email);
  if (!access.ok) return { ok: false, reason: access.reason };
  return { ok: true, trip: buildTrip(pack) };
}
