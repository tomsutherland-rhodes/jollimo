import type { Metadata } from "next";
import { EventTabs } from "@/components/planner/EventTabs";
import { Links } from "@/components/planner/Links";
import { travelPage } from "@/lib/planner/eventPage";
import { eventMetadata } from "@/lib/planner/meta";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return eventMetadata(id, "links");
}

export default async function LinksPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { event, mod, trip } = await travelPage(id, "links");

  return (
    <>
      <EventTabs event={event} mod={mod} current="links" />
      <Links trip={trip} />
    </>
  );
}
