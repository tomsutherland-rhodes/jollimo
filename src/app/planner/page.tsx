import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { tripsFor } from "@/lib/planner/registry";
import { tripPath } from "@/lib/planner/routes";
import { DEFAULT_SLUG } from "@trips/index";

// The way in.
//
// One trip takes you straight to it — a list of one is a wasted click. Several get a list, with the
// registry's default first. None gets a sentence saying so rather than an empty page, because the
// usual reason is a pack that names nobody, and that is worth being told.

export const metadata: Metadata = { title: "Trips" };

export default async function PlannerIndex() {
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent("/planner")}`);

  const trips = tripsFor(session.email).sort((a, b) => {
    if (a.slug === DEFAULT_SLUG) return -1;
    if (b.slug === DEFAULT_SLUG) return 1;
    return a.name.localeCompare(b.name);
  });

  if (trips.length === 1) redirect(tripPath(trips[0].slug));

  return (
    <div className="planner">
      <main className="pl-wrap" style={{ padding: "4rem 0 6rem" }}>
        <p className="eyebrow">Travel planner</p>
        <h1 className="display" style={{ fontSize: "clamp(2rem, 1.3rem + 2.6vw, 3rem)", marginBottom: "0.6rem" }}>
          Trips
        </h1>

        {trips.length === 0 ? (
          <p className="text-lg text-ink-soft" style={{ maxWidth: "62ch" }}>
            No trip is shared with {session.email} yet. A trip is visible to the addresses written in its
            pack — add yours to the <code>people</code> list in <code>trips/&lt;slug&gt;/trip.ts</code> and it
            will appear here.
          </p>
        ) : (
          <ul className="pl-grid pl-grid-3" style={{ listStyle: "none", margin: "2rem 0 0", padding: 0 }}>
            {trips.map((trip) => (
              <li key={trip.slug} className="card" style={{ margin: 0 }}>
                <Link href={tripPath(trip.slug)} style={{ textDecoration: "none" }}>
                  <h2 style={{ marginTop: 0, marginBottom: "0.3rem", fontSize: "1.2rem" }}>{trip.name}</h2>
                </Link>
                {trip.tagline ? (
                  <p style={{ color: "var(--color-muted)", fontSize: "0.9rem", marginBottom: "0.7rem" }}>
                    {trip.tagline}
                  </p>
                ) : null}
                <p style={{ fontSize: "0.9rem", margin: 0 }}>
                  {trip.rangeShort} · {trip.totalDays} days · {trip.people} travelling
                </p>
                <p style={{ fontSize: "0.9rem", color: "var(--color-muted)", margin: 0 }}>
                  {trip.money(trip.perPerson)} per person
                </p>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
