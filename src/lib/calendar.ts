import { addDays, dateRange, daySpan, lastDay } from "@/lib/dates";
import { seatLabel } from "@/lib/seats";
import { appUrl } from "@/lib/mail";
import type { CalEntry } from "@/lib/ics";
import type { Event, Meeting, Seat, SeatKey, Step } from "@/lib/types";

// Everything on an event that carries a date, in one list, for the page and for the feed.
//
// Three kinds of thing are dated: the day itself, the meetings, and the deadlines that come out of
// the steps — a step knows how many days before the event it is due, which becomes a date as soon
// as the event has one. Finished steps are left out: a calendar of work already done is not a plan.

export type EntryKind = "event" | "meeting" | "replies" | "deadline";

export interface DatedEntry extends CalEntry {
  kind: EntryKind;
  /** YYYY-MM-DD, the day it lands on. The same as `start`, kept so the page can group by day. */
  date: string;
  /** Which role owes a deadline. */
  seatKey?: SeatKey;
  /** A line for the page under the title, not for the calendar file. The span of a multi-day event. */
  subtitle?: string;
  /** A deadline's own note, for the page. Not in the file: a calendar entry has a description. */
  note?: string;
}

/** How much of the day the event itself takes up in a calendar. Nobody writes down an end time. */
const EVENT_MINUTES = 240;

export function eventEntry(event: Event): DatedEntry {
  const days = daySpan(event.date, event.endDate);
  // A three-night show is not an appointment from 7pm to 11pm on the first night: it is three days
  // with something on each evening. So an event that runs over more than one day goes in as whole
  // days, and a start time only shapes the entry when the whole thing fits in one day.
  const allDay = !event.startTime || days > 1;
  return {
    kind: "event",
    uid: `event-${event.id}@jollimo`,
    start: event.date,
    date: event.date,
    // Exclusive, so the entry covers the last day rather than stopping the day before it.
    end: addDays(lastDay(event.date, event.endDate), 1),
    time: allDay ? null : event.startTime,
    minutes: EVENT_MINUTES,
    allDay,
    title: `${event.icon} ${event.name}`.trim(),
    subtitle: days > 1 ? dateRange(event.date, event.endDate) : undefined,
    where: event.place || undefined,
    description: event.purpose || undefined,
    url: `${appUrl()}/p/${event.publicToken}`,
  };
}

/** The whole committee's calendar: the day, the meetings, the reply-by date and every open deadline. */
export function committeeEntries(event: Event, steps: Step[], meetings: Meeting[], seats: Seat[]): DatedEntry[] {
  const out: DatedEntry[] = [eventEntry(event)];

  if (event.rsvpBy) {
    out.push({
      kind: "replies",
      uid: `rsvp-${event.id}@jollimo`,
      start: event.rsvpBy,
      date: event.rsvpBy,
      allDay: true,
      title: `Replies by: ${event.name}`,
      description: "The date guests were asked to answer by.",
      url: `${appUrl()}/e/${event.id}/guests`,
    });
  }

  for (const m of meetings) {
    out.push({
      kind: "meeting",
      uid: `meeting-${m.id}@jollimo`,
      start: m.date,
      date: m.date,
      allDay: true,
      title: `Meeting: ${m.title}`,
      description: m.agenda.length ? `Agenda:\n${m.agenda.map((a) => `- ${a}`).join("\n")}` : undefined,
      url: `${appUrl()}/e/${event.id}/meetings`,
    });
  }

  for (const s of steps) {
    if (s.done) continue;
    const date = addDays(event.date, -s.dueDay);
    out.push({
      kind: "deadline",
      uid: `step-${s.id}@jollimo`,
      start: date,
      date,
      allDay: true,
      title: `Due: ${s.title}`,
      description: [seatLabel(seats, s.seatKey), s.note].filter(Boolean).join("\n") || undefined,
      note: s.note || undefined,
      seatKey: s.seatKey,
      url: `${appUrl()}/e/${event.id}/steps`,
    });
  }

  return out.sort((a, z) => a.date.localeCompare(z.date) || a.title.localeCompare(z.title));
}

/** The address a calendar client subscribes to. https, because Google and Outlook refuse webcal. */
export function feedUrl(token: string): string {
  return `${appUrl()}/calendar/${token}`;
}

/** The same thing, handed to a desktop calendar, which opens it as a subscription. */
export function webcalUrl(token: string): string {
  return feedUrl(token).replace(/^https?:\/\//, "webcal://");
}
