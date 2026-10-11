// The event types Jollimo knows.
//
// Three are registered: travel, which is finished, party, which brought guests — the first thing the
// engine needed that travel never asked for — and bbq, which brought nothing at all and is the
// evidence for that claim rather than a restatement of it. A BBQ is the party's shape with a real
// seed, and it needed no new concept: not a page, not a word, not a part of the engine. Two types
// proved the abstraction could hold; the third is the one that says how much of it was the type and
// how much was the engine, and the answer is that almost all of it was the engine.
//
// An event belongs to exactly one type, and the type decides what the event's pages are. Everything
// above this file — the landing page, Your events, the create form, one event's page — knows only
// that an event *has* a type, and /start asks which one the moment this list holds more than one.
//
// To add another:
//
//   1. the module describes itself, next to its own code. Travel's is in src/lib/planner/module.ts,
//      the party's in src/lib/party/module.ts and the BBQ's in src/lib/bbq/module.ts, and they are
//      the shape to copy: a key, a name, a one-line blurb, its pages, and what a new event of its
//      type starts as.
//   2. import it here and put it in the list below.
//
// Adding travel made one thing true that was not before: /start now offers a form, so events can be
// made. The type's `build()` decides what a new one starts as.

import { TRAVEL } from "@/lib/planner/module";
import { PARTY } from "@/lib/party/module";
import { BBQ } from "@/lib/bbq/module";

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

export const MODULES: EventModule[] = [TRAVEL, PARTY, BBQ];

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

/**
 * The plan a new event of this type starts as, for something that only has the event.
 *
 * createEvent() calls a module's build() with the form's answers. This is the same call made from an
 * event that already exists — the row holds the name, the dates, the count and the currency, which
 * is exactly the seed — so a page can ask "what would a new one of these look like?" without knowing
 * which module it is talking to.
 *
 * The one caller is the fallback in fromEvent.ts: a row with nothing stored in `data`, which is
 * either an event made before modules built anything or one whose build() returned nothing. It used
 * to get travel's skeleton whatever type it was, which is how a party would have opened onto six
 * budget categories and a packing list. A module that builds nothing still gets nothing.
 */
export function seedFor(event: {
  module: string;
  name: string;
  date: string;
  days: number;
  headcount: number;
  currency: string;
}): unknown {
  const mod = moduleFor(event.module);
  if (!mod?.build) return null;

  return (
    mod.build({
      name: event.name,
      date: event.date,
      days: Math.max(1, event.days),
      headcount: Math.max(0, event.headcount),
      currency: event.currency,
    }) ?? null
  );
}
