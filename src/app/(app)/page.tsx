import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDay } from "@/components/CalendarDay";
import { MonthGrid } from "@/components/MonthGrid";
import { Outstanding } from "@/components/Outstanding";
import { getSession } from "@/lib/auth";
import { cockpitFor } from "@/lib/cockpit";
import {
  addMonths,
  dayLabel,
  daysToGo,
  isDate,
  isMonth,
  monthGrid,
  monthLabel,
  monthOf,
  monthStart,
  todayISO,
} from "@/lib/dates";

// The cockpit: everything this person is planning, on one calendar.
//
// This page used to be a router. It read a failed sign-in link, then sent you wherever the next
// action was — your only event, or the list, or the create form — and it was right for an app where a
// person had one thing on. It stops being right at two: "which of these needs me" is a question no
// single event's page can answer, and the answer is not a list either. So home is a calendar now, and
// the three questions it answers in one screen are the three a planning life is actually made of:
//
//   WHEN      the month. Every event this person owns or helps with, as a bar across its own dates,
//             with the module's colour so three types on one grid can be told apart at a glance.
//   WHAT      the day, in words, underneath (or beside it, on a wide screen). Every event's blocks on
//             that day, who is looking after each, and who has not answered.
//   WHO       the two lists at the bottom — nobody looking after it, and nobody has said whether they
//             are in — across ALL events, not just this month, because those are not October's
//             questions. This is the half that makes it a cockpit rather than a wall chart.
//
// Landing where the next action is has not been abandoned, it has been answered better: with one
// event, its dates are the whole calendar and its outstanding blocks are the lists, so the next action
// is the first thing on the page rather than a redirect to a second one.
//
// What is deliberately NOT here: money (per-event, and the budget page does it properly), the tray
// (a block in the tray is on no day, so it is on no date), and any way to CHANGE anything. This page
// reads; the plan writes. Every row is a link to the plan it belongs to.

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Your plans" };

export default async function CockpitPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const session = await getSession();
  // The (app) layout has already turned "not signed in" into the login page; this is the type.
  if (!session) return null;

  const today = todayISO();
  const month = pickMonth(one(params.m), today);

  const cockpit = await cockpitFor(session.account.id, session.email, today);
  // Nothing to be a cockpit of. The question, not a page whose only content is a link to it.
  if (cockpit.events.length === 0) redirect("/start");

  const selected = pickDay(one(params.d), month, today, cockpit);
  const ahead = cockpit.events.filter((event) => daysToGo(event.endDate, today) >= 0);
  const next = ahead[0] ?? null;

  // A month with nothing in it is the commonest thing a person sees here — most months have nothing
  // in them — and an empty grid with no explanation reads as a broken page. The line says what is
  // true and points at the month that has something, rather than leaving them to press › until
  // something appears.
  const empty = !monthGrid(month).some(
    (date) => monthOf(date) === month && isBusy(cockpit.byDate.get(date)),
  );
  const later = cockpit.events.find((event) => daysToGo(event.endDate, monthStart(month)) >= 0) ?? null;

  return (
    <div className="px-6 md:px-12 py-10 w-full max-w-[var(--page-max)] mx-auto">
      <h1 className="display text-5xl md:text-6xl mb-2">Your plans</h1>
      <p className="text-lg text-muted mb-8 max-w-3xl">
        {cockpit.events.length === 1 ? "One event" : `${cockpit.events.length} events`}
        {next ? (
          <>
            {" — "}
            {next.name} is{" "}
            {daysToGo(next.date, today) <= 0 ? "under way" : `next, ${dayLabel(daysToGo(next.date, today))}`}
          </>
        ) : (
          ". Nothing ahead"
        )}
        . {cockpit.totals.blocks} {cockpit.totals.blocks === 1 ? "thing" : "things"} on the plans so far.
      </p>

      <div className="flex items-center gap-3 mb-4">
        <Link className="btn btn-sm" href={`/?m=${addMonths(month, -1)}`} aria-label="Previous month">
          ‹
        </Link>
        <h2 className="display-md m-0 flex-1">{monthLabel(month)}</h2>
        <Link className="btn btn-sm" href={`/?m=${addMonths(month, 1)}`} aria-label="Next month">
          ›
        </Link>
        <Link className="btn btn-sm" href="/">
          Today
        </Link>
      </div>

      {empty ? (
        <p className="text-muted mt-0 mb-4">
          Nothing in {monthLabel(month)}.{" "}
          {later ? (
            <Link href={`/?m=${monthOf(later.date)}`}>
              {later.name} is in {monthLabel(monthOf(later.date))} — {dayLabel(daysToGo(later.date, today))}
            </Link>
          ) : (
            "Nothing ahead either."
          )}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_336px] lg:items-start">
        <MonthGrid month={month} today={today} selected={selected} byDate={cockpit.byDate} />
        <div>
          {selected ? (
            <CalendarDay date={selected} day={cockpit.byDate.get(selected)} />
          ) : (
            <section className="card p-6">
              <p className="text-muted m-0">Pick a day to see what is on it.</p>
            </section>
          )}
        </div>
      </div>

      <div className="grid gap-8 md:grid-cols-2 mt-12">
        <Outstanding
          kind="unowned"
          title="Nobody looking after it"
          blurb="Every block on every plan with nobody down for it. An ownerless block is the one that does not happen."
          empty="Nothing. Every block has somebody on it."
          blocks={cockpit.unowned}
        />
        <Outstanding
          kind="waiting"
          title="Nobody has said whether they are in"
          blurb="Blocks the plan has people down for where somebody has not answered. The money on them is still moving."
          empty="Nothing. Everybody the plans have down has answered."
          blocks={cockpit.unanswered}
        />
      </div>

      <p className="mt-12 mb-0">
        <Link href="/events">Your events, as a list</Link>
      </p>
    </div>
  );
}

/** The month to draw: the one asked for, or this one. */
function pickMonth(asked: string | null, today: string): string {
  return asked && isMonth(asked) ? asked : monthOf(today);
}

/**
 * The day to open in words.
 *
 * Today, when the month on screen holds it — that is the day somebody is most likely to care about.
 * Asking for another month and getting nothing in the panel would leave half the page empty, so a
 * month with nothing chosen opens on its first day that has something on it.
 */
function pickDay(
  asked: string | null,
  month: string,
  today: string,
  cockpit: { byDate: Map<string, { blocks: unknown[] }> },
): string | null {
  if (asked && isDate(asked) && monthOf(asked) === month) return asked;
  if (monthOf(today) === month) return today;

  const firstBusy = monthGrid(month).find(
    (date) => monthOf(date) === month && (cockpit.byDate.get(date)?.blocks.length ?? 0) > 0,
  );
  return firstBusy ?? null;
}

/** A query parameter, whichever way it arrived. */
function one(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

/** Whether a day has anything at all to say — an event on it, or a block on its plan. */
function isBusy(day: { blocks: unknown[]; events: unknown[] } | undefined): boolean {
  return (day?.blocks.length ?? 0) + (day?.events.length ?? 0) > 0;
}
