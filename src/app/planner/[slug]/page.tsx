import type { Metadata } from "next";
import { Overview } from "@/components/planner/Overview";
import { PlannerChrome, gateFor } from "@/components/planner/gate";
import { tripMetadata } from "@/lib/planner/meta";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return tripMetadata(slug, "overview");
}

export default async function TripOverview({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const gate = await gateFor(slug, "overview");
  if (!gate.ok) return gate.element;

  return (
    <PlannerChrome trip={gate.trip} current="overview" trips={gate.trips}>
      <Overview trip={gate.trip} />
    </PlannerChrome>
  );
}
