import { notFound } from "next/navigation";
import { openEvent, type PlannerEvent } from "@/lib/events";
import { eventPath, moduleFor, type EventModule, type ModulePage } from "@/lib/modules";
import { tripFor } from "./fromEvent";
import type { Trip } from "./types";

// One page of one event.
//
// Every page under /e/[id] that a module declares goes through this, so the access check and the
// module check happen once and in one place: the event has to be yours or one you are on, it has to
// name a module that exists, and that module has to declare the page being asked for. Anything else
// is a 404 rather than a half-rendered page.
//
// The module check is the interesting half now that there are two types. `packing` is declared by
// travel and not by party, so /e/[party-id]/packing is a 404 rather than a page showing a party an
// empty packing list — which is the whole of what "a module is a lens" means in one line of code.
// Nothing in here knows which types exist: it asks the module that owns the page.
//
// TWO PAGES ARE DELIBERATELY NOT DECLARED, and so not here. People is the app's own page, true of
// every event whatever its type; and the itinerary is the artifact The Plan produces, reached from
// The Plan rather than by a tab. Both do their own openEvent() and say so where they live.

export interface EventPage {
  event: PlannerEvent;
  mod: EventModule;
  page: ModulePage;
  trip: Trip;
}

export async function modulePage(id: string, segment: string): Promise<EventPage> {
  const { event } = await openEvent(id);

  const mod = moduleFor(event.module);
  if (!mod) notFound();

  const page = mod.pages.find((p) => p.segment === segment);
  if (!page) notFound();

  return { event, mod, page, trip: tripFor(event) };
}

/** Where an event's page is, for the tabs. */
export function pageHref(event: PlannerEvent, page: ModulePage): string {
  return eventPath(event.id, page.segment);
}
