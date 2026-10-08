import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/auth";
import { dayLabel, daysToGo, longDate, shortDate, todayISO } from "@/lib/dates";
import { getEvent } from "@/lib/events";
import { moduleFor } from "@/lib/modules";

// One event.
//
// The event itself is general — a name, a date, a module — and the module owns everything below
// that. This page is the module's front door: it says what the event is and what the module holds.
//
// Reading it needs the account that owns it. getEvent() cannot be asked for an event without one, so
// somebody else's event is indistinguishable from one that does not exist, which is how it should be.

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const session = await getSession();
  const event = session ? await getEvent(id, session.account.id) : null;
  return { title: event ? event.name : "Event" };
}

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return null;

  const event = await getEvent(id, session.account.id);
  if (!event) notFound();

  const mod = moduleFor(event.module);
  const toGo = daysToGo(event.date, todayISO());

  return (
    <>
      <p className="eyebrow text-accent">{mod ? mod.name : event.module}</p>
      <h1 className="display text-5xl md:text-6xl mb-4">{event.name}</h1>

      <p className="text-lg text-ink-soft mb-2">
        {event.days > 1
          ? `${shortDate(event.date)} – ${shortDate(event.endDate)} · ${event.days} days`
          : longDate(event.date)}
        {event.place ? `, ${event.place}` : ""}
        {event.headcount ? ` · about ${event.headcount} people` : ""}
      </p>
      <p className="text-sm font-semibold text-accent mb-10">{dayLabel(toGo)}</p>

      <div className="card max-w-2xl">
        <h2 className="display-md text-2xl mb-3">What this holds</h2>
        {mod ? (
          <>
            <p className="text-muted mb-4">{mod.blurb}</p>
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {mod.pages.map((page) => (
                <li
                  key={page.key}
                  className="flex justify-between gap-4 py-2 border-b border-rule last:border-b-0 text-sm"
                >
                  <span>{page.label}</span>
                  <span className="text-muted">empty</span>
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted mt-5">
              This event exists, and the {mod.name.toLowerCase()} planner&rsquo;s pages are being moved onto
              it now. Until they land, the finished example is at{" "}
              <Link href="/planner/lisbon-porto">the travel example</Link>.
            </p>
          </>
        ) : (
          <p className="text-muted">
            This event names a module called <code>{event.module}</code>, which does not exist any more.
            Nothing can be shown for it.
          </p>
        )}
      </div>

      <p className="mt-8">
        <Link className="text-sm text-muted hover:text-ink" href="/events">
          Back to your events
        </Link>
      </p>
    </>
  );
}
