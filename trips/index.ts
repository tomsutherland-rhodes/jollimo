import type { TripPack } from "@/lib/planner/types";
import lisbonPorto from "./lisbon-porto/trip";

// Every trip the app knows about.
//
// To add one: `npm run new-trip -- "Kyoto in Spring"`. It copies the template into trips/<slug>/,
// sets the slug and the name, adds the two lines below, and runs the pack checks. By hand it is the
// same thing: copy trips/_template/ to trips/<slug>/, change the slug inside, import it below.
//
// No other file in the app names a trip or knows how many there are. tests/planner-pack.test.ts
// walks this folder and fails if a trip exists here and is not registered, if a folder and its slug
// disagree, or if a pack is missing from this list.
//
// The prototype kept a separate registry of { slug, name, tagline, default } entries beside the
// packs. This is derived from the packs instead: two lists that must agree are two lists that
// eventually disagree, and the slug already has to match the folder.

export const PACKS: TripPack[] = [lisbonPorto];

// Where /planner lands when no trip is named. The prototype marked this inside the registry as
// `default: true`; one trip has to be the front door, and keeping it to one line means there is
// only one place to look when it is the wrong trip.
export const DEFAULT_SLUG = "lisbon-porto";

export function findPack(slug: string): TripPack | null {
  return PACKS.find((p) => p.slug === slug) ?? null;
}

export function slugs(): string[] {
  return PACKS.map((p) => p.slug);
}
