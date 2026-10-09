import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { eventFor } from "@/lib/events";
import { eventTabLabel, moduleFor } from "@/lib/modules";

// Page titles for an event's pages.
//
// Like every other read of an event, this goes through the same entitlement check: a title must not
// name a trip to somebody it is not shared with. A layout cannot do this, so each page asks.

/**
 * The pages that exist without a module declaring them, and what they are called.
 *
 * People is the app's own page, true of every event whatever its type. The itinerary is The Plan's
 * artifact: no tab, reached by the Print button, and still a page with a name — a printed itinerary
 * headed only with the event's name would lose the one word that says what it is.
 */
const UNDECLARED: Record<string, string> = { people: "People", itinerary: "Itinerary" };

export async function eventMetadata(id: string, segment: string): Promise<Metadata> {
  const session = await getSession();
  const event = session ? await eventFor(id, session.account.id, session.email) : null;
  if (!event) return { title: "Event" };

  const page = moduleFor(event.module)?.pages.find((p) => p.segment === segment);
  // A module's page, one of the pages every event has, or one of the two that live outside a module.
  const label = page?.label ?? eventTabLabel(segment) ?? UNDECLARED[segment];
  return {
    title: label ? `${label} · ${event.name}` : event.name,
  };
}
