import type { Metadata } from "next";
import { Packing } from "@/components/planner/Packing";
import { PlannerChrome, gateFor } from "@/components/planner/gate";
import { tripMetadata } from "@/lib/planner/meta";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return tripMetadata(slug, "packing");
}

export default async function PackingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const gate = await gateFor(slug, "packing");
  if (!gate.ok) return gate.element;

  return (
    <PlannerChrome trip={gate.trip} current="packing" trips={gate.trips}>
      <Packing trip={gate.trip} />
    </PlannerChrome>
  );
}
