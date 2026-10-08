import type { Metadata } from "next";
import { EventTabs } from "@/components/planner/EventTabs";
import { Itinerary } from "@/components/planner/Itinerary";
import { travelPage } from "@/lib/planner/eventPage";
import { eventMetadata } from "@/lib/planner/meta";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return eventMetadata(id, "itinerary");
}

export default async function ItineraryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { event, mod, trip } = await travelPage(id, "itinerary");

  return (
    <>
      <EventTabs event={event} mod={mod} current="itinerary" />
      <Itinerary trip={trip} />
    </>
  );
}
