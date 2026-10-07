import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getSession } from "@/lib/auth";
import { denialMessage } from "@/lib/planner/access";
import { getTripFor, registryFor } from "@/lib/planner/registry";
import { plannerIndex, tripPath } from "@/lib/planner/routes";
import type { Trip, TripRegistryEntry } from "@/lib/planner/types";
import { PlannerFooter, PlannerNav } from "./shell";
import type { PageKey } from "@/lib/planner/trip";

// The chrome every planner page wears, and the one way a page reaches a trip.
//
// The access check happens here rather than in each page, so a page cannot forget it: there is no
// exported way to get at a trip without going through gateFor. The prototype had nothing to check
// — the packs were files on a public site — and the prototype's packs now carry phone numbers.

export function PlannerChrome({
  trip,
  current,
  trips,
  children,
}: {
  trip: Trip;
  current: PageKey;
  trips: TripRegistryEntry[];
  children: ReactNode;
}) {
  return (
    <div className="planner">
      <PlannerNav trip={trip} current={current} trips={trips} />
      <main id="main">{children}</main>
      <PlannerFooter trip={trip} current={current} />
    </div>
  );
}

export type Gate =
  | { ok: true; trip: Trip; trips: TripRegistryEntry[] }
  | { ok: false; element: ReactNode };

/**
 * Resolve a trip for somebody, or hand back the page that explains why not.
 *
 * Signing in is a redirect rather than a message, because the login already remembers where you
 * were going; being left off a trip is a message, because there is nothing to redirect to.
 */
export async function gateFor(slug: string, current: PageKey): Promise<Gate> {
  const session = await getSession();

  if (!session) {
    redirect(`/login?next=${encodeURIComponent(tripPath(slug, segmentOf(current)))}`);
  }

  const result = getTripFor(slug, session.email);
  if (result.ok) return { ok: true, trip: result.trip, trips: registryFor(session.email) };

  return {
    ok: false,
    element: <Denied slug={slug} reason={result.reason} />,
  };
}

function segmentOf(current: PageKey): string {
  const found = { overview: "", itinerary: "itinerary", budget: "budget", packing: "packing", links: "links" } as const;
  return found[current];
}

/** Why somebody cannot see a trip, said without pretending the trip does not exist. */
function Denied({ slug, reason }: { slug: string; reason: "no-such-trip" | "not-signed-in" | "nobody-named" | "not-listed" }) {
  const title = reason === "no-such-trip" ? "There is no trip at this address" : "Not your trip";
  const body =
    reason === "no-such-trip"
      ? `Nothing is registered as "${slug}".`
      : denialMessage(reason, slug);

  return (
    <div className="planner">
      <main className="pl-wrap" style={{ padding: "5rem 0", maxWidth: "62ch" }}>
        <p className="eyebrow">Travel planner</p>
        <h1 className="display" style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 2.7rem)", marginBottom: "0.8rem" }}>
          {title}
        </h1>
        <p className="text-lg text-ink-soft">{body}</p>
        <p style={{ marginTop: "2rem" }}>
          <Link className="btn" href={plannerIndex()}>
            All trips
          </Link>
        </p>
      </main>
    </div>
  );
}
