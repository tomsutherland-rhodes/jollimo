// A CALENDAR FILE FOR THE PLAN.
//
// People do not live in a planning app; they live in a calendar. This turns a plan into an .ics file — the date, the
// place, and whatever has a time — so adding it is one click and the plan shows up where somebody already looks.
//
// The format is small and cruel: lines are folded at 75 octets, every value is escaped, dates are either all-day
// (VALUE=DATE) or UTC (Z). Getting any of that wrong produces a file that some calendars accept and others silently
// drop, so it is written carefully rather than plausibly.

export interface IcsPlan {
  slug: string;
  title: string;
  summary: string | null;
  location: string | null;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  startTime: string | null; // HH:MM
  endTime: string | null; // HH:MM
  timeZone: string;
  allDay: boolean;
  tasks: { title: string; startsAt: string; endsAt: string; kind: string; owner: string | null }[];
}

/** RFC 5545 escaping: backslash first, then the three separators. */
function escape(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** Lines longer than 75 octets must be folded; readers unfold by removing CRLF plus the single leading space. */
function fold(line: string): string {
  const bytes = Buffer.from(line, "utf8");
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let start = 0;
  while (start < bytes.length) {
    const size = start === 0 ? 75 : 74;
    parts.push(bytes.subarray(start, start + size).toString("utf8"));
    start += size;
  }
  return parts.join("\r\n ");
}

function stamp(date: Date): string {
  return `${date.toISOString().replace(/[-:]/g, "").split(".")[0]}Z`;
}

function dateOnly(value: string): string {
  return value.replace(/-/g, "");
}

/** Next day, for the exclusive DTEND of an all-day event. */
function nextDay(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10).replace(/-/g, "");
}

/**
 * The wall-clock time in the plan's zone, as a UTC instant. This uses Intl rather than a date library: the app already
 * depends on the runtime's zone database for the day surface, and a second source of truth is how calendars end up an
 * hour out.
 */
function zonedToUtc(date: string, time: string, timeZone: string): string {
  const naive = new Date(`${date}T${time}:00Z`);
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
  const parts = Object.fromEntries(formatter.formatToParts(naive).map((part) => [part.type, part.value]));
  const asZoned = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour === "24" ? "00" : parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  const offset = asZoned - naive.getTime();
  return stamp(new Date(naive.getTime() - offset));
}

export function buildIcs(plan: IcsPlan): string {
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Jollimo//Jollimo//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escape(plan.title)}`,
  ];

  const description = [plan.summary, `Plan: ${plan.slug}`].filter(Boolean).join("\n\n");
  const dtstamp = stamp(new Date());

  if (plan.allDay || !plan.startTime) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${plan.slug}@jollimo.com`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${dateOnly(plan.startDate)}`,
      `DTEND;VALUE=DATE:${nextDay(plan.endDate)}`,
      `SUMMARY:${escape(plan.title)}`,
      description ? `DESCRIPTION:${escape(description)}` : "",
      plan.location ? `LOCATION:${escape(plan.location)}` : "",
      "END:VEVENT",
    );
  } else {
    const end = plan.endTime ?? plan.startTime;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${plan.slug}@jollimo.com`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART:${zonedToUtc(plan.startDate, plan.startTime, plan.timeZone)}`,
      `DTEND:${zonedToUtc(plan.endDate, end, plan.timeZone)}`,
      `SUMMARY:${escape(plan.title)}`,
      description ? `DESCRIPTION:${escape(description)}` : "",
      plan.location ? `LOCATION:${escape(plan.location)}` : "",
      "END:VEVENT",
    );
  }

  // Anything with a time is its own event, so the day travels with the plan.
  for (const [index, task] of plan.tasks.entries()) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${plan.slug}-${index}@jollimo.com`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART:${stamp(new Date(task.startsAt))}`,
      `DTEND:${stamp(new Date(task.endsAt))}`,
      `SUMMARY:${escape(task.title)}`,
      `DESCRIPTION:${escape([task.owner ? `${task.owner}` : "", task.kind].filter(Boolean).join(" · "))}`,
      plan.location ? `LOCATION:${escape(plan.location)}` : "",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return lines
    .filter((line) => line !== "")
    .map(fold)
    .join("\r\n")
    .concat("\r\n");
}
