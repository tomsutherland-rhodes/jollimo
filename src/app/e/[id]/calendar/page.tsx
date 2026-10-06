import Link from "next/link";
import { loadEvent } from "@/lib/events";
import { PageTitle, Note, Why } from "@/components/ui";
import { CopyField } from "@/components/CopyField";
import { committeeEntries, eventEntry, feedUrl, type DatedEntry } from "@/lib/calendar";
import { googleUrl, outlookUrl } from "@/lib/ics";
import { addDays, clockTime, dayNumber, lastDay, longDate, todayISO } from "@/lib/dates";
import { seatLabel } from "@/lib/seats";
import { makeCalendarLink } from "../actions";

// Everything on this event that has a date, on one page: the day, the meetings, the date guests
// were asked to reply by, and each deadline that is still open. Under it, the address that puts
// the whole thing into Google, Outlook or a phone, so the committee stops asking when things are.

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const KIND_WORD: Record<DatedEntry["kind"], string> = {
  event: "The event",
  meeting: "Meeting",
  deadline: "Due",
  replies: "Replies by",
};

const KIND_DOT: Record<DatedEntry["kind"], string> = {
  event: "bg-accent",
  meeting: "bg-ink",
  deadline: "bg-ink-soft",
  replies: "bg-late",
};

// Where you go to do something about each kind of date, and what the button says.
const WHERE_WORD: Record<DatedEntry["kind"], string> = {
  event: "Open the day",
  meeting: "The meetings",
  deadline: "The to-do list",
  replies: "The guest list",
};

const WHERE_TO: Record<DatedEntry["kind"], (base: string) => string> = {
  event: (base) => `${base}/day`,
  meeting: (base) => `${base}/meetings`,
  deadline: (base) => `${base}/steps`,
  replies: (base) => `${base}/guests`,
};

/** "2026-10" for each month from one to the other, so the grid only shows months that matter. */
function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let y = +from.slice(0, 4);
  let m = +from.slice(5, 7);
  const endY = +to.slice(0, 4);
  const endM = +to.slice(5, 7);
  while ((y < endY || (y === endY && m <= endM)) && out.length < 14) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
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

function Month({ ym, byDate, eventDates, today, selected, base }: { ym: string; byDate: Map<string, DatedEntry[]>; eventDates: Set<string>; today: string; selected: string | null; base: string }) {
  return (
    <div className="card flex flex-col gap-3">
      <span className="eyebrow">{monthName(ym)}</span>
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
          const isSelected = date === selected;
          const label = items.length ? `${longDate(date)}: ${items.map((x) => x.title).join(", ")}` : longDate(date);
          const cell = `aspect-square rounded-xl flex flex-col items-center justify-center gap-1 text-sm ${
            isEvent ? "bg-accent text-white font-semibold" : isToday ? "bg-shade font-medium" : items.length ? "hover:bg-shade" : "text-muted"
          } ${isSelected ? "ring-2 ring-ink" : ""}`;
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
          // A day with something on it opens that day's summary. An empty day is not a link: there
          // is nothing behind it, and a link that leads nowhere is worse than no link.
          return items.length ? (
            <Link
              key={date}
              href={`${base}/calendar?day=${date}`}
              title={label}
              aria-label={label}
              aria-current={isSelected ? "date" : undefined}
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

export default async function CalendarPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ day?: string }> }) {
  const { id } = await params;
  const { day: dayParam } = await searchParams;
  const b = await loadEvent(id);
  const base = `/e/${id}`;
  const entries = committeeEntries(b.event, b.steps, b.meetings, b.seats);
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
  const months = monthsBetween(dates[0] ?? b.event.date, dates[dates.length - 1] ?? b.event.date);
  // A date that arrives in the address is only used if it looks like one. Anything else is ignored
  // rather than thrown back at whoever typed it.
  const selected = /^\d{4}-\d{2}-\d{2}$/.test(dayParam ?? "") ? (dayParam as string) : null;
  const onThatDay = selected ? (byDate.get(selected) ?? []) : [];

  const meetings = entries.filter((e) => e.kind === "meeting").length;
  const deadlines = entries.filter((e) => e.kind === "deadline").length;
  const coming = dates.filter((d) => d >= today);
  const gone = dates.filter((d) => d < today).reverse();

  return (
    <div className="flex flex-col gap-10">
      <PageTitle eyebrow="Everything with a date" title="Calendar" />
      <Note
        lead={`${entries.length} dates. ${meetings} meeting${meetings === 1 ? "" : "s"}, ${deadlines} deadline${deadlines === 1 ? "" : "s"} still open, and the day itself.`}
      >
        Every date this event has, in one place: the meetings, the date guests were asked to reply by, and each thing still to be done, on the day it is due. Press a date to see what is on it
        and where to go about it. Subscribe at the bottom and it stays right by itself &mdash; when a date moves here, it moves in your calendar too.
      </Note>

      <div className="grid md:grid-cols-2 gap-6">
        {months.map((ym) => (
          <Month key={ym} ym={ym} byDate={byDate} eventDates={eventDates} today={today} selected={selected} base={base} />
        ))}
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted">
        {(Object.keys(KIND_WORD) as DatedEntry["kind"][]).map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${KIND_DOT[k]}`} />
            {KIND_WORD[k]}
          </span>
        ))}
      </div>

      {selected ? (
        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="display-md text-3xl">{longDate(selected)}</h2>
            <Link href={`${base}/calendar`} className="text-sm">Every date</Link>
          </div>
          <p className="text-sm text-muted">
            {onThatDay.length === 0 ? "Nothing on this date." : onThatDay.length === 1 ? "One thing on this date." : `${onThatDay.length} things on this date.`}
          </p>
          <div className="rule-top">
            {onThatDay.map((e) => (
              <div key={e.uid} className="flex flex-col gap-2 py-4 border-b border-rule">
                <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="eyebrow-pill">{KIND_WORD[e.kind]}</span>
                  <span className="text-lg">{e.title}</span>
                  {e.subtitle ? <span className="text-muted">{e.subtitle}</span> : null}
                  {e.time ? <span className="num text-muted">{clockTime(e.time)}</span> : null}
                  {e.seatKey ? <span className="text-muted">{seatLabel(b.seats, e.seatKey)}</span> : null}
                </span>
                {e.note ? <span className="text-sm text-muted">{e.note}</span> : null}
                <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <Link href={WHERE_TO[e.kind](base)} className="btn btn-sm">{WHERE_WORD[e.kind]}</Link>
                  {e.kind === "event" && b.runningOrder.length > 0 ? (
                    <span className="text-sm text-muted">The running order has {b.runningOrder.length} things on it.</span>
                  ) : null}
                  {e.where ? <span className="text-sm text-muted">{e.where}</span> : null}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="flex flex-col gap-4">
          <h2 className="display-md text-3xl">What is coming</h2>
          <div className="rule-top">
            {coming.length === 0 ? <p className="py-4 text-muted">Nothing left with a date on it. The event has been and gone.</p> : null}
            {coming.map((d) => (
              <div key={d} className="flex flex-col gap-1.5 py-3 border-b border-rule">
                <Link href={`${base}/calendar?day=${d}`} className="text-sm font-medium">{longDate(d)}</Link>
                {(byDate.get(d) ?? []).map((e) => (
                  <span key={e.uid} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
                    <span className="eyebrow-pill">{KIND_WORD[e.kind]}</span>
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
                    <span className="font-medium">{longDate(d)}</span> &middot; {(byDate.get(d) ?? []).map((e) => e.title).join(", ")}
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
          Subscribe once and it keeps itself right: the day, the meetings, the reply-by date and every deadline that is still open. Everyone on the committee can use the same address.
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
                <p>
                  Times go in as the event&apos;s own local time, so a nine o&apos;clock start reads as nine wherever the event is being held.
                </p>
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
