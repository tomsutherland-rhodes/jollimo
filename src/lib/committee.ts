import type { Event } from "@/lib/types";

// What the people running an event are called.
//
// Jollimo's own words are "the committee", and most events are happy with that. Where a group has a
// name of its own — the Spring Fair committee, the braai boys, St Andrew's parents — it is theirs,
// and the pages that talk about them say it. On its own here rather than in lib/events so the email,
// the calendar feed and the seed can all reach it without pulling in a page's worth of loading.

export function committeeName(event: Pick<Event, "committeeName">): string {
  return (event.committeeName ?? "").trim() || "the committee";
}

/** The same, with a capital, for the top of a page. */
export function committeeTitle(event: Pick<Event, "committeeName">): string {
  return (event.committeeName ?? "").trim() || "The committee";
}
