import type { TripDay } from "./types";

/**
 * The days of a plan with nothing in them yet.
 *
 * A blank event still has its dates, so it still has its days: the shape the form asked for, and none
 * of the content a template would have invented. Every module that can start blank builds them here,
 * so "blank" means one thing across all four rather than four people's idea of empty.
 *
 * The day's city and title are left as empty strings rather than as prompts ("First base", "The
 * venue"): a prompt is content too, and the board already says Day 1, Day 2 without being told.
 */
export function blankDays(count: number): TripDay[] {
  return Array.from({ length: Math.max(1, Math.floor(count || 1)) }, () => ({
    city: "",
    title: "",
    items: [],
  }));
}
