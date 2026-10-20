import { dayItemsInScheduleOrder } from "./blocks";
import type { Trip } from "./types";

// The plan, as calendar entries.
//
// Two ways in, because the two worlds open different things: Google Calendar takes a URL — one event,
// composed in the query string — and Apple Calendar (and Google's own importer, and Outlook) take an
// .ics file, which can carry many. Both are built here, from the same entries, so they cannot disagree
// about what the plan says.
//
// WHAT GOES IN: the event's own dates as one all-day entry, whose description is the day-by-day plan;
// then every timed block as its own entry, so a calendar says "09:30 The long walk" rather than "a trip,
// somewhere in these four days". A block whose time is words rather than a clock — "after lunch" — stays
// in the all-day description rather than becoming a guessed appointment.
//
// NO MONEY, NOBODY'S NAME. A calendar entry is the most shareable thing this app can produce: it lands
// in a family calendar, a work calendar, a printed week. Costs and who owes what are the plan's business
// and not the calendar's, so neither appears in any field here.
//
// TIMES ARE FLOATING, with no timezone: a plan says "09:30 in the morning, wherever you are", the app
// never records a zone, and a time with a `Z` on it would be wrong by the reader's offset. An entry
// without one is interpreted in the local calendar, which is what a traveller means.

/** One entry, as the two formats need it: dates already formatted, text already plain. */
export interface CalendarEntry {
  uid: string;
  /** YYYY-MM-DD for an all-day entry, YYYY-MM-DDTHH:MM for a timed one. */
  start: string;
  /** Exclusive for an all-day entry, as both formats require. */
  end: string;
  allDay: boolean;
  summary: string;
  description: string;
  location: string;
}

/** How long a timed block is assumed to run. The plan holds a start, not a finish. */
const BLOCK_MINUTES = 60;

/** A clock time on a block, or null when it is words. The board's own reading, so they match. */
function clockOf(time?: string | null): { hours: number; minutes: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(time ?? "").trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!(hours <= 23) || !(minutes <= 59)) return null;
  return { hours, minutes };
}

const isoDay = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** The day after a date, which is what an all-day entry ends on. */
const dayAfter = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);

/** A day and a time, as a local wall clock. */
function at(date: Date, hours: number, minutes: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes, 0, 0);
}

/**
 * The plan's day-by-day line, for the all-day entry's description.
 *
 * Reading order, times where there are times, and a day with nothing on it still named — an empty day
 * is a fact about the plan rather than a gap to hide.
 */
export function planSummary(trip: Trip): string {
  const lines: string[] = [];
  for (const [index, day] of trip.days.entries()) {
    const date = trip.dateForDay(index + 1);
    const heading = [`Day ${index + 1}`, trip.fmt(date, "short"), day.title].filter(Boolean).join(" · ");
    lines.push(heading);
    for (const item of dayItemsInScheduleOrder(day.items)) {
      const clock = clockOf(item.time);
      const when = clock ? `${String(clock.hours).padStart(2, "0")}:${String(clock.minutes).padStart(2, "0")} ` : "";
      lines.push(`  ${when}${item.label || "An unnamed thing"}`);
    }
    if (!(day.items ?? []).length) lines.push("  Nothing planned yet.");
  }
  return lines.join("\n");
}

/**
 * The entries, in the order they happen: the event first, then its timed blocks.
 *
 * The event's own entry is all-day and spans the whole thing; each timed block is an hour's appointment
 * on its day. A block with no clock is not turned into one — it is in the all-day description, where a
 * reader can see it next to the times that are real.
 */
export function calendarEntries(trip: Trip): CalendarEntry[] {
  const entries: CalendarEntry[] = [];
  if (!trip.totalDays) return entries;

  const first = trip.dateForDay(1);
  const last = trip.dateForDay(trip.totalDays);

  entries.push({
    uid: `${trip.slug}-event@jollimo.com`,
    start: isoDay(first),
    end: isoDay(dayAfter(last)),
    allDay: true,
    summary: trip.name,
    description: planSummary(trip),
    location: trip.pack.fromCity || "",
  });

  trip.days.forEach((day, index) => {
    const date = trip.dateForDay(index + 1);
    for (const [position, item] of dayItemsInScheduleOrder(day.items).entries()) {
      const clock = clockOf(item.time);
      if (!clock) continue;
      const from = at(date, clock.hours, clock.minutes);
      const to = new Date(from.getTime() + BLOCK_MINUTES * 60_000);
      entries.push({
        uid: `${trip.slug}-${index + 1}-${position}@jollimo.com`,
        start: `${isoDay(from)}T${String(clock.hours).padStart(2, "0")}:${String(clock.minutes).padStart(2, "0")}`,
        end: `${isoDay(to)}T${String(to.getHours()).padStart(2, "0")}:${String(to.getMinutes()).padStart(2, "0")}`,
        allDay: false,
        summary: item.label || "Something on the plan",
        description: [`Day ${index + 1}${day.title ? ` · ${day.title}` : ""}`, trip.name].join("\n"),
        location: day.city || trip.pack.fromCity || "",
      });
    }
  });

  return entries;
}

/* ------------------------------------------------------------------------ the file */

/** The text a property value has to be, per RFC 5545: escaped, then folded to 75 octets. */
function text(value: string): string {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/**
 * One line, folded.
 *
 * A calendar line is capped at 75 octets, and a continuation is a CRLF followed by one space. OCTETS,
 * not characters: a name with an accent or an emoji is more than one byte per character, and folding by
 * `length` would produce a line a strict reader rejects. Nothing else in this app counts bytes, which is
 * exactly why it is worth doing carefully here.
 */
function fold(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;

  const chunks: string[] = [];
  let current = "";
  for (const character of line) {
    // +1 for the leading space a continuation carries, so the folded line is still within 75.
    if (encoder.encode(current + character).length > 74) {
      chunks.push(current);
      current = character;
    } else {
      current += character;
    }
  }
  if (current) chunks.push(current);
  return chunks.join("\r\n ");
}

/** A date in the file's own format: 2026-11-15 or 2026-11-15T09:30 becomes 20261115 / 20261115T093000. */
function stamp(value: string): string {
  const [day, time] = value.split("T");
  const bare = day.replace(/-/g, "");
  if (!time) return bare;
  return `${bare}T${time.replace(":", "")}00`;
}

/** Now, in UTC, as DTSTAMP requires. */
function dtstamp(now: Date): string {
  return now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** The whole calendar, as an .ics file: CRLF throughout, which the format requires. */
export function toIcs(entries: readonly CalendarEntry[], name: string, now: Date = new Date()): string {
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Jollimo//Plan//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${text(name)}`,
  ];

  for (const entry of entries) {
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${entry.uid}`);
    lines.push(`DTSTAMP:${dtstamp(now)}`);
    if (entry.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${stamp(entry.start)}`);
      lines.push(`DTEND;VALUE=DATE:${stamp(entry.end)}`);
    } else {
      lines.push(`DTSTART:${stamp(entry.start)}`);
      lines.push(`DTEND:${stamp(entry.end)}`);
    }
    lines.push(`SUMMARY:${text(entry.summary)}`);
    if (entry.description) lines.push(`DESCRIPTION:${text(entry.description)}`);
    if (entry.location) lines.push(`LOCATION:${text(entry.location)}`);
    // A finished plan is not a recurring appointment, and a calendar asking "does this repeat?" about a
    // weekend away is noise.
    lines.push("TRANSP:TRANSPARENT");
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

/* ----------------------------------------------------------------------- the link */

/**
 * A Google Calendar "add this event" link.
 *
 * The template endpoint takes ONE event and no file, which is why Google gets the event's own dates and
 * the whole plan in the description rather than an entry per block: a person adds the weekend, and the
 * weekend lists what is on it.
 *
 * Times are local and have no `Z`, matching the file: Google reads them in the reader's own calendar,
 * and the alternative — a made-up timezone — would move a 09:30 breakfast.
 */
export function googleCalendarUrl(entry: CalendarEntry): string {
  const dates = entry.allDay
    ? `${stamp(entry.start)}/${stamp(entry.end)}`
    : `${stamp(entry.start)}/${stamp(entry.end)}`;

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: entry.summary,
    dates,
    details: entry.description,
  });
  if (entry.location) params.set("location", entry.location);

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** The event's own entry — the one the Google link is made from. */
export function wholeEventEntry(trip: Trip): CalendarEntry | null {
  return calendarEntries(trip)[0] ?? null;
}
