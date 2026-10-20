import type { Metadata } from "next";
import Link from "next/link";
import { EventTabs } from "@/components/planner/EventTabs";
import { DeleteEvent } from "@/components/planner/DeleteEvent";
import { Overview } from "@/components/planner/Overview";
import { NextUp, planIsPriced } from "@/components/planner/NextUp";
import { openEvent, ownsEvent, type PlannerEvent } from "@/lib/events";
import { membersOf } from "@/lib/members";
import { dayLabel, daysToGo, longDate, shortDate, todayISO } from "@/lib/dates";
import { moduleFor } from "@/lib/modules";
import { tripFor } from "@/lib/planner/fromEvent";
import { eventMetadata } from "@/lib/planner/meta";
import { plural } from "@/lib/planner/summary";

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
  // Redirects when it is not yours and not one you are on. No session can reach this page.
  const { event, session } = await openEvent(id);

  // Who may take the whole thing away. A member can work on the plan; the owner is the one whose list
  // it is on, and ownsEvent() is the same check the action makes before it removes anything.
  const owned = await ownsEvent(event.id, session.account.id);

  const mod = moduleFor(event.module);

  if (mod) {
    const trip = tripFor(event);
    // The three things a plan that has not got going yet is waiting on, derived from the plan
    // itself and from who can get in — never stored, so there is nothing to keep in step.
    const named = Array.isArray(trip.pack.participants);
    const priced = planIsPriced(trip.pack);
    // Whether there is anything on the plan at all. `priced` was standing in for this, so a plan full
    // of unpriced activities was told to "add the first thing you will do".
    const hasPlan = (trip.pack.days ?? []).some((day) => Boolean(day.lodging) || (day.items ?? []).length > 0);
    const shared = (await membersOf(event.id)).length > 0;

    return (
      <>
        <EventTabs event={event} mod={mod} current="" />
        <NextUp
          eventId={event.id}
          eventName={event.name}
          hasPlan={hasPlan}
          named={named}
          priced={priced}
          shared={shared}
        />
        <Overview trip={trip} />
        {owned ? <DeleteEvent eventId={event.id} name={event.name} /> : null}
      </>
    );
  }

  return <NoModule event={event} owned={owned} />;
}

/** An event whose type is not registered — the old product's rows, and any row written by hand. */
function NoModule({ event, owned }: { event: PlannerEvent; owned: boolean }) {
  const toGo = daysToGo(event.date, todayISO());

  return (
    <div className="pl-wrap" style={{ padding: "3rem 0 4rem", maxWidth: "42rem" }}>
      <p className="eyebrow text-accent">No event type</p>
      <h1 className="display" style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 2.7rem)", marginBottom: "0.6rem" }}>
        {event.name}
      </h1>
      <p className="text-lg text-ink-soft mb-2">
        {event.days > 1
          ? `${shortDate(event.date)} – ${shortDate(event.endDate)} · ${plural(event.days, "day")}`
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

      {/* An event nobody can open is exactly the one somebody wants off their list, so the offer is
          here too rather than only on a page a module drew. */}
      {owned ? <DeleteEvent eventId={event.id} name={event.name} /> : null}
    </div>
  );
}

