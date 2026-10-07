"use client";

import { useRouter } from "next/navigation";
import { PAGES } from "@/lib/planner/trip";
import { tripPath } from "@/lib/planner/routes";
import type { TripRegistryEntry } from "@/lib/planner/types";

// The trip switcher. The prototype only showed it once a second trip was registered, and this
// keeps that — one trip does not need a control that cannot change anything.
//
// It navigates to the same page of the other trip rather than to that trip's overview: somebody
// comparing two trips is comparing the same page of both.
export function TripSwitcher({ trips, slug }: { trips: TripRegistryEntry[]; slug: string }) {
  const router = useRouter();

  return (
    <label className="pl-trip-switch">
      <span className="pl-trip-switch-label">Trip</span>
      <select
        className="field"
        style={{ minHeight: 38, width: "auto", maxWidth: "18ch" }}
        aria-label="Choose a trip"
        value={slug}
        onChange={(e) => {
          const next = e.target.value;
          const segment = typeof window === "undefined" ? "" : segmentOf(window.location.pathname);
          router.push(tripPath(next, segment));
        }}
      >
        {trips.map((t) => (
          <option key={t.slug} value={t.slug}>
            {t.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The page segment of a path like /planner/lisbon-porto/budget. */
function segmentOf(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  const segment = parts[2] ?? "";
  return PAGES.some((p) => p.segment === segment) ? segment : "";
}
