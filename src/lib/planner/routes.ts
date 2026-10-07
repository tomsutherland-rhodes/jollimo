import { PAGES, type PageKey } from "./trip";

// Where a trip lives. The prototype had five html files at the site root and put the trip in a
// query string (?trip=lisbon-porto); this keeps the trip in the path instead, so a page can be
// linked, bookmarked and printed without the slug falling off the end.

export function plannerIndex(): string {
  return "/planner";
}

/** The trip's overview, or one of its pages. */
export function tripPath(slug: string, segment = ""): string {
  return segment ? `/planner/${slug}/${segment}` : `/planner/${slug}`;
}

export function pagePath(slug: string, key: PageKey): string {
  const page = PAGES.find((p) => p.key === key);
  return tripPath(slug, page ? page.segment : "");
}

/** Which page a route segment is, for marking the nav. */
export function keyForSegment(segment: string): PageKey | null {
  const page = PAGES.find((p) => p.segment === segment);
  return page ? page.key : null;
}
