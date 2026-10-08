// Dates, in the app's own zone.
//
// The product this used to be lost a day every afternoon for weeks, because `toISOString()` is UTC
// and everybody reading it was eight hours ahead. A date on an event is a calendar date, not an
// instant, so it is written down here rather than taken from whatever the server's clock says:
// Vercel's functions are UTC and a reader's phone is wherever they are.
//
// Asia/Shanghai, because that is where the people using this are. If that stops being true, it is
// one line, and it is this one.

const MS_DAY = 86_400_000;

export const APP_ZONE = "Asia/Shanghai";

/** Today, as YYYY-MM-DD, in the app's zone. */
export function todayISO(clock: Date = new Date()): string {
  // en-CA gives YYYY-MM-DD, which is the only reason it is not "en-GB".
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(clock);
}

/** True for a value shaped like YYYY-MM-DD and a real calendar date. */
export function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d;
}

function parts(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m, d };
}

/** Whole days from today to that date. Negative once it has passed. */
export function daysToGo(iso: string, today: string = todayISO()): number {
  const a = parts(today);
  const b = parts(iso);
  return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / MS_DAY);
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "Friday, 27 November 2026". */
export function longDate(iso: string): string {
  const { y, m, d } = parts(iso);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${weekday}, ${d} ${MONTHS[m - 1]} ${y}`;
}

/** "27 Nov 2026". */
export function shortDate(iso: string): string {
  const { y, m, d } = parts(iso);
  return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`;
}

/** "Today", "Tomorrow", "24 days to go", "3 days ago". */
export function dayLabel(toGo: number): string {
  if (toGo === 0) return "Today";
  if (toGo === 1) return "Tomorrow";
  if (toGo > 1) return `${toGo} days to go`;
  if (toGo === -1) return "Yesterday";
  return `${Math.abs(toGo)} days ago`;
}

/** Adds a whole number of days to a YYYY-MM-DD date. */
export function addDays(iso: string, days: number): string {
  const { y, m, d } = parts(iso);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** How many days an event covers, inclusive of both ends. One day is 1, not 0. */
export function dayCountBetween(startISO: string, endISO: string): number {
  return daysToGo(endISO, startISO) + 1;
}
