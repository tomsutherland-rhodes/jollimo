import type { Metadata } from "next";
import { EventTabs } from "@/components/planner/EventTabs";
import { Packing } from "@/components/planner/Packing";
import { travelPage } from "@/lib/planner/eventPage";
import { eventMetadata } from "@/lib/planner/meta";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return eventMetadata(id, "packing");
}

export default async function PackingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { event, mod, trip } = await travelPage(id, "packing");

  return (
    <>
      <EventTabs event={event} mod={mod} current="packing" />
      <Packing trip={trip} />
    </>
  );
}
