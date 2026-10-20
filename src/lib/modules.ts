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
import { HOSTING } from "@/lib/hosting/module";

export interface ModulePage {
  key: string;
  label: string;
  /** The path under /e/[id]. Empty for the event's own page. */
  segment: string;
  /**
   * Where the tab sits, low first.
   *
   * THE ORDER IS A RANK RATHER THAN AN ARRAY POSITION, because the tabs come from two places: the module's
   * own pages and the engine's (People). Appending the engine's to the end put People after everything and
   * Plan behind two pages that depend on it. A rank lets each page say where it belongs and lets them
   * interleave — 10 the summary you land on, 20 the plan everything else reads, 30 who is in it, 40 who is
   * invited, 50 what it costs, 60 what to bring. Every one of those is derived from the ones before it.
   */
  rank: number;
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
  /**
   * Whether to leave the plan EMPTY — the days, and nothing in them.
   *
   * A new event used to arrive full of somebody else's example: blocks with times and prices, a
   * booking list, a packing list. That is a good answer for a stranger and a bad one for somebody who
   * knows what their weekend is, because the first job becomes deleting a plan they did not ask for.
   * So the number of days is still fitted to the dates — that is the event's own shape, not content —
   * and everything invented is left out.
   *
   * The module decides what "empty" means for its type: a trip is its days, a party is one day.
   */
  blank?: boolean;
}

/**
 * One block of a plan, as a reader that is NOT the module sees it.
 *
 * Deliberately plain, and deliberately not the pack's own vocabulary. The first reader that is not a
 * module is the calendar, which draws every event's days at once and must not learn what a TripPack
 * is: 0032 says `data` is never read except by the module that wrote it, and a calendar reaching into
 * it would be the first thing to break that.
 *
 * So a module reads its own plan and answers in these terms — a label, when, who is looking after it,
 * and two counts. The counts are the two gaps the app already says out loud on the plan: how many
 * people a block is for and how many of them have said nothing, and whether anybody has taken it on.
 */
export interface PlanBlock {
  /** The block's own id, where the plan has one. */
  id?: string;
  /** What to call it: a block's label, or where a night is being spent. */
  label: string;
  /** The exact moment, "HH:MM", when the block has one. */
  time?: string;
  /** Which part of the day, in the plan's own words: "morning", "afternoon", "evening", or null. */
  part?: string | null;
  /** The whole amount, before it is divided. */
  cost?: number;
  /** A night's lodging rather than something on the day. It has no owner in the engine. */
  lodging?: boolean;
  /**
   * Who is looking after it, as an id and as a name.
   *
   * Two fields because they answer two questions: the id is what "nobody has taken it on" is decided
   * by — a block with no owner id is the one that does not happen — and the name is what a reader
   * shows. An id that no longer matches anybody on the list leaves the name null rather than
   * pretending the block is unowned.
   */
  ownerId?: string | null;
  owner?: string | null;
  /** How many people the block is for, and how many of them have not answered. */
  people: number;
  waiting: number;
}

/** One day of a plan, read by something that is not the module. */
export interface PlanDay {
  /** 0-based, matching the plan's own days. The caller turns it into a date. */
  index: number;
  /** The day's own title, e.g. "First base". Empty when the plan has none. */
  title: string;
  /** Where the day is. Empty when the plan does not say. */
  city: string;
  blocks: PlanBlock[];
}

/** What a module is given when something asks to read its plan. */
export interface EventPlanInput {
  /** The event's stored plan, exactly as the module left it. Opaque to everybody else. */
  data: unknown;
}

export interface EventModule {
  key: string;
  name: string;
  /**
   * What this type calls one of its own events, in one word: a trip, a party, a braai, a visit.
   *
   * The money page and the overview drop this into sentences ("whole {thing}"), and the type is the only
   * thing that knows it. Read at RENDER time rather than only when a plan is made, so an event created
   * before its type had a word still reads correctly; a pack may override it in copy.words.
   */
  word?: string;
  /** One line, for the create form and the event's own page. */
  blurb: string;
  /**
   * What "roughly how many people" means for this kind.
   *
   * The create form asks one question for every type, and 40 is a sensible suggestion for a party and a
   * nonsense one for a visit. A type knows its own scale, so it says it here rather than the form guessing:
   * a placeholder and one line of sense, both shown only for the type being made.
   */
  headcount?: { placeholder: string; line: string };
  /**
   * How long a new event of this type usually runs, in days. Omitted means one.
   *
   * The same bargain as `headcount`: a type knows its own scale, so it says it rather than every type
   * being given one answer by the form. A party and a BBQ are a day and do not set this. A visit is a
   * week, and creating one a day long would hand somebody six days to add by hand before they could
   * start — which is the sort of first five minutes this product is not allowed to have.
   *
   * A starting point, not a rule: the dates are the event's, and saving them re-fits the plan.
   */
  defaultDays?: number;
  /**
   * Whether a new event of this type can run for more than one day.
   *
   * A party is a day and a BBQ is an afternoon: asking a form for an end date it cannot honour would
   * produce a row whose header says three days and a plan that holds one. Travel and hosting span, so
   * the create form asks those two for a range and gives the rest a single date.
   */
  spans?: boolean;
  /**
   * Whether money may change hands here as TICKETS rather than as a split.
   *
   * "For us" events divide costs between friends — there is nothing to sell and nobody to sell it to. A
   * type that sets this can be asked the gentle question ("do people pay to come?") and, on a yes, may sell
   * tickets. A type that does not set it never sells anything, whatever the audience.
   */
  sellable?: boolean;
  pages: ModulePage[];
  /**
   * the plan a new event of this type starts with.
   *
   * The registry does not know what a module puts here — it is stored as it comes and read back by
   * the module that wrote it. Travel returns a trip pack. A module that returns nothing leaves its
   * events empty, which is a legitimate choice.
   */
  build?(input: EventSeedInput): unknown;

  /**
   * How this type reads on a calendar, in three words rather than a colour.
   *
   * The month view draws every event at once, so three types on one grid have to be told apart. This
   * used to be `.cal-span[data-mod="party"]` in the stylesheet — a second place that knew a module's
   * name, and the place a fourth type would silently miss. A tone is a description ("this one is
   * warm") that the palette answers; absent means the brand accent.
   */
  tone?: "accent" | "late" | "ink";

  /**
   * How this module's stored plan reads to something that is not this module.
   *
   * The second thing a module declares about itself, and it exists because the calendar draws every
   * event at once: one reader, asking each event's own type, rather than one code path that knows how
   * every type stores its plan. Absent means "nothing here can read this plan", and a calendar draws
   * the event's dates and none of its blocks rather than guessing.
   *
   * It reads what is STORED and nothing else. The seeded fallback in fromEvent.ts is for pages that
   * render a plan the event does not have yet; a calendar using it would draw a template as though it
   * were a fact.
   */
  plan?(input: EventPlanInput): PlanDay[];
}

export const MODULES: EventModule[] = [TRAVEL, PARTY, BBQ, HOSTING];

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
export const EVENT_TABS = [
  { segment: "people", label: "People", rank: 30 },
  { segment: "share", label: "Share", rank: 70 },
];

/** What to call one of those pages, or null if the segment is not one of them. */
export function eventTabLabel(segment: string): string | null {
  return EVENT_TABS.find((tab) => tab.segment === segment)?.label ?? null;
}

/**
 * the plan a new event of this type starts as, for something that only has the event.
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
