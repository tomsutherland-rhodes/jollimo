import type { Metadata } from "next";
import Link from "next/link";
import "@/components/planner/planner.css";
import { Itinerary } from "@/components/planner/Itinerary";
import { Overview } from "@/components/planner/Overview";
import { buildTrip } from "@/lib/planner/trip";
import type { TripPack } from "@/lib/planner/types";
import lisbonPorto from "@trips/lisbon-porto/trip";

// A plan, for somebody who has not got one yet.
//
// The one page in the app that needs no account, and it exists because of what the Joe Public walk
// found: Jollimo sells itself the moment you SEE an Overview — the money donut, the route, the days —
// and until this page the first thing a curious person met was a box asking for their email address.
//
// It is a REAL plan rather than a mock-up: the reference pack the app was built against, a week in
// Lisbon and Porto, rendered by the same components with the same arithmetic as anybody's trip. That
// matters more than it sounds — a screenshot can lie about a total, this cannot, because there is no
// second implementation of the money to lie with.
//
// Reading a pack straight from trips/ is the registry's job everywhere else. Here it is deliberate:
// the sample is the reference pack, so there is nothing to keep in step, and the day the pack changes
// the sample changes with it.
export const metadata: Metadata = {
  title: "What a plan looks like",
  description: "A real Jollimo plan, read-only, with no account needed.",
};

export default function SamplePage() {
  const trip = buildTrip(lisbonPorto as unknown as TripPack);

  return (
    <>
      <div className="pl-wrap no-print" style={{ paddingTop: "2.4rem", paddingBottom: "0.6rem" }}>
        <p className="eyebrow text-accent">An example</p>
        <h1 className="display text-4xl md:text-5xl mb-3">What a plan looks like</h1>
        <p className="text-lg text-ink-soft mb-2" style={{ maxWidth: "40rem" }}>
          A week in Lisbon and Porto, arranged with Jollimo: every day, everything on it, who it is for,
          what it comes to each, and what to pack. Nothing here is a picture of the app — it is the app,
          reading a real plan.
        </p>
        <p className="text-sm text-muted mb-6" style={{ maxWidth: "40rem" }}>
          Yours starts as a name, a date and a rough number of people, and gets filled in from there.
        </p>
        <p className="flex gap-3 flex-wrap items-center mb-4">
          <Link className="btn btn-accent" href="/start">
            Start your own
          </Link>
          <Link className="text-sm text-muted hover:text-ink" href="/login">
            or sign in
          </Link>
        </p>
      </div>

      <Overview trip={trip} />
      <Itinerary trip={trip} />
    </>
  );
}
