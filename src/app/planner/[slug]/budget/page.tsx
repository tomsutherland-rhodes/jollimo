import type { Metadata } from "next";
import { Budget } from "@/components/planner/Budget";
import { PlannerChrome, gateFor } from "@/components/planner/gate";
import { tripMetadata } from "@/lib/planner/meta";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return tripMetadata(slug, "budget");
}

export default async function BudgetPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const gate = await gateFor(slug, "budget");
  if (!gate.ok) return gate.element;

  return (
    <PlannerChrome trip={gate.trip} current="budget" trips={gate.trips}>
      <Budget trip={gate.trip} />
    </PlannerChrome>
  );
}
