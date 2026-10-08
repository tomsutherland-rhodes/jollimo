import type { EventModule } from "@/lib/modules";

// The travel module, describing itself.
//
// This lives with the travel code rather than in the registry, because it is the module's own shape:
// what it is called, what it holds, and what its pages are. The registry in src/lib/modules.ts is
// the list of which of these are switched on, and travel is deliberately not in it — the set of
// event types is being decided from scratch, so this definition sits here ready and unregistered.
//
// To make travel an event type again: import this in src/lib/modules.ts and put it in MODULES.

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
