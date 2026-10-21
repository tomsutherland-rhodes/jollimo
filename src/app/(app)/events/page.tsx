import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { dayLabel, daysToGo, longDate, shortDate, todayISO } from "@/lib/dates";
import { eventsFor } from "@/lib/events";
import { moduleFor } from "@/lib/modules";
import { plural } from "@/lib/planner/summary";

// My events — where everybody lands, always.
//
// The deck called this page "Your events" and this keeps its wording, because the voice is Jollimo
// talking to Joe and "My events" would be Joe talking about himself in the third person.
//
// An event row is a link, and the only thing the row has to say is what it is, when it is, and how
// long there is to go. Everything else is the module's business.

export const metadata: Metadata = { title: "Your events" };

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ notyours?: string }>;
}) {
  const { notyours } = await searchParams;
  const session = await getSession();
  if (!session) return null;

  // Yours, and the ones somebody has asked you to help with. Both are yours to work on, so both are
  // here; which is which is a word on the row rather than a different page.
  const events = await eventsFor(session.account.id, session.email);
  const today = todayISO();

  return (
    <div className="px-6 md:px-12 py-10 w-full max-w-[var(--page-max)] mx-auto">
      <h1 className="display text-5xl md:text-6xl mb-8">Your events</h1>

      {/* THE ONE THING A BOUNCED LINK OWES SOMEBODY: what happened. This page is where a plan sends you
          when it is not on your account — which is what a planner's link does for anybody already signed
          in as themselves. No address is named here, because anyone holding an event id can reach it. */}
      {notyours ? (
        <div className="max-w-2xl mb-8" data-not-yours>
          <p className="text-xl leading-relaxed mb-2">That plan is not on this account.</p>
          <p className="text-lg text-muted">
            If somebody added you as a planner, open the link they sent you and sign in with the address
            they used. A link lets in one address, and this account is not it.
          </p>
        </div>
      ) : null}

      {events.length === 0 ? (
        <div className="max-w-2xl">
          <p className="text-2xl leading-relaxed text-ink-soft mb-3">Nothing here yet.</p>
          <p className="text-lg text-muted mb-8">
            Say what it is and when, and I lay out the days. A trip, a party, a match, a meeting —
            anything with a date, and however many days it runs.
          </p>
          <Link className="btn btn-accent text-lg px-6 py-4" href="/start">
            Start an event
          </Link>
        </div>
      ) : (
        <>
          <p className="text-muted mb-6">
            {events.length === 1 ? "One event." : `${events.length} events.`} Soonest first.
          </p>

          <div className="rule-top">
            {events.map((event) => {
              const toGo = daysToGo(event.date, today);
              const mod = moduleFor(event.module);
              return (
                <Link key={event.id} className="row no-underline" href={`/e/${event.id}`}>
                  <span className="flex flex-col gap-1">
                    <span className="text-xl font-medium flex items-center gap-3">
                      {event.name}
                      {mod ? <span className="eyebrow-pill">{mod.name}</span> : null}
                    </span>
                    <span className="text-sm text-muted">
                      {event.days > 1
                        ? `${shortDate(event.date)} – ${shortDate(event.endDate)} · ${plural(event.days, "day")}`
                        : longDate(event.date)}
                      {event.place ? `, ${event.place}` : ""}
                      {event.headcount ? ` · about ${event.headcount} people` : ""}
                    </span>
                  </span>
                  <span className="text-sm font-semibold text-accent whitespace-nowrap">{dayLabel(toGo)}</span>
                </Link>
              );
            })}
          </div>

          <Link className="btn btn-accent mt-8" href="/start">
            Start another
          </Link>
        </>
      )}
    </div>
  );
}

