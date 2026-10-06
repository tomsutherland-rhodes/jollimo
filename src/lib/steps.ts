import type { Step } from "@/lib/types";

// A job this committee decided not to do. It is out of the way but not gone, which is the whole
// point: it can be put back, and Jollimo can notice what a committee always drops.
//
// Every list of work goes through here, so a dropped job cannot leak back onto a page, a brief, the
// Monday email or the calendar. loadEvent does it once for the pages; the three places that read
// steps straight from the store — the work page, the weekly email and the calendar feed — call this
// themselves, which is why it lives on its own here rather than inside the event bundle.
export function liveSteps(steps: Step[]): Step[] {
  return steps.filter((s) => !s.droppedAt);
}

/** The other half: what this event has decided not to do. */
export function droppedSteps(steps: Step[]): Step[] {
  return steps.filter((s) => s.droppedAt);
}
