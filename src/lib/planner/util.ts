// The three helpers the engine carried in its head, kept in one place.

export function escapeHtml(s: unknown): string {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

/**
 * Deep-merge for copy overrides. Arrays replace wholesale rather than element-wise, which is what
 * makes `highlights: [...]` in a pack mean that list and not a patch of the default one.
 */
export function deepMerge<T>(base: T, over: unknown): T {
  if (!isPlainObject(over)) return base;
  const out: Record<string, unknown> = {};
  Object.keys(base as object).forEach((k) => {
    out[k] = (base as Record<string, unknown>)[k];
  });
  Object.keys(over).forEach((k) => {
    const b = (base as Record<string, unknown>)[k];
    out[k] = isPlainObject(b) && isPlainObject(over[k]) ? deepMerge(b, over[k]) : over[k];
  });
  return out as T;
}

/**
 * Every date in here is UTC.
 *
 * The prototype did this from the start and it is worth keeping: the app this module lives in lost
 * a day every afternoon for weeks because `toISOString()` is UTC while everybody reading it is
 * eight hours ahead. A trip date is a calendar date, not an instant, so it is built and read in UTC
 * and never in the reader's zone.
 */
export function utcDate(y: number, m: number, d: number): Date {
  return new Date(Date.UTC(y, m - 1, d));
}

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export const MS_DAY = 86400000;

export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export const WEEKDAYS = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
];
