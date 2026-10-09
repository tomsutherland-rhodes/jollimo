import type { Metadata } from "next";
import { EventTabs } from "@/components/planner/EventTabs";
import { DayForm } from "@/components/planner/DayForms";
import { Itinerary } from "@/components/planner/Itinerary";
import { travelPage } from "@/lib/planner/eventPage";
import { eventMetadata } from "@/lib/planner/meta";
import { rosterFor } from "@/lib/planner/sets";

// Day by day, and editable here.
//
// The day form is the editor's own — one implementation, lifted into DayForms so this page and the
// editor cannot drift apart. What this page adds is WHERE it appears: inside the day it changes, and
// behind a closed disclosure, so the itinerary somebody reads, prints or shares is still just the
// itinerary. The `back` it passes is what stops a save from throwing the reader into the editor.

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return eventMetadata(id, "itinerary");
}

export default async function ItineraryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ day?: string }>;
}) {
  const { id } = await params;
  const { day } = await searchParams;
  const { event, mod, trip } = await travelPage(id, "itinerary");

  // A plan that names its people can put a line on some of them; one carrying only a headcount has
  // anonymous slots, and the scope control then offers no names — exactly as it does in the editor.
  const roster = Array.isArray(trip.pack.participants) ? rosterFor(trip.pack) : [];
  const openDay = Number(day) > 0 ? Number(day) : null;

  return (
    <>
      <EventTabs event={event} mod={mod} current="itinerary" />
      <Itinerary
        trip={trip}
        openDay={openDay}
        dayEditor={(dayToEdit, index) => (
          <DayForm
            eventId={event.id}
            day={dayToEdit}
            index={index}
            roster={roster}
            currency={event.currency}
            back={`/e/${event.id}/itinerary`}
            focus={openDay === index + 1}
          />
        )}
      />
    </>
  );
}
