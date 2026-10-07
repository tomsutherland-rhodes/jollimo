import { DEFAULT_SECTIONS, activityGoing, chosenDay, dayBanner, dayDate, goingLabel, orderForDay, sectionIsPublic, sectionName, sectionOf } from "@/lib/order";
import { APP_ZONE, dayNumber, daySpan, isDate, lastDay, todayISO } from "@/lib/dates";
import { lineCurrency } from "@/lib/money";
import type { Currency, Guest, MoneyLine, OrderSection, RunningOrderItem } from "@/lib/types";

// What is on right now.
//
// One pure function: an event's days and its running order go in, a description of today comes out. No
// store, no files, no network, and no clock of its own — the clock arrives as an argument so a check
// can ask about the Saturday evening of a trip from a Monday morning.
//
// It exists because a trip is a timetable and the app was only ever showing it as a list. A weekend
// away has days, each day has things at times, some of those things are the whole group's and some are
// chosen, and the question a person asks while it is happening is not "show me the plan" but "what is
// on now, and is it mine". That is the part of the day the calendar could not say.
//
// Five rules are load-bearing.
//
//   1. WHICH DAY IT IS COMES FROM dayNumber(), and which lines are on it from orderForDay() and
//      chosenDay(). All three already exist. A second copy of any of them is how the calendar came to
//      print "Nothing on this date" above a full timetable, so nothing here recomputes what they say.
//
//   2. A LINE HAS NO END TIME. A running order line carries a start and nothing else, so the end of a
//      line is the start of the next one on the same day, and the last line of a day runs to the end of
//      it. That is the one rule travel needs and a school timetable did not: bells have real end times,
//      so a period could be tested inclusively at both ends. Here the end is exclusive, or two
//      consecutive lines would both claim to be on at the moment one hands over to the other.
//
//   3. A LINE THE GUESTS DO NOT SEE IS STILL A LINE. Setting up and packing down are the committee's,
//      and `guests` on the section is what the public page reads. On the committee's own calendar they
//      are shown and marked rather than hidden, for the same reason the day page shows them.
//
//   4. AN OPTIONAL THING YOU ARE NOT IN IS NOT "ON NOW" FOR YOU. The group is at the tasting and you
//      said no to the tasting: that is worth the screen, and it is not the same fact as the group
//      being at the tasting and so are you. Both survive — the line keeps its place in the day, `live`
//      refuses to claim it, and `elsewhere` carries it instead.
//
//   5. NOTHING HERE CAN THROW. A date this app cannot read returns "unknown" with no lines. Every date
//      in this codebase is sliced into pieces and added up, so a hand-edited row does not fail loudly —
//      it produces NaN, or 1899, or an exception from the middle of a page. A trip is not worth a white
//      screen because one field is wrong.

/** What the day is, relative to the trip. */
export type OnNowState = "unknown" | "before" | "during" | "after";

/** Where a line sits in the day, by the clock alone. */
export type SlotState = "done" | "on" | "next" | "later";

export interface OnNowSlot {
  id: string;
  /** As stored: "HH:MM". */
  time: string;
  /** The next line's start on the same day, or null when this is the last of them. */
  until: string | null;
  what: string;
  who: string;
  place: string | null;
  note: string | null;
  sectionKey: string;
  sectionName: string;
  /** Whether the guests' copy of the plan carries this part of the day. */
  guestsSee: boolean;
  /** True when travellers choose this one rather than the whole group doing it. */
  optional: boolean;
  /** Whether the person this is being read for is in it. Always true for the whole group's, and
   *  always true when nobody in particular is asking, which is how the committee reads it. */
  mine: boolean;
  /** "6 of 12 in", or "everyone · 12". */
  going: string;
  people: number;
  /** Its own budget, when the activity carries one. Null when nobody has costed it yet. */
  cost: number | null;
  currency: Currency;
  state: SlotState;
}

export interface OnNow {
  state: OnNowState;
  /** Which day of the trip the answer is about, or null when there is nothing to answer with. */
  day: number | null;
  dayCount: number;
  /** The date being answered about, once the day has been worked out. */
  onDate: string;
  /** The trip's own first and last days, so a strip can say what it is waiting for. */
  startsOn: string;
  endsOn: string;
  /** "Day 2 of 4 · 24 December", from the helper the running order already uses. */
  banner: string;
  /** The day's lines, in the order they happen. */
  slots: OnNowSlot[];
  /** The line live at this moment, and only when the person asking is in it. */
  live: OnNowSlot | null;
  /** The next line still to come. */
  next: OnNowSlot | null;
  /** What the group is doing that this person is not in. Null for the committee's own reading. */
  elsewhere: OnNowSlot | null;
  /** False when a line of the day has no readable time, which is what makes "on now" unanswerable. */
  hasTimes: boolean;
}

export interface OnNowInput {
  /** The event's first day. */
  date: string;
  endDate?: string | null;
  items: RunningOrderItem[];
  /** Jollimo's three parts unless the committee said otherwise. */
  sections?: OrderSection[] | null;
  travellers?: Pick<Guest, "id" | "coming" | "partySize">[];
  money?: Pick<MoneyLine, "activityId" | "budget" | "currency">[];
  currency?: Currency;
  /** Whose trip this is, when one traveller is reading it. Absent means the committee. */
  travellerId?: string | null;
  /** Which day to answer about. Absent means the day the clock is on. */
  day?: number | null;
}

const HHMM = /^(\d{1,2}):(\d{2})$/;

/** Minutes since midnight, or null when this is not a time. Never throws. */
function minutes(at: string | null | undefined): number | null {
  const m = HHMM.exec((at ?? "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** The wall clock where the event is, as minutes since midnight.
 *
 * `at.getHours()` is the machine's own zone, which on Vercel is UTC and in a browser is the reader's.
 * "What is on now" is a question about the trip's own morning, so it is asked in the app's zone — the
 * same one todayISO() answers the date in, so the date and the time can never disagree about the day.
 *
 * h23 rather than hour12: false, because a 12-hour flag leaves midnight free to render as "24:00",
 * which is not a time this file will read.
 */
function zonedMinutes(at: Date): number | null {
  const hhmm = new Intl.DateTimeFormat("en-GB", { timeZone: APP_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at);
  return minutes(hhmm);
}

/** The end of the day, which is where the last line of a day runs to. */
const END_OF_DAY = 24 * 60 - 1;

export function onNow(input: OnNowInput, at: Date = new Date()): OnNow {
  const date = input.date ?? "";
  const sections = input.sections && input.sections.length > 0 ? input.sections : DEFAULT_SECTIONS;
  const currency: Currency = input.currency ?? "SGD";

  // Rule 5. A date that cannot be read is answered, not thrown at.
  if (!isDate(date) || (input.endDate != null && input.endDate !== "" && !isDate(input.endDate))) {
    return { state: "unknown", day: null, dayCount: 1, onDate: "", startsOn: "", endsOn: "", banner: "", slots: [], live: null, next: null, elsewhere: null, hasTimes: false };
  }
  const startsOn = date;
  const endsOn = lastDay(date, input.endDate);

  const now = todayISO(at);
  const dayCount = daySpan(date, input.endDate);
  const todayNumber = dayNumber(date, input.endDate, now);

  // Which day, and whether the trip is running at all.
  //
  // `chosenDay` answers "which day should this page show", and falls back to the first day — which is
  // right for a page and wrong for this one: before the trip it would report the first day as if the
  // trip were under way. So a day is only ever a real day of the trip: asked for and inside it, or the
  // one the clock is on. Null means the trip is not on today, which is a thing the strip has to be
  // able to say.
  const asked = input.day != null ? String(input.day) : undefined;
  const day = asked != null ? chosenDay(asked, todayNumber, dayCount) : todayNumber;
  const onDate = day != null ? dayDate({ date }, day) : now;
  const state: OnNowState = day == null ? (now < date ? "before" : "after") : "during";
  const dayItems = day == null ? [] : orderForDay(input.items, day, dayCount);
  const travellers = input.travellers ?? [];

  const starts = dayItems.map((r) => minutes(r.time));
  // Rule 2 needs every line to have a start, or the end of one line cannot be the beginning of the
  // next. With no times at all the day is still listed; it just cannot say what is on now.
  const hasTimes = dayItems.length > 0 && starts.every((m) => m !== null);

  // Rule 2, precisely. The end of a line is the start of the next line that is actually LATER — not
  // simply the next line, because a weekend away can put two optional activities at ten o'clock and
  // they are alternatives happening at once rather than one after the other. Taking "the next line"
  // literally ended the walk at ten o'clock, the instant it began, and left the strip reading
  // "10.00am – 10.00am" with the walk marked done while it was still going. A line with nothing later
  // than itself runs to the end of the day.
  const endIndex = starts.map((m, i) => (m === null ? -1 : starts.findIndex((later, j) => j > i && later !== null && later > m)));
  const endsAt = (i: number): number => {
    const j = endIndex[i];
    // A start that was read as a number once is still a number here; the `??` is for the compiler,
    // which cannot know that endIndex is only ever a line whose start it has already proved.
    return j >= 0 ? (starts[j] ?? END_OF_DAY) : END_OF_DAY;
  };

  const isToday = onDate === now;
  const clock = isToday && hasTimes ? zonedMinutes(at) : null;

  // Rule 4's first half: which line is next, worked out once rather than searched for per line.
  const nextIndex = clock === null ? -1 : starts.findIndex((m) => m !== null && m > clock);

  const slots: OnNowSlot[] = dayItems.map((item, i) => {
    const start = starts[i];
    const end = endsAt(i);
    const sectionKey = sectionOf(item, sections);
    const going = activityGoing(item, travellers);
    const line = (input.money ?? []).find((l) => l.activityId === item.id);

    let state: SlotState;
    if (onDate < now) state = "done";
    else if (onDate > now) state = "later";
    // Today, but the clock has nothing to say: either a line has no readable time, or there are none.
    // Claiming "done" here would be the same lie as claiming "on", so nothing is claimed.
    else if (clock === null || start === null) state = "later";
    else if (clock >= end) state = "done";
    else if (clock >= start) state = "on";
    else state = i === nextIndex ? "next" : "later";

    return {
      id: item.id,
      time: (item.time ?? "").trim(),
      until: endIndex[i] >= 0 ? (dayItems[endIndex[i]].time ?? "").trim() : null,
      what: item.what ?? "",
      who: item.who ?? "",
      place: item.place ?? null,
      note: item.note ?? null,
      sectionKey,
      sectionName: sectionName(sections, sectionKey),
      guestsSee: sectionIsPublic(sections, sectionKey),
      optional: item.signup === true,
      // Rule 4's second half. Nobody in particular is asking from the committee's page, and everybody
      // is in a whole-group activity, so only an optional one read by a named traveller can be "not
      // mine" — and then it is still shown, just never claimed.
      mine: !item.signup || input.travellerId == null || (item.goingIds ?? []).includes(input.travellerId),
      going: goingLabel(item, travellers),
      people: going.people,
      cost: line && Number(line.budget) > 0 ? Number(line.budget) : null,
      currency: line ? lineCurrency(line, currency) : currency,
      state,
    };
  });

  const live = slots.find((s) => s.state === "on" && s.mine) ?? null;

  return {
    state,
    day,
    dayCount,
    onDate,
    startsOn,
    endsOn,
    banner: dayBanner({ date }, day ?? 1, dayCount),
    slots,
    live,
    next: slots.find((s) => s.state === "next") ?? null,
    // Only when something is on that is not mine. If it is mine, `live` already has it.
    elsewhere: live ? null : (slots.find((s) => s.state === "on" && !s.mine) ?? null),
    hasTimes,
  };
}
