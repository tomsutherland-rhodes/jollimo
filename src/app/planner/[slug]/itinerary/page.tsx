import type { Metadata } from "next";
import { Itinerary } from "@/components/planner/Itinerary";
import { PlannerChrome, gateFor } from "@/components/planner/gate";
import { tripMetadata } from "@/lib/planner/meta";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return tripMetadata(slug, "itinerary");
}

export default async function ItineraryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const gate = await gateFor(slug, "itinerary");
  if (!gate.ok) return gate.element;

  return (
    <PlannerChrome trip={gate.trip} current="itinerary" trips={gate.trips}>
      <Itinerary trip={gate.trip} />
    </PlannerChrome>
  );
}
