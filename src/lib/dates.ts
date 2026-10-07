// Days and dates, the way Joe thinks about them.

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function daysBetween(fromISO: string, toISO: string): number {
  const a = Date.UTC(+fromISO.slice(0, 4), +fromISO.slice(5, 7) - 1, +fromISO.slice(8, 10));
  const b = Date.UTC(+toISO.slice(0, 4), +toISO.slice(5, 7) - 1, +toISO.slice(8, 10));
  return Math.round((b - a) / 86400000);
}

// How many days until the event. Negative after it.
//
// The start day, always. An event that runs over three days counts down to the first of them, and
// the end date never moves this number: it decides how far the calendar block reaches and when the
// event counts as finished, and nothing else. `today` is only ever passed by the checks.
export function daysToGo(eventDate: string, today = todayISO()): number {
  return daysBetween(today, eventDate);
}

export function addDays(iso: string, days: number): string {
  const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)));
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function longDate(iso: string): string {
  const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)));
  return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export function shortDate(iso: string): string {
  const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)));
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** "24 December": the day and the month, without the weekday or the year. For a heading that already
 *  says which day of the event it is, where "Wed, 24 Dec 2026" is more than the line needs. */
export function dayMonth(iso: string): string {
  const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)));
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
}

/** "18:30" to "6.30pm". Anything unparseable comes back as it went in, rather than as "midnight". */
export function clockTime(hhmm: string | null | undefined): string {
  if (!hhmm) return "";
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return hhmm.trim();
  const h = Number(m[1]);
  const min = m[2];
  if (h < 0 || h > 23) return hhmm.trim();
  const suffix = h < 12 ? "am" : "pm";
  const twelve = h % 12 === 0 ? 12 : h % 12;
  return `${twelve}.${min}${suffix}`;
}

export function dayLabel(days: number): string {
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days > 1) return `${days} days to go`;
  if (days === -1) return "Yesterday";
  return `${-days} days ago`;
}

export function dueLabel(dueDay: number, eventDate: string): string {
  const date = addDays(eventDate, -dueDay);
  if (dueDay === 0) return "On the day";
  if (dueDay < 0) return `${shortDate(date)}, after`;
  return shortDate(date);
}

// ─── Events that run for more than one day ───────────────────────
// A festival is three days, a show is three nights, and a fair can run over a weekend. Everything
// above this line thinks in one day, which is right for most events; these say when there is more
// than one, so the calendar can span it and the app stops calling a running event finished.

/** The last day of an event. The same day, unless somebody gave it an end. */
export function lastDay(date: string, endDate: string | null | undefined): string {
  return endDate && endDate > date ? endDate : date;
}

/** How many days it runs for. One for the usual kind of event. */
export function daySpan(date: string, endDate: string | null | undefined): number {
  return daysBetween(date, lastDay(date, endDate)) + 1;
}

/** Which day of it today is, counting from one, or null when today is not one of them. */
export function dayNumber(date: string, endDate: string | null | undefined, today = todayISO()): number | null {
  if (today < date || today > lastDay(date, endDate)) return null;
  return daysBetween(date, today) + 1;
}

/** True from the day after the last day. On the second day of three, it is not finished. */
export function isFinished(date: string, endDate: string | null | undefined, today = todayISO()): boolean {
  return today > lastDay(date, endDate);
}

/** "Friday, 30 October to Sunday, 1 November 2026". The year only appears once when it is the same. */
export function dateRange(date: string, endDate: string | null | undefined): string {
  const last = lastDay(date, endDate);
  if (last === date) return longDate(date);
  const first = date.slice(0, 4) === last.slice(0, 4) ? longDate(date).replace(/\s+\d{4}$/, "") : longDate(date);
  return `${first} to ${longDate(last)}`;
}

export function addMinutes(hhmm: string, minutes: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  let total = h * 60 + m + minutes;
  total = ((total % 1440) + 1440) % 1440;
  const hh = String(Math.floor(total / 60)).padStart(2, "0");
  const mm = String(total % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

/** The Monday of the week a date is in. Every grid in the app starts the week on Monday. */
export function startOfWeek(iso: string): string {
  const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/**
 * A date moved by whole months, which is how a calendar steps in month view.
 *
 * The day of the month is kept where the target month is long enough for it: the 31st of January
 * becomes the 28th of February rather than the 3rd of March, which is what a calendar does.
 */
export function addMonths(iso: string, months: number): string {
  const target = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1 + months, 1));
  const daysInTarget = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(+iso.slice(8, 10), daysInTarget));
  return target.toISOString().slice(0, 10);
}
