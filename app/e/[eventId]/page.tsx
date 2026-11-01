import { EventWorkspace } from "@/components/event/EventWorkspace";

export default async function EventPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  return <EventWorkspace eventId={eventId} />;
}
