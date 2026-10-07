// Does "what is on now" answer correctly for a trip?
//
//   npm run now:check
//
// No database, no server, no build, no browser: the function is pure and the clock is an argument, so
// this runs in a second and can ask about the Saturday evening of a trip from a Monday morning. That
// is the whole reason the clock is a parameter.
//
// It is deliberately not an HTTP test against a running copy. A page that renders the answer and an
// answer that is wrong look identical from the outside, which is how this app came to have no tests of
// its own logic at all.
import { onNow, type OnNowInput } from "../src/lib/onnow";
import { todayISO } from "../src/lib/dates";
import type { Guest, MoneyLine, OrderSection, RunningOrderItem } from "../src/lib/types";

let failed = 0;
let ran = 0;

function check(label: string, ok: boolean, detail = "") {
  ran++;
  if (ok) {
    console.log(`  ok    ${label}`);
  } else {
    failed++;
    console.log(`  FAIL  ${label}${detail ? `   ${detail}` : ""}`);
  }
}

function eq(label: string, got: unknown, want: unknown) {
  check(label, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
}

// ─── the trip ───────────────────────────────────────────────────
// Three days in the Peak District. Saturday is the whole group's; the walk on Sunday is optional and
// two of the four rows are in it.
let seq = 0;
function line(time: string, what: string, who: string, day: number, extra: Partial<RunningOrderItem> = {}): RunningOrderItem {
  seq++;
  return {
    id: `line-${seq}`,
    eventId: "evt",
    time,
    what,
    who,
    phase: extra.phase ?? "main",
    sortKey: seq,
    day,
    createdAt: "2026-10-01T00:00:00.000Z",
    ...extra,
  };
}

const SECTIONS: OrderSection[] = [
  { key: "setup", name: "Getting there", guests: false },
  { key: "main", name: "The day itself", guests: true },
  { key: "packdown", name: "Winding down", guests: false },
];

const PEOPLE: Pick<Guest, "id" | "coming" | "partySize">[] = [
  { id: "g1", coming: true, partySize: 2 },
  { id: "g2", coming: true, partySize: 3 },
  { id: "g3", coming: true, partySize: 1 },
  { id: "g4", coming: false, partySize: 1 },
];

const ARRIVE = line("16:00", "Arrive and unpack", "Chair", 1, { phase: "setup", place: "Castleton" });
const BREAKFAST = line("07:30", "Breakfast at the cottage", "Chair", 2, { phase: "setup" });
const WALK = line("10:00", "The long walk", "Ops", 2, { phase: "main", signup: true, goingIds: ["g1", "g3"], place: "Edale", note: "Eleven miles, boots on." });
const LUNCH = line("13:00", "Lunch in the village", "Treasurer", 2, { phase: "main" });
const PUB = line("19:00", "Pub dinner", "Comms", 2, { phase: "main" });
const LAST = line("22:30", "Last orders then bed", "Chair", 2, { phase: "packdown" });
const DISTILLERY = line("09:00", "The distillery", "Ops", 3, { phase: "main", signup: true, goingIds: ["g2"] });
// Not part of the trip below: a second thing at the same time as the walk, which is what a weekend
// away actually looks like and what "the end of a line is the start of the next line" got wrong.
const TASTING = line("10:00", "The tasting", "Catering", 2, { phase: "main", signup: true, goingIds: ["g2"] });

const items: RunningOrderItem[] = [ARRIVE, BREAKFAST, WALK, LUNCH, PUB, LAST, DISTILLERY];

// The walk's budget is tied to the walk by id, the way money_lines.activity_id is.
const MONEY: Pick<MoneyLine, "activityId" | "budget" | "currency">[] = [{ activityId: WALK.id, budget: 240, currency: null }];

const trip: OnNowInput = {
  date: "2026-10-12",
  endDate: "2026-10-14",
  items,
  sections: SECTIONS,
  travellers: PEOPLE,
  money: MONEY,
  currency: "GBP",
};

// 2026-10-13 is day 2. 02:20Z is 10:20 in the app's zone, twenty minutes into the walk.
const at = (iso: string) => new Date(iso);
const DAY2_1020 = at("2026-10-13T02:20:00Z");

function main() {
  console.log("\n=== the clock the app answers with ===");
  // The bug this replaced: toISOString() is UTC, so every evening from 16:00 UTC the app was a day
  // behind the people reading it.
  eq("21:58 UTC is already tomorrow in the app's zone", todayISO(at("2026-10-07T21:58:00Z")), "2026-10-08");
  eq("15:59 UTC is still today", todayISO(at("2026-10-07T15:59:00Z")), "2026-10-07");

  console.log("\n=== the day, and the day's lines ===");
  const r = onNow(trip, DAY2_1020);
  eq("state", r.state, "during");
  eq("which day of three", [r.day, r.dayCount], [2, 3]);
  eq("the banner names the day and the date", r.banner, "Day 2 of 3 · 13 October");
  eq("the lines are in the order they happen", r.slots.map((s) => s.time), ["07:30", "10:00", "13:00", "19:00", "22:30"]);
  check("hasTimes", r.hasTimes);

  console.log("\n=== what is on now, and the handover ===");
  eq("10:20 is the walk", r.live?.what, "The long walk");
  // Rule 2: the end of a line is the start of the next, exclusive. At 13:00 the walk is over and lunch
  // has begun, and exactly one of them can be on.
  const at1300 = onNow(trip, at("2026-10-13T05:00:00Z"));
  eq("13:00 has handed over to lunch", at1300.live?.what, "Lunch in the village");
  const at1259 = onNow(trip, at("2026-10-13T04:59:00Z"));
  eq("12:59 is still the walk", at1259.live?.what, "The long walk");
  const beforeTheFirst = onNow(trip, at("2026-10-12T23:00:00Z")); // 07:00 on day 2, before the first line
  eq("07:00 is before the first line, so nothing is on", beforeTheFirst.live, null);
  eq("and breakfast is what is next", beforeTheFirst.next?.what, "Breakfast at the cottage");
  const first = onNow(trip, at("2026-10-12T23:35:00Z")); // 07:35, five minutes in
  eq("07:35 is breakfast, the first line", first.live?.what, "Breakfast at the cottage");
  const late = onNow(trip, at("2026-10-13T15:00:00Z")); // 23:00 on day 2
  eq("23:00 is the last line of the day, which runs to the end of it", late.live?.what, "Last orders then bed");
  eq("and it has no next", late.next, null);
  const after = onNow(trip, at("2026-10-13T15:30:00Z")); // 23:30
  eq("23:30 is still it", after.live?.what, "Last orders then bed");

  console.log("\n=== two things at the same time are alternatives, not a queue ===");
  // A weekend away puts the walk and the tasting at ten o'clock and people choose. Read literally,
  // "the end of a line is the start of the next" ended the walk the instant it began: it showed as
  // done at 10:30, and its range printed as "10.00am – 10.00am".
  const together = onNow({ ...trip, items: [WALK, TASTING] }, at("2026-10-13T02:30:00Z")); // 10:30
  eq("the first of the two is still on", together.slots[0].state, "on");
  eq("and so is the second", together.slots[1].state, "on");
  eq("neither ends at the other's start", [together.slots[0].until, together.slots[1].until], [null, null]);
  eq("and one of them is what is on now", together.live?.what, "The long walk");
  // The boundary still holds when the next line really is later, which is the ordinary case.
  eq("a line that has a later one after it still ends there", r.slots.find((s) => s.time === "10:00")?.until, "13:00");

  console.log("\n=== the next line ===");
  const morning = onNow(trip, at("2026-10-12T23:30:00Z")); // 07:30
  eq("at 07:30 the next thing is the walk", morning.next?.what, "The long walk");
  eq("and the walk is the next thing at 09:00 too", onNow(trip, at("2026-10-13T01:00:00Z")).next?.what, "The long walk");

  console.log("\n=== a line the guests do not see is still a line ===");
  const setup = r.slots.find((s) => s.sectionKey === "setup");
  eq("breakfast is in the guests' part of the plan", setup?.guestsSee, false);
  eq("and it is still on the strip", Boolean(setup), true);
  eq("the section's own name is used", [setup?.sectionName, r.slots.find((s) => s.sectionKey === "main")?.sectionName], ["Getting there", "The day itself"]);

  console.log("\n=== an optional thing, read by somebody who said no ===");
  // g2 is not in the walk. The group is doing it; g2 is not, and the answer must not claim otherwise.
  const hers = onNow({ ...trip, travellerId: "g2" }, DAY2_1020);
  const walk = hers.slots.find((s) => s.time === "10:00");
  eq("the walk is still listed for her", Boolean(walk), true);
  eq("she is not in it", walk?.mine, false);
  eq("so it is not what is on for her", hers.live, null);
  eq("but the day says where the group is", hers.elsewhere?.what, "The long walk");
  eq("and who is in it", walk?.going, "3 of 6 in");
  const his = onNow({ ...trip, travellerId: "g1" }, DAY2_1020);
  eq("for somebody who is in it, it is what is on", his.live?.what, "The long walk");
  eq("and nothing is elsewhere", his.elsewhere, null);

  console.log("\n=== who is in, of the people rather than the rows ===");
  eq("the walk counts people, not rows", onNow(trip, DAY2_1020).slots.find((s) => s.time === "10:00")?.people, 3);
  eq("a whole-group line says so", onNow(trip, DAY2_1020).slots.find((s) => s.time === "13:00")?.going, "everyone · 6");
  eq("and everybody is in it", onNow({ ...trip, travellerId: "g4" }, DAY2_1020).slots.find((s) => s.time === "13:00")?.mine, true);
  eq("the optional one carries its own budget", onNow(trip, DAY2_1020).slots.find((s) => s.time === "10:00")?.cost, 240);
  eq("in the event's currency", onNow(trip, DAY2_1020).slots.find((s) => s.time === "10:00")?.currency, "GBP");

  console.log("\n=== before, during and after ===");
  const dayBefore = onNow(trip, at("2026-10-11T04:00:00Z"));
  eq("the day before the trip", dayBefore.state, "before");
  eq("and it does not claim a day of the trip", dayBefore.day, null);
  eq("and there is nothing on", dayBefore.slots.length, 0);
  const dayAfter = onNow(trip, at("2026-10-15T04:00:00Z"));
  eq("the day after it", dayAfter.state, "after");
  eq("and it claims nothing is on", dayAfter.live, null);
  // Looking back at yesterday, while the trip is on: the line is there, and it is over. That is the
  // difference between "not a day of the trip" and "a day of the trip that has gone".
  const yesterday = onNow({ ...trip, day: 1 }, DAY2_1020);
  eq("yesterday's one line is done", yesterday.slots.map((s) => s.state), ["done"]);
  eq("and nothing of yesterday is on", [Boolean(yesterday.live), yesterday.state], [false, "during"]);

  console.log("\n=== one derivation of which day it is ===");
  // Asking for a day by hand must agree with asking about that day's date.
  const byDay = onNow({ ...trip, day: 3 }, DAY2_1020);
  const byDate = onNow(trip, at("2026-10-14T02:20:00Z"));
  eq("asking for day 3 is asking about the 14th", byDay.onDate, "2026-10-14");
  eq("and the lines agree", byDay.slots.map((s) => s.what), byDate.slots.map((s) => s.what));
  // chosenDay's own rule: a day that is not one of the trip's is the day the trip is on, then the
  // first. Day 9 of a three-day trip asked for on the second day is the second day, not an empty page.
  eq("a day past the end of the trip is the day the trip is on", onNow({ ...trip, day: 9 }, DAY2_1020).day, 2);
  eq("and a day before the start is that same day", onNow({ ...trip, day: 0 }, DAY2_1020).day, 2);

  console.log("\n=== a date this app cannot read ===");
  let threw: string | null = null;
  let bad;
  try {
    bad = onNow({ ...trip, date: "bogus" }, DAY2_1020);
  } catch (e) {
    threw = (e as Error).message;
  }
  check("it does not throw", threw === null, threw ?? "");
  eq("it says it does not know", bad?.state, "unknown");
  eq("and claims no lines at all", bad?.slots.length, 0);
  eq("while an empty date is the same answer", onNow({ ...trip, date: "" }, DAY2_1020).state, "unknown");
  check("so does an unreadable end date", onNow({ ...trip, endDate: "soon" }, DAY2_1020).state === "unknown");
  eq("a single-day event is still during", onNow({ ...trip, endDate: null }, at("2026-10-12T04:00:00Z")).state, "during");

  console.log("\n=== a day with no times on it ===");
  const untimed = onNow({ ...trip, items: [line("", "Whenever we get there", "Chair", 2)] }, DAY2_1020);
  eq("hasTimes is false", untimed.hasTimes, false);
  eq("nothing is claimed as on", untimed.live, null);
  eq("but the line is still listed", untimed.slots.length, 1);

  console.log("\n=== the committee's own words for the parts of its day ===");
  const renamed = onNow({ ...trip, sections: [{ key: "main", name: "Saturday", guests: true }] }, DAY2_1020);
  eq("the section's name is theirs", renamed.slots.find((s) => s.time === "10:00")?.sectionName, "Saturday");
  eq("and its lines are the ones with that key", renamed.slots.length, 5);

  console.log(`\n${ran - failed}/${ran} passed`);
  if (failed) console.log(`${failed} FAILED`);
  process.exit(failed === 0 ? 0 : 1);
}

main();
