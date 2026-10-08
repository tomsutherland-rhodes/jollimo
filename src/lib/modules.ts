// The event types Jollimo knows.
//
// THIS LIST IS EMPTY ON PURPOSE. Travel is written and working, and it is not registered here —
// starting from scratch means the set of event types is a decision rather than an inheritance.
//
// An event belongs to exactly one type, and the type decides what the event's pages are. Everything
// above this file — the landing page, Your events, the create form, one event's page — knows only
// that an event *has* a type. None of them names travel, and none of them names a kind of event.
//
// To add one:
//
//   1. the module describes itself, next to its own code. Travel's is in src/lib/planner/module.ts,
//      and it is the shape to copy: a key, a name, a one-line blurb, and its pages.
//   2. import it here and put it in the list below.
//
// Two things happen the moment there is one entry: /start stops saying there is nothing to make,
// and events made from it open on that module's pages.
//
// While the list is empty, /start will not make an event. That is deliberate: the `type` column
// cannot be null, so an event with no type is a row that can never be opened and never be rendered
// — exactly the state the old product's events are in now.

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

export const MODULES: EventModule[] = [];

/** The event type an event belongs to, or null if it names one that is not registered. */
export function moduleFor(key: string): EventModule | null {
  return MODULES.find((m) => m.key === key) ?? null;
}

/** Where an event lives, and where one of its module's pages lives. */
export function eventPath(id: string, segment = ""): string {
  return segment ? `/e/${id}/${segment}` : `/e/${id}`;
}
