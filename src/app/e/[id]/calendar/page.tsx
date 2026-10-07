import Link from "next/link";
import { loadEvent } from "@/lib/events";
import { PageTitle, Note, Why } from "@/components/ui";
import { CopyField } from "@/components/CopyField";
import { committeeEntries, eventEntry, feedUrl, type DatedEntry } from "@/lib/calendar";
import { googleUrl, outlookUrl } from "@/lib/ics";
import { addDays, addMonths, clockTime, dayMonth, dayNumber, lastDay, longDate, shortDate, startOfWeek, todayISO } from "@/lib/dates";
import { seatLabel } from "@/lib/seats";
import { dayDate, orderTitle } from "@/lib/order";
import { wordsFor } from "@/lib/words";
import { committeeName } from "@/lib/committee";
import { RunningOrderBody } from "@/components/RunningOrderBody";
import { DayBody } from "@/components/DayBody";
import { makeCalendarLink } from "../actions";

// Everything on this event that has a date, read three ways.
//
// Month is the one you land on: it is the shape people already have in their heads, and the two
// smaller views are for going deeper rather than for starting. Moving through time steps by
// whatever you are looking at — a month in month view, a week in week view, a day in day view —
// so the arrow does what it looks like it will do.
//
// The running order and the day itself are panels at the bottom of this page rather than pages of
// their own: both are about a date, which is what this page is for, and the two addresses that used to
// hold them answer with a redirect. Each panel is the day you are looking at, and ?panel= opens one.

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

type View = "month" | "week" | "day";

// Month first: the highest level, and the default.
const VIEWS: View[] = ["month", "week", "day"];
const VIEW_WORD: Record<View, string> = { month: "Month", week: "Week", day: "Day" };

const KIND_WORD: Record<DatedEntry["kind"], string> = {
  event: "The event",
  meeting: "Meeting",
  deadline: "Due",
  replies: "Replies by",
  order: "Running order",
};

const KIND_DOT: Record<DatedEntry["kind"], string> = {
  event: "bg-accent",
  meeting: "bg-ink",
  deadline: "bg-ink-soft",
  replies: "bg-late",
  order: "bg-ink-soft",
};

// Where you go to do something about each kind of date, and what the button says. The day and the
// running order are panels on this page now, so their button opens the panel for that date instead of
// leaving: the one thing it must not do is reload the calendar and land somewhere else.
const WHERE_WORD: Record<DatedEntry["kind"], string> = {
  event: "Open the day",
  meeting: "The meetings",
  deadline: "The to-do list",
  replies: "Who is coming",
  order: "The running order",
};

const WHERE_TO: Record<DatedEntry["kind"], (base: string, date: string) => string> = {
  event: (base, date) => `${base}/calendar?view=day&d=${date}&panel=day`,
  meeting: (base) => `${base}/meetings`,
  deadline: (base) => `${base}/steps`,
  replies: (base) => `${base}/guests`,
  order: (base, date) => `${base}/calendar?view=day&d=${date}&panel=order`,
};

function isDay(v: string | undefined): v is string {
  return /^\d{4}-\d{2}-\d{2}$/.test(v ?? "");
}

/** The days of a month, with blanks in front so the first lands under its weekday. Monday first. */
function cellsFor(ym: string): (string | null)[] {
  const y = +ym.slice(0, 4);
  const m = +ym.slice(5, 7);
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = Array(lead).fill(null);
  for (let d = 1; d <= days; d++) cells.push(`${ym}-${String(d).padStart(2, "0")}`);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function monthName(ym: string): string {
  const y = +ym.slice(0, 4);
  const m = +ym.slice(5, 7);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** What the middle of the controls says, for whichever view you are in. */
function labelFor(view: View, anchor: string): string {
  if (view === "day") return longDate(anchor);
  if (view === "week") {
    const s = startOfWeek(anchor);
    const e = addDays(s, 6);
    return `${shortDate(s)} to ${shortDate(e)} ${e.slice(0, 4)}`;
  }
  return monthName(anchor.slice(0, 7));
}

/** One month. A day with something on it opens that day. */
function MonthGrid({ ym, byDate, eventDates, today, anchor, base }: { ym: string; byDate: Map<string, DatedEntry[]>; eventDates: Set<string>; today: string; anchor: string; base: string }) {
  return (
    <div className="card flex flex-col gap-3">
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted">
        {WEEK.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cellsFor(ym).map((date, i) => {
          if (!date) return <span key={`blank-${i}`} />;
          const items = byDate.get(date) ?? [];
          const isEvent = eventDates.has(date);
          const isToday = date === today;
          const isAnchor = date === anchor;
          const label = items.length ? `${longDate(date)}: ${items.map((x) => x.title).join(", ")}` : longDate(date);
          const cell = `aspect-square rounded-xl flex flex-col items-center justify-center gap-1 text-sm ${
            isEvent ? "bg-accent text-white font-semibold" : isToday ? "bg-shade font-medium" : items.length ? "hover:bg-shade" : "text-muted"
          } ${isAnchor ? "ring-2 ring-ink" : ""}`;
          const inside = (
            <>
              {+date.slice(8, 10)}
              <span className="flex gap-0.5 h-1.5">
                {items.slice(0, 3).map((x) => (
                  <span key={x.uid} className={`w-1.5 h-1.5 rounded-full ${isEvent ? "bg-white" : KIND_DOT[x.kind]}`} />
                ))}
              </span>
            </>
          );
          // A day with something on it opens that day. An empty day is not a link: there is nothing
          // behind it, and a link that leads nowhere is worse than no link.
          return items.length ? (
            <Link
              key={date}
              href={`${base}/calendar?view=day&d=${date}`}
              title={label}
              aria-label={label}
              aria-current={isAnchor ? "date" : undefined}
              className={`${cell} no-underline`}
            >
              {inside}
            </Link>
          ) : (
            <span key={date} title={label} aria-label={label} className={cell}>
              {inside}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** Seven columns, Monday to Sunday, each with what falls on it. */
function WeekGrid({ anchor, byDate, eventDates, today, base }: { anchor: string; byDate: Map<string, DatedEntry[]>; eventDates: Set<string>; today: string; base: string }) {
  const start = startOfWeek(anchor);
  return (
    <div className="grid gap-3 md:grid-cols-7">
      {WEEK.map((word, i) => {
        const date = addDays(start, i);
        const items = byDate.get(date) ?? [];
        const isEvent = eventDates.has(date);
        return (
          <div key={date} className={`card flex flex-col gap-2 min-h-[8rem] ${isEvent ? "bg-accent text-white" : ""} ${date === today ? "ring-2 ring-ink" : ""}`}>
            <Link href={`${base}/calendar?view=day&d=${date}`} className={`no-underline flex flex-col gap-0.5 ${isEvent ? "text-white" : ""}`}>
              <span className="eyebrow">{word}</span>
              <span className={`text-sm ${date === today ? "font-semibold" : "text-muted"}`}>{shortDate(date)}</span>
            </Link>
            {items.length === 0 ? (
              <span className="text-xs text-muted">&mdash;</span>
            ) : (
              items.map((e) => (
                <Link key={e.uid} href={WHERE_TO[e.kind](base, date)} className={`no-underline text-sm flex flex-col gap-0.5 ${isEvent ? "text-white" : ""}`}>
                  <span className="flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isEvent ? "bg-white" : KIND_DOT[e.kind]}`} />
                    {e.time ? <span className="num text-xs">{clockTime(e.time)}</span> : null}
                    <span>{e.title}</span>
                  </span>
                  {e.subtitle ? <span className={`text-xs ${isEvent ? "" : "text-muted"}`}>{e.subtitle}</span> : null}
                </Link>
              ))
            )}
          </div>
        );
      })}
    </div>
  );
}

/** One day, in full, with somewhere to go about each thing on it. The date itself is on the controls above. */
function DayPanel({ items, base, seats, orderWord, repliesWord }: { items: DatedEntry[]; base: string; seats: Parameters<typeof seatLabel>[0]; orderWord: string; repliesWord: string }) {
  // The running order is called whatever this committee calls it, in the label and on the button. The
  // reply date's button says "the guest list" for a wedding and "the traveller list" for a trip: the
  // singular before the word list, the way "guest list" is.
  const kindWord = (k: DatedEntry["kind"]) => (k === "order" ? orderWord : KIND_WORD[k]);
  const whereWord = (k: DatedEntry["kind"]) => (k === "order" ? orderWord : k === "replies" ? repliesWord : WHERE_WORD[k]);
  return (
    <section className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        {items.length === 0 ? "Nothing on this date." : items.length === 1 ? "One thing on this date." : `${items.length} things on this date.`}
      </p>
      <div className="rule-top">
        {items.map((e) => (
          <div key={e.uid} className="flex flex-col gap-2 py-4 border-b border-rule">
            <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="eyebrow-pill">{kindWord(e.kind)}</span>
              <span className="text-lg">{e.title}</span>
              {e.subtitle ? <span className="text-muted">{e.subtitle}</span> : null}
              {e.time ? <span className="num text-muted">{clockTime(e.time)}</span> : null}
              {e.seatKey ? <span className="text-muted">{seatLabel(seats, e.seatKey)}</span> : null}
            </span>
            {e.note ? <span className="text-sm text-muted">{e.note}</span> : null}
            <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <Link href={WHERE_TO[e.kind](base, e.date)} className="btn btn-sm">{whereWord(e.kind)}</Link>
              {e.where ? <span className="text-sm text-muted">{e.where}</span> : null}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

export default async function CalendarPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ view?: string; d?: string; day?: string; panel?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const b = await loadEvent(id);
  const base = `/e/${id}`;
  // The running order is called whatever this committee calls it, here as everywhere else.
  const orderWord = orderTitle(b.event);
  const people = wordsFor(b.event.type);
  const kindWord = (k: DatedEntry["kind"]) => (k === "order" ? orderWord : KIND_WORD[k]);
  const entries = committeeEntries(b.event, b.steps, b.meetings, b.seats, b.runningOrder);
  const day = eventEntry(b.event);
  const today = todayISO();

  // Every day the event runs, so a three-night show fills three squares rather than one.
  const eventDates = new Set<string>();
  for (let d = b.event.date; d <= lastDay(b.event.date, b.event.endDate); d = addDays(d, 1)) eventDates.add(d);

  const byDate = new Map<string, DatedEntry[]>();
  for (const e of entries) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
  // The second and third days of a multi-day event carry no entry of their own — the event is one
  // thing, and it starts on the first day — so they are given one here. That is what makes those
  // squares worth opening: "Day 2 of 3" rather than a page with nothing on it.
  for (const d of eventDates) {
    if (d === b.event.date) continue;
    const n = dayNumber(b.event.date, b.event.endDate, d) ?? 1;
    byDate.set(d, [...(byDate.get(d) ?? []), { ...day, uid: `${day.uid}-${d}`, date: d, subtitle: `Day ${n} of ${b.dayCount}` }]);
  }
  const dates = [...byDate.keys()].sort();

  // `day=` was the address before there were views. It still works, and it means "show me that day".
  const asked = isDay(sp.d) ? sp.d : isDay(sp.day) ? sp.day : null;
  const view: View = asked && sp.day && !sp.view ? "day" : sp.view === "week" || sp.view === "day" ? sp.view : "month";

  // Where to open. Today if anything falls in this month, because that is what somebody opening a
  // calendar on a Tuesday wants. Otherwise the next date there is, so a quiet month never looks
  // like an empty calendar.
  const thisMonth = today.slice(0, 7);
  const anchor = asked ?? (dates.some((d) => d.startsWith(thisMonth)) ? today : (dates.find((d) => d >= today) ?? dates[dates.length - 1] ?? b.event.date));

  const unit = view === "day" ? "day" : view === "week" ? "week" : "month";
  const step = view === "month" ? addMonths(anchor, 1) : addDays(anchor, view === "week" ? 7 : 1);
  const back = view === "month" ? addMonths(anchor, -1) : addDays(anchor, view === "week" ? -7 : -1);
  const hrefFor = (v: View, d: string) => `${base}/calendar?view=${v}&d=${d}`;

  const meetings = entries.filter((e) => e.kind === "meeting").length;
  const deadlines = entries.filter((e) => e.kind === "deadline").length;
  const order = entries.filter((e) => e.kind === "order").length;
  const coming = dates.filter((d) => d >= today);
  const gone = dates.filter((d) => d < today).reverse();
  const inDay = byDate.get(anchor) ?? [];
  // Which day of the event the date being looked at is, counting from one, for the two panels below.
  // A date outside the event's own days - browsing another month - falls back to the first.
  const calDay = dayNumber(b.event.date, b.event.endDate, anchor) ?? 1;
  // A panel can be asked for by name, which is how a link lands on the running order with it open
  // rather than on a closed calendar. The hash in the navbar is no use for this: a # never reaches
  // the server, so nothing could open the panel before the page was drawn.
  const panel = sp.panel === "order" || sp.panel === "day" ? sp.panel : null;

  return (
    <div className="flex flex-col gap-10">
      <PageTitle eyebrow="Everything with a date" title="Calendar" />
      <Note
        lead={`${entries.length} dates. ${meetings} meeting${meetings === 1 ? "" : "s"}, ${deadlines} deadline${deadlines === 1 ? "" : "s"} still open${order > 0 ? `, ${order} line${order === 1 ? "" : "s"} of the running order` : ""}, and the day itself.`}
      >
        Every date this event has, in one place: the meetings, the date {people.many} were asked to reply by, each thing still to be done on the day it is due, and the running order on the day each line is
        on. Month, week or day, and the arrows move you through time by whichever you are looking at. Press a date to see what is on it and where to go about it. The day itself and the running order
        for it are the two panels below, for whichever date you are looking at.
      </Note>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1" role="group" aria-label="Which view">
          {VIEWS.map((v) => (
            <Link key={v} href={hrefFor(v, anchor)} className={`btn btn-sm ${view === v ? "btn-solid" : ""}`} aria-current={view === v ? "true" : undefined}>
              {VIEW_WORD[v]}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Link href={hrefFor(view, back)} className="btn btn-sm" aria-label={`Back one ${unit}`}>&larr;</Link>
          <span className="text-sm font-medium text-center min-w-[11rem]">{labelFor(view, anchor)}</span>
          <Link href={hrefFor(view, step)} className="btn btn-sm" aria-label={`Forward one ${unit}`}>&rarr;</Link>
          <Link href={hrefFor(view, today)} className="btn btn-sm">Today</Link>
        </div>
      </div>

      {view === "month" ? <MonthGrid ym={anchor.slice(0, 7)} byDate={byDate} eventDates={eventDates} today={today} anchor={anchor} base={base} /> : null}
      {view === "week" ? <WeekGrid anchor={anchor} byDate={byDate} eventDates={eventDates} today={today} base={base} /> : null}
      {view === "day" ? <DayPanel items={inDay} base={base} seats={b.seats} orderWord={orderWord} repliesWord={`The ${people.one} list`} /> : null}

      <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted">
        {(Object.keys(KIND_WORD) as DatedEntry["kind"][]).map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${KIND_DOT[k]}`} />
            {kindWord(k)}
          </span>
        ))}
      </div>

      {/* The two pages that were pages. Both are about the date being looked at, which is why they are
          here rather than in the navbar, and both start closed so the calendar stays a calendar until
          somebody wants the detail. ?panel= opens one, which is what an old /running-order or /day
          link turns into, and what the buttons above the fold point at. */}
      <details id="running-order" open={panel === "order"} className="card scroll-mt-6">
        <summary className="cursor-pointer font-medium">
          {orderTitle(b.event)}
          {b.dayCount > 1 ? ` · Day ${calDay} of ${b.dayCount} · ${dayMonth(dayDate(b.event, calDay))}` : ""}
        </summary>
        <div className="mt-6">
          <RunningOrderBody b={b} day={calDay} />
        </div>
      </details>

      <details id="the-day" open={panel === "day"} className="card scroll-mt-6">
        <summary className="cursor-pointer font-medium">
          The day{b.dayCount > 1 ? ` · Day ${calDay} of ${b.dayCount} · ${dayMonth(dayDate(b.event, calDay))}` : ""}
        </summary>
        <div className="mt-6">
          <DayBody b={b} day={calDay} />
        </div>
      </details>

      {view === "day" ? null : (
        <section className="flex flex-col gap-4">
          <h2 className="display-md text-3xl">What is coming</h2>
          <div className="rule-top">
            {coming.length === 0 ? <p className="py-4 text-muted">Nothing left with a date on it. The event has been and gone.</p> : null}
            {coming.map((d) => (
              <div key={d} className="flex flex-col gap-1.5 py-3 border-b border-rule">
                <Link href={hrefFor("day", d)} className="text-sm font-medium">{longDate(d)}</Link>
                {(byDate.get(d) ?? []).map((e) => (
                  <span key={e.uid} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
                    <span className="eyebrow-pill">{kindWord(e.kind)}</span>
                    <span>{e.title}</span>
                    {e.subtitle ? <span className="text-muted">{e.subtitle}</span> : null}
                    {e.time ? <span className="num text-muted">{clockTime(e.time)}</span> : null}
                    {e.seatKey ? <span className="text-muted">{seatLabel(b.seats, e.seatKey)}</span> : null}
                  </span>
                ))}
              </div>
            ))}
          </div>
          {gone.length > 0 ? (
            <details className="why">
              <summary>{gone.length} date{gone.length === 1 ? "" : "s"} already past</summary>
              <div className="why-body flex flex-col gap-1.5">
                {gone.map((d) => (
                  <span key={d} className="text-sm text-muted">
                    <Link href={hrefFor("day", d)} className="font-medium">{longDate(d)}</Link> &middot; {(byDate.get(d) ?? []).map((e) => e.title).join(", ")}
                  </span>
                ))}
              </div>
            </details>
          ) : null}
        </section>
      )}

      <section className="card flex flex-col gap-4">
        <span className="eyebrow">Put it in your calendar</span>
        <p className="text-sm">
          Subscribe once and it keeps itself right: the day, the meetings, the reply-by date and every deadline that is still open. Everyone on {committeeName(b.event)} can use the same address.
        </p>
        {b.event.calendarToken ? (
          <>
            <CopyField url={feedUrl(b.event.calendarToken)} label="Calendar address" what="Calendar address" />
            <details className="why">
              <summary>Where to paste it</summary>
              <div className="why-body text-sm flex flex-col gap-2">
                <p>Google Calendar: Other calendars, then From URL.</p>
                <p>Outlook: Add calendar, then Subscribe from web.</p>
                <p>Apple Calendar: File, then New Calendar Subscription.</p>
                <p>Times go in as the event&apos;s own local time, so a nine o&apos;clock start reads as nine wherever the event is being held.</p>
              </div>
            </details>
          </>
        ) : (
          <p className="text-sm text-muted">
            This event has no calendar address yet{b.isOwner && !b.readOnly ? ". Press the button below to make one." : "."}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-rule">
          <span className="text-sm text-muted">Or just the day, once:</span>
          <a className="btn btn-sm" href={googleUrl(day)} target="_blank" rel="noreferrer">Google</a>
          <a className="btn btn-sm" href={outlookUrl(day)} target="_blank" rel="noreferrer">Outlook</a>
        </div>
        {b.isOwner && !b.readOnly ? (
          <form action={makeCalendarLink.bind(null, id)} className="flex flex-wrap items-center gap-3">
            <button className="btn btn-sm" type="submit">{b.event.calendarToken ? "Make a new address" : "Make the calendar address"}</button>
            <span className="text-xs text-muted">Anyone with the old address stops being able to read it, so they have to be sent the new one.</span>
          </form>
        ) : null}
      </section>

      <Why label="Why the deadlines are on it">
        A step knows how many days before the event it is due, so it has a real date. The ones already ticked off are left out, which means subscribing gives you the plan rather
        than the history, and the calendar gets quieter as the work gets done.
      </Why>
    </div>
  );
}
