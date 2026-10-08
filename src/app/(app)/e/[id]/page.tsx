import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EventTabs } from "@/components/planner/EventTabs";
import { Overview } from "@/components/planner/Overview";
import { getSession } from "@/lib/auth";
import { dayLabel, daysToGo, longDate, shortDate, todayISO } from "@/lib/dates";
import { getEvent } from "@/lib/events";
import { moduleFor } from "@/lib/modules";
import { tripFor } from "@/lib/planner/fromEvent";
import { eventMetadata } from "@/lib/planner/meta";

// One event.
//
// The event itself is general — a name, a date, a type — and the type owns everything below it. So
// this page has two jobs: hand off to the module when there is one, and explain itself when there
// is not. The old product's events name types that no longer exist, and a 404 would be a lie about
// data that is still there.

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return eventMetadata(id, "");
}

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return null;

  const event = await getEvent(id, session.account.id);
  if (!event) notFound();

  const mod = moduleFor(event.module);

  if (mod) {
    return (
      <>
        <EventTabs event={event} mod={mod} current="" />
        <Overview trip={tripFor(event)} />
      </>
    );
  }

  return <NoModule event={event} />;
}

/** An event whose type is not registered — the old product's rows, and any row written by hand. */
function NoModule({
  event,
}: {
  event: Awaited<ReturnType<typeof getEvent>> & object;
}) {
  const toGo = daysToGo(event.date, todayISO());

  return (
    <div className="pl-wrap" style={{ padding: "3rem 0 4rem", maxWidth: "42rem" }}>
      <p className="eyebrow text-accent">No event type</p>
      <h1 className="display" style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 2.7rem)", marginBottom: "0.6rem" }}>
        {event.name}
      </h1>
      <p className="text-lg text-ink-soft mb-2">
        {event.days > 1
          ? `${shortDate(event.date)} – ${shortDate(event.endDate)} · ${event.days} days`
          : longDate(event.date)}
        {event.place ? `, ${event.place}` : ""}
      </p>
      <p className="text-sm font-semibold text-accent mb-8">{dayLabel(toGo)}</p>

      <div className="pl-note">
        This event was made as <code>{event.module}</code>, which is not an event type any more, so
        there is nothing to show for it. Its name, its date and its numbers are all still here — it is
        only the plan that has no module behind it.
      </div>

      <p className="mt-8">
        <Link className="text-sm text-muted hover:text-ink" href="/events">
          Back to your events
        </Link>
      </p>
    </div>
  );
}
