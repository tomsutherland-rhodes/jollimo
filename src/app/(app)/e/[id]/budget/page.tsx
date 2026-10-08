import type { Metadata } from "next";
import { Budget } from "@/components/planner/Budget";
import { EventTabs } from "@/components/planner/EventTabs";
import { travelPage } from "@/lib/planner/eventPage";
import { eventMetadata } from "@/lib/planner/meta";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return eventMetadata(id, "budget");
}

export default async function BudgetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { event, mod, trip } = await travelPage(id, "budget");

  return (
    <>
      <EventTabs event={event} mod={mod} current="budget" />
      <Budget trip={trip} />
    </>
  );
}
