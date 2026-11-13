// TIME, IN A PLAN'S OWN ZONE.
//
// The day surface and the week surface must agree about what "09:00 on the 14th" means, including on the two days a
// year when the clocks move. These helpers were living inside the day component; the week view needs the same
// arithmetic, so they live here and both ask them.

export const DAY_START_HOUR = 6;
export const DAY_END_HOUR = 24;
export const HOUR_PX = 62;
export const SNAP_MINUTES = 15;

export function zoneParts(date: Date, timeZone: string): Record<string, number> {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts: Record<string, number> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  if (parts.hour === 24) parts.hour = 0;
  return parts;
}

/** How far ahead of UTC this zone is at this instant, in milliseconds. */
export function offsetMs(date: Date, timeZone: string): number {
  const p = zoneParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - date.getTime();
}

/** A wall-clock time in a zone, as an instant. Two passes, so it is right on the days the clocks move. */
export function zonedISO(dayKey: string, hhmm: string, timeZone: string): string {
  const [hour, minute] = hhmm.split(":").map(Number);
  const [year, month, day] = dayKey.split("-").map(Number);
  const guess = Date.UTC(year, month - 1, day, hour || 0, minute || 0, 0);
  let stamp = guess - offsetMs(new Date(guess), timeZone);
  stamp = guess - offsetMs(new Date(stamp), timeZone);
  return new Date(stamp).toISOString();
}

export function dayKeyOf(iso: string, timeZone: string): string {
  const p = zoneParts(new Date(iso), timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

export function minutesOfDay(iso: string, timeZone: string): number {
  const p = zoneParts(new Date(iso), timeZone);
  return p.hour * 60 + p.minute;
}

export function todayKey(timeZone: string): string {
  return dayKeyOf(new Date().toISOString(), timeZone);
}

export function shiftDay(dayKey: string, days: number): string {
  const [year, month, day] = dayKey.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return shifted.toISOString().slice(0, 10);
}

export function dayLabel(dayKey: string, timeZone: string): string {
  const instant = zonedISO(dayKey, "12:00", timeZone);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(instant));
}

/** Just the weekday and the number, for a column heading. */
export function shortDayLabel(dayKey: string, timeZone: string): { weekday: string; day: string } {
  const instant = zonedISO(dayKey, "12:00", timeZone);
  const date = new Date(instant);
  return {
    weekday: new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short" }).format(date),
    day: new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short" }).format(date),
  };
}

export function clockLabel(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}

export function hhmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export function snap(minutes: number): number {
  return Math.round(minutes / SNAP_MINUTES) * SNAP_MINUTES;
}

export type Parsed = { title: string; start: number; end: number };

/**
 * "9-11 breakfast at the market" is the fastest way to put something in a day. Understands 9-11, 9.30-11,
 * 9am-11:15am, and leaves the rest to the form.
 */
export function parseQuickAdd(text: string): Parsed | null {
  const match = text.match(
    /^\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\s*(?:-|–|to)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\s+(.+)$/i,
  );
  if (!match) return null;
  const [, h1, m1, ap1, h2, m2, ap2, title] = match;

  const to24 = (hourText: string, minuteText: string | undefined, suffix: string | undefined): number => {
    let hour = Number(hourText);
    const minute = minuteText ? Number(minuteText) : 0;
    const marker = (suffix ?? "").toLowerCase();
    if (marker === "pm" && hour < 12) hour += 12;
    if (marker === "am" && hour === 12) hour = 0;
    return Math.min(24 * 60, hour * 60 + minute);
  };

  let start = snap(to24(h1, m1, ap1));
  let end = snap(to24(h2, m2, ap2));
  if (!ap1 && !ap2) {
    const morning = start < 12 && end <= 12;
    if (!morning) {
      if (start >= 1 && start < 12) start += 12 * 60;
      if (end >= 1 && end < 12) end += 12 * 60;
    }
  }
  if (end <= start) return null;
  return { title: title.trim(), start, end };
}
