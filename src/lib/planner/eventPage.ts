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
// TWO PAGES ARE DELIBERATELY NOT DECLARED, and so not here. People is the app's own page, true of
// every event whatever its type; and the itinerary is the artifact The Plan produces, reached by the
// Print button when everybody has agreed rather than by a tab. Both do their own openEvent() and say
// so where they live.
//
// The travel assumption is deliberate and temporary. There is one module; when there is a second,
// this is where a dispatch on `mod.key` goes, and nothing outside this file changes.

export interface EventPage {
  event: PlannerEvent;
  mod: EventModule;
  page: ModulePage;
  trip: Trip;
}

export async function travelPage(id: string, segment: string): Promise<EventPage> {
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
