import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { getTripFor } from "./registry";
import { PAGES, type PageKey } from "./trip";

// Page titles.
//
// The prototype set document.title to "Budget · Lisbon & Porto" as it booted. That is worth keeping,
// and it has to happen on the server here — which means the same access check as the page, so a
// title cannot leak a trip's name to somebody it is not shared with.

export async function tripMetadata(slug: string, key: PageKey): Promise<Metadata> {
  const session = await getSession();
  const result = getTripFor(slug, session?.email);
  if (!result.ok) return { title: "Travel planner" };

  const trip = result.trip;
  const label = trip.copy.nav[key] || PAGES.find((p) => p.key === key)?.label || "Trip";

  return {
    title: `${label} · ${trip.name}`,
    description: `${trip.totalDays} days, ${trip.nights} nights, ${trip.people} travelling. ${
      trip.rangeShort
    }. ${trip.copy.cost.desc}`,
  };
}
