import type { TripPack } from "@/lib/planner/types";
import lisbonPorto from "./lisbon-porto/trip";

// Every trip the app knows about.
//
// To add one: copy trips/_template/ to trips/<slug>/, change the slug inside it, import it below.
// That is the whole of it. No other file in the app names a trip or knows how many there are, which
// is the property the prototype enforced with a test — and tests/planner-engine.test.ts still does,
// by failing if the engine source mentions a destination.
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
