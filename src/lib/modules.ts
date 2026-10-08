// The event types Jollimo knows.
//
// Travel is registered. It is the first one and, for now, the only one — the set was emptied and
// this is the decision to start it again with the module that is finished.
//
// An event belongs to exactly one type, and the type decides what the event's pages are. Everything
// above this file — the landing page, Your events, the create form, one event's page — knows only
// that an event *has* a type.
//
// To add another:
//
//   1. the module describes itself, next to its own code. Travel's is in src/lib/planner/module.ts,
//      and it is the shape to copy: a key, a name, a one-line blurb, and its pages.
//   2. import it here and put it in the list below.
//
// Adding travel made one thing true that was not before: /start now offers a form, so events can be
// made. The type's `build()` decides what a new one starts as.

import { TRAVEL } from "@/lib/planner/module";

export interface ModulePage {
  key: string;
  label: string;
  /** The path under /e/[id]. Empty for the event's own page. */
  segment: string;
}

/** What a module is told when an event of its type is made. Enough to build a plan from. */
export interface EventSeedInput {
  name: string;
  /** First day, YYYY-MM-DD. */
  date: string;
  /** How many days it runs, inclusive of both ends. 1 or more. */
  days: number;
  headcount: number;
  /** A currency code, e.g. "SGD". */
  currency: string;
}

export interface EventModule {
  key: string;
  name: string;
  /** One line, for the create form and the event's own page. */
  blurb: string;
  pages: ModulePage[];
  /**
   * The plan a new event of this type starts with.
   *
   * The registry does not know what a module puts here — it is stored as it comes and read back by
   * the module that wrote it. Travel returns a trip pack. A module that returns nothing leaves its
   * events empty, which is a legitimate choice.
   */
  build?(input: EventSeedInput): unknown;
}

export const MODULES: EventModule[] = [TRAVEL];

/** The event type an event belongs to, or null if it names one that is not registered. */
export function moduleFor(key: string): EventModule | null {
  return MODULES.find((m) => m.key === key) ?? null;
}

/** Where an event lives, and where one of its module's pages lives. */
export function eventPath(id: string, segment = ""): string {
  return segment ? `/e/${id}/${segment}` : `/e/${id}`;
}

/**
 * The pages every event has, whatever its type.
 *
 * Who is working on an event is not the plan's business — a wedding has people on it, and so does a
 * trip — so these are the app's pages and they are not declared by a module. They come after the
 * module's own in the tabs, and they are here rather than in the component because the page titles
 * need the same list and a component must not be imported by a library.
 */
export const EVENT_TABS = [{ segment: "people", label: "People" }];

/** What to call one of those pages, or null if the segment is not one of them. */
export function eventTabLabel(segment: string): string | null {
  return EVENT_TABS.find((tab) => tab.segment === segment)?.label ?? null;
}
