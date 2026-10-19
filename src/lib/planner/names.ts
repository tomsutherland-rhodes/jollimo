/**
 * Names the templates write when they do not know anybody's name yet.
 *
 * A hosting event starts with "You" and "Your guest"; a roster grown from a headcount fills in
 * "Person 3". They are meant to be renamed, and inside the app they read correctly — "You" is whoever
 * is looking at it. A press link is the one place they are seen by somebody who is not the person who
 * wrote them, and there "Hello You" is not a greeting, it is a link somebody was handed by mistake.
 *
 * So this is not "a bad name"; it is "a name the plan has not been told yet", and the one page that
 * leaves the building says so out loud.
 */
export function isPlaceholderName(name?: string | null): boolean {
  const trimmed = String(name ?? "").trim();
  return trimmed === "You" || trimmed === "Your guest" || /^Person \d+$/.test(trimmed);
}
