import { addDays, dateRange, daySpan, lastDay } from "@/lib/dates";
import { seatLabel } from "@/lib/seats";
import { dayOf, sectionName, sectionsFor } from "@/lib/order";
import { appUrl } from "@/lib/mail";
import { wordsFor } from "@/lib/words";
import type { CalEntry } from "@/lib/ics";
import type { Event, Meeting, RunningOrderItem, Seat, SeatKey, Step } from "@/lib/types";

// Everything on an event that carries a date, in one list, for the page and for the feed.
//
// Four kinds of thing are dated: the day itself, the meetings, the deadlines that come out of the
// steps — a step knows how many days before the event it is due, which becomes a date as soon as the
// event has one — and the running order. Finished steps are left out: a calendar of work already
// done is not a plan.

export type EntryKind = "event" | "meeting" | "replies" | "deadline" | "order";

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

/**
 * How long one line of a running order takes.
 *
 * Nobody writes down how long a speech is, so this is a length to be seen rather than a claim about
 * the schedule: long enough to read on a phone, short enough that the next line is not hidden behind
 * it. A line at 18:30 shows as 18:30 to 19:00.
 */
const ORDER_MINUTES = 30;

/** The parts of an event's day, in the committee's own words. Jollimo's three unless they said
 *  otherwise, which is why a calendar entry says what they call that part rather than what we do. */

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

/** The whole committee's calendar: the day, the meetings, the reply-by date, every open deadline,
 *  and the running order. */
export function committeeEntries(event: Event, steps: Step[], meetings: Meeting[], seats: Seat[], runningOrder: RunningOrderItem[] = []): DatedEntry[] {
  const out: DatedEntry[] = [eventEntry(event)];

  if (event.rsvpBy) {
    out.push({
      kind: "replies",
      uid: `rsvp-${event.id}@jollimo`,
      start: event.rsvpBy,
      date: event.rsvpBy,
      allDay: true,
      title: `Replies by: ${event.name}`,
      description: `The date ${wordsFor(event.type).many} were asked to answer by.`,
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

  // The running order, each line on the day it is on. A committee's calendar without "doors at six"
  // is missing the only thing on the plan that has a time on it. A one-day event puts every line on
  // its own date; a show over three nights puts each night's lines on that night.
  const span = daySpan(event.date, event.endDate);
  for (const r of runningOrder) {
    const day = dayOf(r, span);
    const date = addDays(event.date, day - 1);
    // A line can name a role the committee made up. Anybody whose name was typed in by hand rather
    // than picked from the seats is shown as typed, the same way the page does it.
    const who = seats.some((s) => s.key === r.who) ? (r.who as SeatKey) : undefined;
    out.push({
      kind: "order",
      uid: `order-${r.id}@jollimo`,
      start: date,
      date,
      time: r.time,
      minutes: ORDER_MINUTES,
      title: r.what,
      description: [who ? seatLabel(seats, who) : r.who, sectionName(sectionsFor(event), r.phase)].filter(Boolean).join(" · ") || undefined,
      seatKey: who,
      // A calendar client opens this when somebody taps the entry. It points at the running order
      // itself, on that day — the page, because the page is where a line can be changed. It used to
      // point at ?panel=order on the calendar, which stopped meaning anything when the order became a
      // page of its own again, and a tap then landed on a view with nothing to change on it.
      url: `${appUrl()}/e/${event.id}/running-order?day=${day}`,
    });
  }

  // By date, then by time within the day, so an all-day deadline comes before a six o'clock door.
  return out.sort((a, z) => a.date.localeCompare(z.date) || (a.time ?? "").localeCompare(z.time ?? "") || a.title.localeCompare(z.title));
}

/** The address a calendar client subscribes to. https, because Google and Outlook refuse webcal. */
export function feedUrl(token: string): string {
  return `${appUrl()}/calendar/${token}`;
}

/** The same thing, handed to a desktop calendar, which opens it as a subscription. */
export function webcalUrl(token: string): string {
  return feedUrl(token).replace(/^https?:\/\//, "webcal://");
}
