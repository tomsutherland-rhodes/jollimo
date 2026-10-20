import { describe, expect, it } from "vitest";
import lisbonPorto from "@trips/lisbon-porto/trip";
import { buildTrip } from "@/lib/planner/trip";
import { calendarEntries, googleCalendarUrl, planSummary, toIcs, wholeEventEntry } from "@/lib/planner/ics";
import type { TripPack } from "@/lib/planner/types";

// The plan as a calendar.
//
// Three claims: the file is a valid calendar rather than something that looks like one (CRLF, escaped
// text, folded lines, an exclusive end date); a timed block becomes an appointment while a block whose
// time is words does not; and the Google link says the same dates as the file, so the two cannot drift.

const trip = buildTrip(lisbonPorto as TripPack);

describe("what goes into the calendar", () => {
  it("has the event itself, spanning its own dates, ending the day after the last", () => {
    const [whole] = calendarEntries(trip);
    expect(whole.allDay).toBe(true);
    expect(whole.summary).toBe(trip.name);
    // Inclusive dates in the plan, exclusive in the calendar: 10 days from 3 April ends on the 13th.
    expect(whole.start).toBe("2026-04-03");
    expect(whole.end).toBe("2026-04-13");
    expect(whole.uid).toContain("event@jollimo.com");
  });

  it("gives every timed thing its own entry, and turns no words into a time", () => {
    const entries = calendarEntries(trip).filter((entry) => !entry.allDay);
    expect(entries.length).toBeGreaterThan(0);

    // The fixture's first day has a timed thing; whatever it is, it is on the first day's date.
    expect(entries[0].start.startsWith("2026-04-03T")).toBe(true);
    // An hour, because the plan holds a start and not a finish.
    const start = new Date(entries[0].start);
    const end = new Date(entries[0].end);
    expect(end.getTime() - start.getTime()).toBe(60 * 60 * 1000);

    // Nothing with a prose time is in here: every entry's time is a clock.
    for (const entry of entries) expect(entry.start).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });

  it("keeps a prose time in the day-by-day text instead of inventing an appointment", () => {
    const withWords = buildTrip({
      ...(lisbonPorto as TripPack),
      days: [
        {
          city: "Lisbon",
          title: "The first day",
          items: [
            { id: "a", label: "Breakfast", time: "08:00", kind: "food" },
            { id: "b", label: "Wander about", time: "after lunch", kind: "rest" },
          ],
        },
      ],
    });

    const timed = calendarEntries(withWords).filter((entry) => !entry.allDay);
    expect(timed).toHaveLength(1);
    expect(timed[0].summary).toBe("Breakfast");

    const text = planSummary(withWords);
    expect(text).toContain("08:00 Breakfast");
    // The words are in the text, without a time pretending to be one.
    expect(text).toContain("Wander about");
  });

  it("carries no money and no name", () => {
    const ics = toIcs(calendarEntries(trip), trip.name);
    expect(ics).not.toMatch(/R\d/);
    expect(ics).not.toContain("per person");
    for (const person of trip.participants) {
      expect(ics, person.name).not.toContain(person.name);
    }
  });
});

describe("the file", () => {
  const ics = toIcs(calendarEntries(trip), trip.name, new Date("2026-03-01T09:00:00Z"));

  it("is a calendar a strict reader accepts: CRLF, version, stamped, closed", () => {
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
    expect(ics).toContain("VERSION:2.0\r\n");
    expect(ics).toContain("DTSTAMP:20260301T090000Z\r\n");
    // No line may be longer than 75 octets, continuations included.
    for (const line of ics.split("\r\n")) {
      expect(Buffer.byteLength(line, "utf8"), line.slice(0, 40)).toBeLessThanOrEqual(75);
    }
  });

  it("writes an all-day entry as a DATE and a timed one as a wall clock", () => {
    expect(ics).toContain("DTSTART;VALUE=DATE:20260403\r\n");
    expect(ics).toContain("DTEND;VALUE=DATE:20260413\r\n");
    // A timed entry has no Z: the time is local to whoever opens it.
    expect(ics).toMatch(/DTSTART:\d{8}T\d{6}\r\n/);
    expect(ics).not.toMatch(/DTSTART:\d{8}T\d{6}Z/);
  });

  it("escapes the text a calendar treats as structure", () => {
    const nasty = toIcs(
      [
        {
          uid: "x@jollimo.com",
          start: "2026-04-03",
          end: "2026-04-04",
          allDay: true,
          summary: "Dinner, then drinks; a long night",
          description: "Line one\nLine two, with a comma",
          location: "",
        },
      ],
      "A, B; C",
      new Date("2026-03-01T09:00:00Z"),
    );

    expect(nasty).toContain("SUMMARY:Dinner\\, then drinks\\; a long night");
    expect(nasty).toContain("DESCRIPTION:Line one\\nLine two\\, with a comma");
    expect(nasty).toContain("X-WR-CALNAME:A\\, B\\; C");
  });
});

describe("the Google link", () => {
  it("points at the template endpoint with the same dates as the file", () => {
    const whole = wholeEventEntry(trip);
    expect(whole).not.toBeNull();
    const url = googleCalendarUrl(whole!);

    expect(url.startsWith("https://calendar.google.com/calendar/render?")).toBe(true);
    expect(url).toContain("action=TEMPLATE");
    // All-day dates, exclusive end, exactly as the file writes them.
    expect(url).toContain("dates=20260403%2F20260413");
    // Read through URLSearchParams rather than decoded by hand: a space is `+` in a query string, and
    // the name has an ampersand in it.
    expect(new URL(url).searchParams.get("text")).toBe(trip.name);
  });

  it("puts the whole plan in the description, because Google takes one event", () => {
    const url = googleCalendarUrl(wholeEventEntry(trip)!);
    const details = new URL(url).searchParams.get("details") ?? "";
    expect(details).toContain("Day 1 · ");
    expect(details.length).toBeGreaterThan(100);
  });

  it("says nothing at all when the event has no days", () => {
    const empty = buildTrip({ ...(lisbonPorto as TripPack), days: [] });
    expect(calendarEntries(empty)).toEqual([]);
    expect(wholeEventEntry(empty)).toBeNull();
  });
});
