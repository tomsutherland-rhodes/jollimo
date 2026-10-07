import type { Event } from "@/lib/types";
import { cap, groupFor } from "@/lib/words";

// What the people running an event are called.
//
// Jollimo's own words are "the committee", and the events that have one are happy with that. Where a
// group has a name of its own — the Spring Fair committee, the braai boys, St Andrew's parents — it is
// theirs, and the pages that talk about them say it. And where there is no committee at all, which is
// most of the personal ones, it says "your group" rather than inventing one: see lib/words.ts for which
// kinds of gathering those are.
//
// On its own here rather than in lib/events so the email, the calendar feed and the seed can all reach
// it without pulling in a page's worth of loading.

export function committeeName(event: Pick<Event, "committeeName" | "type">): string {
  return (event.committeeName ?? "").trim() || groupFor(event.type);
}

/** The same, with a capital, for the top of a page. */
export function committeeTitle(event: Pick<Event, "committeeName" | "type">): string {
  return (event.committeeName ?? "").trim() || cap(groupFor(event.type));
}
