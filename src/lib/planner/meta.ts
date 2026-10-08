import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { eventFor } from "@/lib/events";
import { eventTabLabel, moduleFor } from "@/lib/modules";

// Page titles for an event's pages.
//
// Like every other read of an event, this goes through the same entitlement check: a title must not
// name a trip to somebody it is not shared with. A layout cannot do this, so each page asks.
export async function eventMetadata(id: string, segment: string): Promise<Metadata> {
  const session = await getSession();
  const event = session ? await eventFor(id, session.account.id, session.email) : null;
  if (!event) return { title: "Event" };

  const page = moduleFor(event.module)?.pages.find((p) => p.segment === segment);
  // A module's page, or one of the pages every event has.
  const label = page?.label ?? eventTabLabel(segment);
  return {
    title: label ? `${label} · ${event.name}` : event.name,
  };
}
