// The event modules.
//
// An event belongs to exactly one module, and the module decides what the event's pages are. This is
// the seam the whole app is built around: the landing page, My Events and the create form know only
// that an event *has* a module. They never name travel.
//
// Adding one is an entry here and a folder of pages under /e/[id]. Nothing else in the app changes.

export interface ModulePage {
  key: string;
  label: string;
  /** The path under /e/[id]. Empty for the event's own page. */
  segment: string;
}

export interface EventModule {
  key: string;
  name: string;
  /** One line, for the create form and the event's own page. */
  blurb: string;
  pages: ModulePage[];
}

export const TRAVEL: EventModule = {
  key: "travel",
  name: "Travel",
  blurb: "Days, places, what it costs and what to pack.",
  pages: [
    { key: "overview", label: "Overview", segment: "" },
    { key: "itinerary", label: "Itinerary", segment: "itinerary" },
    { key: "budget", label: "Budget", segment: "budget" },
    { key: "packing", label: "Packing", segment: "packing" },
    { key: "links", label: "Bookings", segment: "links" },
  ],
};

export const MODULES: EventModule[] = [TRAVEL];

export const DEFAULT_MODULE = TRAVEL.key;

/** The module an event belongs to, or null if the row names one that no longer exists. */
export function moduleFor(key: string): EventModule | null {
  return MODULES.find((m) => m.key === key) ?? null;
}

/** Where an event lives, and where one of its module's pages lives. */
export function eventPath(id: string, segment = ""): string {
  return segment ? `/e/${id}/${segment}` : `/e/${id}`;
}
