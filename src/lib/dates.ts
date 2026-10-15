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

// Months, for the calendar.
//
// The month grid is built out of dates rather than out of Date objects, like everything else here: a
// grid that quietly became instants would lose a day at eight in the evening, which is the bug this
// whole file exists to have stopped making.
//
// Weeks start on Monday — the school week these people live in, and the ISO one. A calendar that
// started on Sunday would cut every weekend in half across two rows.

/** The month an ISO date falls in, as YYYY-MM. */
export function monthOf(iso: string): string {
  return iso.slice(0, 7);
}

/** Whole months added to a YYYY-MM month: "2026-12" + 1 is "2027-01". */
export function addMonths(month: string, months: number): string {
  const [y, m] = month.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const year = Math.floor(total / 12);
  const index = ((total % 12) + 12) % 12;
  return `${String(year).padStart(4, "0")}-${String(index + 1).padStart(2, "0")}`;
}

/** The first day of a month. */
export function monthStart(month: string): string {
  return `${month}-01`;
}

/** How many days a month has. */
export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** "October 2026". */
export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** True for a value shaped like YYYY-MM and a real month. */
export function isMonth(value: string): boolean {
  if (!/^\d{4}-\d{2}$/.test(value)) return false;
  const m = Number(value.slice(5, 7));
  return m >= 1 && m <= 12;
}

/** The day of the month as a number: "2026-10-15" is 15. */
export function dayOfMonth(iso: string): number {
  return Number(iso.slice(8, 10));
}

/** The weekday, Monday = 0 through Sunday = 6. */
export function weekdayIndex(iso: string): number {
  const { y, m, d } = parts(iso);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

/** The grid's heading row, in the same Monday-first order. Two letters, because one T is two days. */
export const WEEKDAY_HEADINGS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

/**
 * The dates a month's grid draws: six weeks of seven, Monday first.
 *
 * Always six rows, so the grid does not change height as months are turned — a calendar that jumps
 * under the thumb is one people lose their place in. The first and last rows carry the neighbouring
 * months' days, which is also how a span crossing a month boundary stays visible.
 */
export function monthGrid(month: string): string[] {
  const start = addDays(monthStart(month), -weekdayIndex(monthStart(month)));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}
