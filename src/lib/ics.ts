// A calendar file, and the links that put one entry into somebody else's calendar.
//
// Text in, text out, so it can be tested without a server and without a calendar client. The
// fiddly parts are the ones the format is strict about: line endings, folding at 75 octets, and
// escaping. A comma left unescaped truncates a title; a line that is too long is dropped by some
// clients without a word; a missing CRLF makes Outlook refuse the whole file.

import { addDays } from "@/lib/dates";

export interface CalEntry {
  /** Stable across rebuilds, so a client updates the entry it has instead of adding a second one. */
  uid: string;
  /** YYYY-MM-DD. */
  start: string;
  /** YYYY-MM-DD, exclusive. All-day entries only; ignored when there is a time. */
  end?: string;
  /** "18:30". Floating local time: no zone, so it reads as the clock where the event is. */
  time?: string | null;
  /** Length of a timed entry. */
  minutes?: number;
  title: string;
  where?: string;
  description?: string;
  url?: string;
  allDay?: boolean;
  /** All-day things are dates, not appointments. */
  kind?: string;
}

const CRLF = "\r\n";

export function escapeIcsText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/**
 * Fold at 75 octets, not characters. An emoji is four octets and a Chinese character is three, so
 * a title that looks short can be over the limit; and a fold in the middle of a multi-byte
 * character produces a file that some clients cannot read at all.
 */
export function foldIcsLine(line: string): string {
  const bytes = Buffer.from(line, "utf8");
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let at = 0;
  let take = 75;
  while (at < bytes.length) {
    let n = Math.min(take, bytes.length - at);
    while (n > 0 && (bytes[at + n - 1] & 0xc0) === 0x80) n--;
    if (n === 0) n = Math.min(take, bytes.length - at);
    parts.push(bytes.subarray(at, at + n).toString("utf8"));
    at += n;
    take = 74;
  }
  return parts.join(CRLF + " ");
}

function stamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function basicDate(iso: string): string {
  return iso.slice(0, 10).replace(/-/g, "");
}

/** A date, a time and an offset in minutes, as a floating local timestamp. Rolls over midnight. */
function basicTime(date: string, time: string, plusMinutes = 0): string {
  const [h, m] = time.split(":").map((n) => parseInt(n, 10));
  const d = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), h || 0, (m || 0) + plusMinutes));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}00`;
}

function isTimed(e: CalEntry): boolean {
  return !e.allDay && Boolean(e.time);
}

export function icsFor(entries: CalEntry[], opts: { name: string; now?: Date }): string {
  const now = stamp(opts.now ?? new Date());
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Jollimo//Event calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    // What a subscribed calendar is called in Google and Outlook.
    `X-WR-CALNAME:${escapeIcsText(opts.name)}`,
    // This feed is live: a date that moves should move in the calendar too. Clients poll hourly
    // at most, and most of them decide for themselves anyway, but asking is free.
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];

  for (const e of entries) {
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${e.uid}`);
    lines.push(`DTSTAMP:${now}`);
    if (isTimed(e)) {
      lines.push(`DTSTART:${basicTime(e.start, e.time as string)}`);
      lines.push(`DTEND:${basicTime(e.start, e.time as string, e.minutes ?? 120)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${basicDate(e.start)}`);
      lines.push(`DTEND;VALUE=DATE:${basicDate(e.end ?? addDays(e.start, 1))}`);
    }
    lines.push(`SUMMARY:${escapeIcsText(e.title)}`);
    if (e.where) lines.push(`LOCATION:${escapeIcsText(e.where)}`);
    if (e.description) lines.push(`DESCRIPTION:${escapeIcsText(e.description)}`);
    if (e.url) lines.push(`URL:${e.url}`);
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.map(foldIcsLine).join(CRLF) + CRLF;
}

/** An ISO stamp with no zone, for the links that take one. */
function isoLocal(date: string, time: string, plusMinutes = 0): string {
  const t = basicTime(date, time, plusMinutes);
  return `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}T${t.slice(9, 11)}:${t.slice(11, 13)}:00`;
}

/**
 * One entry, opened in Google's calendar with everything filled in. No account on our side, no key
 * and no consent screen: the details are in the url, and Google turns it into its own editor.
 */
export function googleUrl(e: CalEntry): string {
  const dates = isTimed(e)
    ? `${basicTime(e.start, e.time as string)}/${basicTime(e.start, e.time as string, e.minutes ?? 120)}`
    : `${basicDate(e.start)}/${basicDate(e.end ?? addDays(e.start, 1))}`;
  const p = new URLSearchParams({ action: "TEMPLATE", text: e.title, dates });
  if (e.where) p.set("location", e.where);
  if (e.description) p.set("details", e.description);
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

/** The same for Outlook, whose link takes a different set of names. */
export function outlookUrl(e: CalEntry): string {
  const p = new URLSearchParams({ path: "/calendar/action/compose", rru: "addevent", subject: e.title });
  if (isTimed(e)) {
    p.set("startdt", isoLocal(e.start, e.time as string));
    p.set("enddt", isoLocal(e.start, e.time as string, e.minutes ?? 120));
  } else {
    p.set("allday", "true");
    p.set("startdt", e.start.slice(0, 10));
    p.set("enddt", (e.end ?? addDays(e.start, 1)).slice(0, 10));
  }
  if (e.where) p.set("location", e.where);
  if (e.description) p.set("body", e.description);
  return `https://outlook.live.com/calendar/0/deeplink/compose?${p.toString()}`;
}

/** A name for the downloaded file. */
export function icsFilename(name: string): string {
  return `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "jollimo"}.ics`;
}
