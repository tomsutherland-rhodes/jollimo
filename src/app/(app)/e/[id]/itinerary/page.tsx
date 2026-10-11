import type { Metadata } from "next";
import { EventTabs } from "@/components/planner/EventTabs";
import { Itinerary } from "@/components/planner/Itinerary";
import { openEvent } from "@/lib/events";
import { tripFor } from "@/lib/planner/fromEvent";
import { eventMetadata } from "@/lib/planner/meta";
import { moduleFor } from "@/lib/modules";

// The itinerary: what The Plan becomes at the end.
//
// There is no tab for this page, on purpose. The Plan is where the trip is arranged and the Days
// page is where its words and prices are written; this is the artifact that comes out — a read-only
// view, and one that is readable WHENEVER. Nothing holds it back: a plan is a plan while it is being
// moved, and this is that plan said in order, so there is no ceremony to pass before reading it.
//
// It is not modulePage() that opens it, because the module no longer declares this page — an
// undeclared page is a 404 there, and this one is deliberately undeclared and deliberately alive.

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return eventMetadata(id, "itinerary");
}

export default async function ItineraryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { event } = await openEvent(id);

  const mod = moduleFor(event.module);

  return (
    <>
      <EventTabs event={event} mod={mod} current="itinerary" />
      <Itinerary trip={tripFor(event)} />
    </>
  );
}
