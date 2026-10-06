// Does the calendar file we hand to Google and Outlook actually hold together?
//
//   npm run calendar:check                    checks a file built here, out of the awkward cases
//   npm run calendar:check https://.../calendar/abc   checks a live feed as well
//
// The format has a few rules that fail quietly: a line over 75 octets is dropped by some clients, a
// fold in the middle of an emoji breaks the rest of the file, an unescaped comma truncates a title,
// and Outlook refuses a file whose line endings are not CRLF. None of that shows up as an error
// anywhere — the calendar just looks wrong, or empty — so it is worth checking on purpose.
import { icsFor, googleUrl, outlookUrl, icsFilename, type CalEntry } from "@/lib/ics";
import { eventEntry } from "@/lib/calendar";
import { addDays, dateRange, dayNumber, daySpan, daysToGo, isFinished } from "@/lib/dates";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (ok) {
    console.log(`  ok    ${label}`);
  } else {
    failures++;
    console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

/** Unfold, then hand back the property lines. The bare minimum needed to read our own output back. */
function unfold(text: string): string[] {
  return text.replace(/\r\n[ \t]/g, "").split("\r\n").filter((l) => l.length > 0);
}

function eventsOf(text: string): string[][] {
  const out: string[][] = [];
  let current: string[] | null = null;
  for (const line of unfold(text)) {
    if (line === "BEGIN:VEVENT") current = [];
    else if (line === "END:VEVENT") {
      if (current) out.push(current);
      current = null;
    } else if (current) current.push(line);
  }
  return out;
}

function prop(lines: string[], name: string): string | null {
  const hit = lines.find((l) => l === name || l.startsWith(name + ":") || l.startsWith(name + ";"));
  if (!hit) return null;
  const at = hit.indexOf(":");
  return hit.slice(at + 1);
}

const long = "Book the hall, the chairs, the tables and the gazebo, then confirm with the venue and the hire company before the deposit is due";
const entries: CalEntry[] = [
  { uid: "event-1@jollimo", start: "2026-10-30", time: "18:30", minutes: 240, title: "🔥 The Plankie Braai", where: "Riverside lawn, Shunyi", description: "One plank, one fire, one afternoon.", allDay: false },
  { uid: "step-1@jollimo", start: "2026-10-23", allDay: true, title: `Due: ${long}`, description: "Ops\nTwo quotes; a comma, a semicolon; and a backslash \\ in it" },
  { uid: "event-2@jollimo", start: "2026-11-21", time: "21:00", minutes: 240, title: "Late one", allDay: false },
  { uid: "rsvp-1@jollimo", start: "2026-10-16", allDay: true, title: "Replies by: 😀 emoji first" },
];

const now = new Date("2026-10-06T05:45:00.000Z");
const text = icsFor(entries, { name: "The Plankie Braai — the committee, from Jollimo", now });

console.log("=== the shape of the file ===");
check("starts with BEGIN:VCALENDAR", text.startsWith("BEGIN:VCALENDAR\r\n"));
check("ends with END:VCALENDAR and a final CRLF", text.endsWith("END:VCALENDAR\r\n"));
check("no bare newlines (CRLF throughout)", !/(?<!\r)\n/.test(text), "a client that wants CRLF will refuse the file");
check("has VERSION, PRODID and METHOD", /VERSION:2\.0\r\n/.test(text) && /PRODID:/.test(text) && /METHOD:PUBLISH\r\n/.test(text));
check("every BEGIN has an END", (text.match(/BEGIN:VEVENT/g) ?? []).length === (text.match(/END:VEVENT/g) ?? []).length);
check("one VEVENT per entry", eventsOf(text).length === entries.length, `${eventsOf(text).length} of ${entries.length}`);

console.log("=== the folding rules ===");
const rawLines = text.split("\r\n").slice(0, -1);
const tooLong = rawLines.filter((l) => Buffer.byteLength(l, "utf8") > 75);
check("no line over 75 octets", tooLong.length === 0, tooLong.length ? `${Buffer.byteLength(tooLong[0], "utf8")} octets: ${tooLong[0].slice(0, 40)}` : "");
check("continuation lines start with a space", rawLines.some((l) => l.startsWith(" ")), "the long title should have been folded");
const unescaped = unfold(text).map((l) => l.replace(/\\n/g, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\"));
check("unfolding gives back the long title", unescaped.some((l) => l.endsWith(long)));
check("the emoji survived", unfold(text).some((l) => l.includes("🔥")), "a fold inside a multi-byte character loses it");

console.log("=== escaping ===");
const step = eventsOf(text).find((e) => (prop(e, "UID") ?? "").startsWith("step-"));
const stepSummary = prop(step ?? [], "SUMMARY") ?? "";
check("a comma in a title is escaped", stepSummary.includes("\\,"), stepSummary.slice(0, 60));
const stepDesc = prop(step ?? [], "DESCRIPTION") ?? "";
check("newlines become \\n in a description", stepDesc.includes("\\n"));
check("a comma in a description is escaped", stepDesc.includes("\\,"));
check("a semicolon in a description is escaped", stepDesc.includes("\\;"), stepDesc.slice(0, 80));

console.log("=== dates and times ===");
const ev = eventsOf(text).find((e) => (prop(e, "UID") ?? "") === "event-1@jollimo") ?? [];
check("a timed event uses a floating local start (no Z, no TZID)", (prop(ev, "DTSTART") ?? "").startsWith("20261030T183000"), prop(ev, "DTSTART") ?? "missing");
check("and ends four hours later", (prop(ev, "DTEND") ?? "").startsWith("20261030T223000"), prop(ev, "DTEND") ?? "missing");
const allDay = eventsOf(text).find((e) => (prop(e, "UID") ?? "").startsWith("rsvp-")) ?? [];
check("an all-day entry is a date, not a time", (prop(allDay, "DTSTART") ?? "").startsWith("20261016"), prop(allDay, "DTSTART") ?? "missing");
check("and its end is the next day, exclusive", (prop(allDay, "DTEND") ?? "").startsWith("20261017"), prop(allDay, "DTEND") ?? "missing");
const late = eventsOf(text).find((e) => (prop(e, "UID") ?? "") === "event-2@jollimo") ?? [];
check("a 9pm start that runs four hours ends the next day", (prop(late, "DTEND") ?? "").startsWith("20261122T010000"), prop(late, "DTEND") ?? "missing");
check("every VEVENT has a DTSTAMP", eventsOf(text).every((e) => (prop(e, "DTSTAMP") ?? "").endsWith("Z")));
check("DTSTAMP is the time we were given", (prop(ev, "DTSTAMP") ?? "") === "20261006T054500Z", prop(ev, "DTSTAMP") ?? "missing");

console.log("=== the same file twice ===");
const again = icsFor(entries, { name: "The Plankie Braai — the committee, from Jollimo", now });
check("uids are stable, so a client updates rather than duplicates", eventsOf(again).map((e) => prop(e, "UID")).join() === eventsOf(text).map((e) => prop(e, "UID")).join());
const later = icsFor(entries, { name: "x", now: new Date("2026-10-07T00:00:00.000Z") });
check("and the file changes when it is rebuilt later", later !== text);

console.log("=== the links ===");
const g = new URL(googleUrl(entries[0]));
check("google gets the action and the title", g.searchParams.get("action") === "TEMPLATE" && (g.searchParams.get("text") ?? "").includes("Plankie"));
check("google gets a start and an end", (g.searchParams.get("dates") ?? "").includes("/"), g.searchParams.get("dates") ?? "");
const gDay = new URL(googleUrl(entries[1]));
check("an all-day entry goes to google as dates only", (gDay.searchParams.get("dates") ?? "") === "20261023/20261024", gDay.searchParams.get("dates") ?? "");
const o = new URL(outlookUrl(entries[0]));
check("outlook gets the right path and subject", o.pathname.includes("compose") && (o.searchParams.get("subject") ?? "").includes("Plankie"));
check("outlook gets an iso start", (o.searchParams.get("startdt") ?? "").startsWith("2026-10-30T18:30"), o.searchParams.get("startdt") ?? "");
const oDay = new URL(outlookUrl(entries[1]));
check("an all-day entry is flagged all day for outlook", oDay.searchParams.get("allday") === "true");
check("the download name is safe", icsFilename("Gran's 80th 🎂 — Beijing!") === "gran-s-80th-beijing.ics", icsFilename("Gran's 80th 🎂 — Beijing!"));

async function checkLive(url: string) {
  console.log(`\n=== the live feed at ${url} ===`);
  const res = await fetch(url);
  const live = await res.text();
  check("it answers 200", res.status === 200, `HTTP ${res.status}`);
  check("with the calendar content type", (res.headers.get("content-type") ?? "").startsWith("text/calendar"), res.headers.get("content-type") ?? "none");
  check("and a body that parses", live.startsWith("BEGIN:VCALENDAR") && eventsOf(live).length > 0, `${eventsOf(live).length} events`);
  const liveTooLong = live.split("\r\n").filter((l) => Buffer.byteLength(l, "utf8") > 75);
  check("no line over 75 octets in the live feed", liveTooLong.length === 0, liveTooLong[0]?.slice(0, 40) ?? "");
}

function summary() {
  console.log(failures === 0 ? "\nAll good." : `\n${failures} problem${failures === 1 ? "" : "s"}.`);
  // Not process.exit(): when a live feed was checked, leaving while the fetch is still closing
  // trips an assertion inside libuv on Windows and turns a clean run into a crash code.
  process.exitCode = failures === 0 ? 0 : 1;
}

console.log("=== events that run over more than one day ===");
// The helpers first, because the important claim is a negative one: on the second morning of a
// three-day event, it is not finished.
check("three days counts as three", daySpan("2026-10-30", "2026-11-01") === 3, String(daySpan("2026-10-30", "2026-11-01")));
check("one day counts as one", daySpan("2026-10-30", null) === 1);
check("an end before the start is ignored", daySpan("2026-10-30", "2026-10-01") === 1);
check("the middle day is day two", dayNumber("2026-10-30", "2026-11-01", "2026-10-31") === 2, String(dayNumber("2026-10-30", "2026-11-01", "2026-10-31")));
check("the day before is not one of them", dayNumber("2026-10-30", "2026-11-01", "2026-10-29") === null);
check("on day two of three it is NOT finished", isFinished("2026-10-30", "2026-11-01", "2026-10-31") === false);
check("on the last day it is not finished either", isFinished("2026-10-30", "2026-11-01", "2026-11-01") === false);
check("the day after it is", isFinished("2026-10-30", "2026-11-01", "2026-11-02") === true);
check("a one-day event is finished the day after", isFinished("2026-10-30", null, "2026-10-31") === true);
check("the range reads as a range", dateRange("2026-10-30", "2026-11-01").includes(" to "), dateRange("2026-10-30", "2026-11-01"));
check("and the year appears once when it is the same", (dateRange("2026-10-30", "2026-11-01").match(/2026/g) ?? []).length === 1, dateRange("2026-10-30", "2026-11-01"));
check("but twice across a new year", (dateRange("2026-12-30", "2027-01-01").match(/20\d\d/g) ?? []).length === 2, dateRange("2026-12-30", "2027-01-01"));

// Then what actually goes into the file. A three-night show with a 7pm start is not an appointment
// on the first night: it is three days.
const show = { id: "show-1", date: "2026-10-30", endDate: "2026-11-01", startTime: "19:00", name: "Three nights of Earnest", icon: "🎭", place: "The black box", purpose: "", publicToken: "tok" } as unknown as Parameters<typeof eventEntry>[0];
const showEntry = eventEntry(show);
check("a show over three nights is whole days, not an appointment", showEntry.allDay === true);
check("starting on the first day", showEntry.start === "2026-10-30", showEntry.start);
check("and ending the day after the last", showEntry.end === "2026-11-02", String(showEntry.end));
check("with the span written under it", (showEntry.subtitle ?? "").includes(" to "), String(showEntry.subtitle));
const showIcs = icsFor([showEntry], { name: "show", now });
const showEvent = eventsOf(showIcs)[0] ?? [];
check("so the file says dates, not times", (prop(showEvent, "DTSTART") ?? "") === "20261030" && (prop(showEvent, "DTEND") ?? "") === "20261102", `${prop(showEvent, "DTSTART")} to ${prop(showEvent, "DTEND")}`);
const oneDay = { ...show, date: "2026-10-30", endDate: null } as unknown as Parameters<typeof eventEntry>[0];
const oneEntry = eventEntry(oneDay);
check("a one-day event with a start time is still an appointment", oneEntry.allDay === false && oneEntry.time === "19:00");

console.log("=== what the end date does not change ===");
// The rule, in one place so it cannot drift: days to go is the start day.
check("the countdown is to the start", daysToGo("2026-10-30", "2026-10-06") === 24, String(daysToGo("2026-10-30", "2026-10-06")));
check("not to the end, which would be 26", daysToGo("2026-11-01", "2026-10-06") === 26, String(daysToGo("2026-11-01", "2026-10-06")));
check("so a three-day event counts down to its first day and no further", daysToGo("2026-10-30", "2026-10-06") === 24 && daySpan("2026-10-30", "2026-11-01") === 3);
check("and a step due three days before it lands three before the start", addDays("2026-10-30", -3) === "2026-10-27", addDays("2026-10-30", -3));
check("not three before the end", addDays("2026-11-01", -3) === "2026-10-29", addDays("2026-11-01", -3));

const feed = process.argv[2];
if (feed) checkLive(feed).then(summary, (e: unknown) => {
  console.log(`\nCould not read ${feed}: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
});
else summary();
