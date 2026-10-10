import type { Metadata } from "next";
import Link from "next/link";
import { EventTabs } from "@/components/planner/EventTabs";
import { Itinerary } from "@/components/planner/Itinerary";
import { Note } from "@/components/planner/shell";
import { openEvent, isForOthers } from "@/lib/events";
import { storedPlan, tripFor } from "@/lib/planner/fromEvent";
import { eventMetadata } from "@/lib/planner/meta";
import { consensusOf, rosterFor } from "@/lib/planner/sets";
import { moduleFor, eventPath } from "@/lib/modules";

// The itinerary: what The Plan becomes at the end.
//
// There is no tab for this page, on purpose. The Plan is where the trip is arranged and agreed,
// the Days page is where its words and prices are written, and this is the artifact that comes
// out: a read-only view, held until everybody coming has agreed, reached by the Print button The
// Plan grows when they have. A plan that names nobody has nobody to ask and has always been
// visible.
//
// It is not travelPage() that opens it, because the module no longer declares this page — an
// undeclared page is a 404 there, and this one is deliberately undeclared and deliberately alive.

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return eventMetadata(id, "itinerary");
}

export default async function ItineraryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { event } = await openEvent(id);

  const mod = moduleFor(event.module);
  const pack = storedPlan(event);
  const consensus = consensusOf(pack);
  // Held until the last agreement — but only when the plan is OURS to agree. An event being arranged
  // for other people is never held: those people never signed up to this app, and an artifact the
  // organiser cannot open because a guest ignored a link is the app holding the work hostage. What
  // they have said so far is said on the page instead, in a line that does not print.
  const forOthers = isForOthers(event);

  if (!consensus.settled && !forOthers) {
    const roster = Array.isArray(pack.participants) ? rosterFor(pack) : [];
    const names = (ids: string[]) =>
      ids.map((participantId) => roster.find((person) => person.id === participantId)?.name ?? participantId);

    return (
      <>
        <EventTabs event={event} mod={mod} current="itinerary" />
        <div className="pl-wrap" style={{ paddingTop: "1.8rem", paddingBottom: "5rem" }}>
          <p className="eyebrow text-accent">The itinerary</p>
          <h1 className="display text-5xl md:text-6xl mb-4">Not printed yet</h1>
          <p className="text-lg text-ink-soft mb-3" style={{ maxWidth: "38rem" }}>
            The plan is still moving — blocks being dragged, prices being argued — and this is what
            it becomes when everybody coming has agreed to it.
          </p>
          <p className="text-sm text-muted mb-8" style={{ maxWidth: "38rem" }}>
            {consensus.agreed.length} of {roster.length} have agreed so far. Waiting on{" "}
            {names(consensus.waiting).join(", ")}.
          </p>
          <Link className="btn btn-accent" href={eventPath(event.id, "board")}>
            Go to The Plan
          </Link>
        </div>
      </>
    );
  }

  // Settled, or being arranged for other people: the plan as it stands, ready to read and print.
  return (
    <>
      <EventTabs event={event} mod={mod} current="itinerary" />
      {forOthers && !consensus.settled ? (
        <div className="pl-wrap no-print" style={{ paddingTop: "1.4rem" }}>
          <Note tone="info">
            {consensus.agreed.length} of {pack.participants?.length ?? 0} have agreed to this so far.
            Nobody has to for you to share it — this line stays off the printed page.
          </Note>
        </div>
      ) : null}
      <Itinerary trip={tripFor(event)} />
    </>
  );
}
