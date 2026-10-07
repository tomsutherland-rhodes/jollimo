import type { Metadata } from "next";
import { Links } from "@/components/planner/Links";
import { PlannerChrome, gateFor } from "@/components/planner/gate";
import { tripMetadata } from "@/lib/planner/meta";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return tripMetadata(slug, "links");
}

export default async function LinksPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const gate = await gateFor(slug, "links");
  if (!gate.ok) return gate.element;

  return (
    <PlannerChrome trip={gate.trip} current="links" trips={gate.trips}>
      <Links trip={gate.trip} />
    </PlannerChrome>
  );
}
