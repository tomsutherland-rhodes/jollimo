import Link from "next/link";
import { type Bundle, personName } from "@/lib/events";
import { seatLabel } from "@/lib/seats";
import { type SeatKey } from "@/lib/types";
import { shortDate } from "@/lib/dates";
import { dayBanner, dayDate, daysOf, orderForDay, orderTitle } from "@/lib/order";
import { Note } from "@/components/ui";
import { ticketsForEvent } from "@/lib/ticketing";
import { checkInTicket, guestPatch } from "@/app/e/[id]/actions";

// The day itself: the door, the tickets, and who is on what.
//
// This was a page of its own and is a panel inside the calendar now. It is still the page for the day
// - big letters, few words, everything on one screen - and it is opened from the calendar for the date
// you are looking at. The page that used to hold it answers with a redirect, so an old link still lands
// here.
//
// The "what goes wrong" list used to be the second thing on this page: every line with its spare and
// its plan B, ticked off as it was bought and named. It has been taken off, on request - it belongs to
// the event's own preparation rather than to the day itself, and a day page is for the day. The list
// itself is untouched: it is still stamped, still written and still shown per seat on that seat's brief
// (see the seats page), which is where somebody holding that job reads it anyway.

/** Where a day of this event lives on the calendar, with this panel open when you get there. */
export function dayHref(b: Bundle, day: number): string {
  return `/e/${b.event.id}/calendar?view=day&d=${dayDate(b.event, day)}&panel=day`;
}

export async function DayBody({ b, day }: { b: Bundle; day: number }) {
  const id = b.event.id;
  const base = `/e/${id}`;
  // A line can name a role of the committee's own, so the event's seats decide what is a role here,
  // not Jollimo's ten.
  const whoName = (w: string) => (b.seats.some((s) => s.key === w) ? seatLabel(b.seats, w as SeatKey) : w);
  const arrived = b.guests.filter((g) => g.arrivedAt).reduce((a, g) => a + g.partySize, 0);
  const expected = b.guests.filter((g) => g.coming).reduce((a, g) => a + g.partySize, 0);
  const holders = b.seats.filter((s) => s.mode !== "off").map((s) => ({ seat: s.key, names: s.personIds.map((p) => personName(b.people, p)) }));
  const ticketList = await ticketsForEvent(id);
  const ticketChecked = ticketList.filter((t) => t.checkedIn).length;
  // True while a multi-day event is actually on, so the panel says which day it is rather than telling
  // somebody on the second morning of a festival that it is done.
  const running = b.dayOf !== null && b.dayCount > 1;
  const onTheDay = orderForDay(b.runningOrder, day, b.dayCount);

  return (
    <div className="flex flex-col gap-10">
      <Note
        lead={
          running
            ? `${dayBanner(b.event, day, b.dayCount)}. Breathe.`
            : b.toGo > 0
              ? "For your phone on the day. Buy the spares now."
              : b.toGo === 0
                ? "Today. Breathe."
                : "It is done."
        }
      >
        {running
          ? `Day ${day} of ${b.dayCount}. Big letters, few words. Everything you need is on this one panel. Breathe.`
          : b.toGo > 0
            ? `${b.toGo} days to go. Read the what-goes-wrong list now, while there is still time to buy the spares.`
            : b.toGo === 0
              ? "Today. Big letters, few words. Everything you need is on this one panel. Breathe."
              : "It is done. Tick off the last things, then go to the report."}
      </Note>

      <section className="flex flex-col gap-3">
        <div className="flex justify-between items-baseline">
          <h3 className="display-md text-3xl">{orderTitle(b.event, "Running order")}{b.dayCount > 1 ? ` · Day ${day}` : ""}</h3>
          <Link href={`${base}/calendar?view=day&d=${dayDate(b.event, day)}&panel=order`} className="text-sm">Change</Link>
        </div>
        {/* On a night of a three-night show, this is that night's order and not the other two. */}
        {b.dayCount > 1 ? (
          <div className="flex flex-wrap gap-2">
            {daysOf(b.dayCount).map((n) => (
              <Link
                key={n}
                href={dayHref(b, n)}
                className={`btn btn-sm ${n === day ? "btn-solid" : ""}`}
                aria-current={n === day ? "page" : undefined}
              >
                Day {n} &middot; {shortDate(dayDate(b.event, n))}
              </Link>
            ))}
          </div>
        ) : null}
        <div className="rule-top">
          {onTheDay.length === 0 ? <p className="py-3 text-sm text-muted">Nothing on this day&apos;s order yet.</p> : null}
          {onTheDay.map((r) => (
            <div key={r.id} className="grid grid-cols-[70px_1fr] gap-3 py-3 border-b border-rule items-baseline">
              <span className="display-md text-2xl num">{r.time}</span>
              <span className="flex flex-col"><span className="text-lg">{r.what}</span><span className="text-xs text-muted">{whoName(r.who)}</span></span>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex justify-between items-baseline">
          <h3 className="display-md text-3xl">The door</h3>
          <span className="num text-sm font-medium">{arrived} of {expected} here</span>
        </div>
        <div className="rule-top">
          {b.guests.filter((g) => g.coming !== false).map((g) => (
            <div key={g.id} className="flex gap-3 py-3 border-b border-rule items-center">
              <form action={guestPatch.bind(null, id, g.id, "arrived")}>
                <button className="tick" data-done={String(Boolean(g.arrivedAt))} type="submit" aria-label="Arrived">{g.arrivedAt ? "✓" : ""}</button>
              </form>
              <span className="flex-1 text-lg">{g.name}{g.partySize > 1 ? <span className="text-muted"> +{g.partySize - 1}</span> : null}{g.coming === null ? <span className="text-xs text-muted"> · no reply</span> : null}</span>
              {!g.paid && b.money.some((l) => l.direction === "in") ? (
                <form action={guestPatch.bind(null, id, g.id, "paid")}>
                  <button className="btn btn-sm" type="submit">Paid</button>
                </form>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      {ticketList.length > 0 ? (
        <section className="flex flex-col gap-3">
          <div className="flex justify-between items-baseline">
            <h3 className="display-md text-3xl">Ticket check-in</h3>
            <span className="num text-sm font-medium">{ticketChecked} of {ticketList.length}</span>
          </div>
          <div className="rule-top">
            {ticketList.map((t) => (
              <div key={t.id} className="flex gap-3 py-3 border-b border-rule items-center">
                <form action={checkInTicket.bind(null, id, t.id)}>
                  <button className="tick" data-done={String(t.checkedIn)} type="submit" aria-label="Check in">{t.checkedIn ? "✓" : ""}</button>
                </form>
                <span className="flex-1 text-lg">{t.name}</span>
                {t.orderStatus === "refunded" ? <span className="text-sm text-late">Refunded</span> : null}
                <span className="text-sm text-muted">{t.tierName}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <h3 className="display-md text-3xl">Who is on what</h3>
        <div className="rule-top">
          {holders.map((h) => (
            <div key={h.seat} className="row text-sm">
              <span>{seatLabel(b.seats, h.seat)}</span>
              <span className="font-medium text-right">{h.names.length ? h.names.join(", ") : b.session.account.name}</span>
            </div>
          ))}
        </div>
        <div className="rule-top mt-4">
          {b.suppliers.filter((s) => s.chosen).map((s) => (
            <div key={s.id} className="row text-sm">
              <span>{s.name} <span className="text-muted">· {s.forWhat}</span></span>
              <span className="text-muted">{s.email}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
