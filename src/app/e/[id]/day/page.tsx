import Link from "next/link";
import { loadEvent, personName } from "@/lib/events";
import { seatLabel } from "@/lib/seats";
import { type SeatKey } from "@/lib/types";
import { dateRange, shortDate } from "@/lib/dates";
import { chosenDay, dayDate, daysOf, orderForDay, orderTitle } from "@/lib/order";
import { Note, SeatTag } from "@/components/ui";
import { Submit } from "@/components/Submit";
import { addPlanB, checkInTicket, clearPlanB, guestPatch, removePlanB, togglePlanB } from "../actions";
import { ticketsForEvent } from "@/lib/ticketing";

export default async function Day({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ day?: string }> }) {
  const { id } = await params;
  const { day: asked } = await searchParams;
  const b = await loadEvent(id);
  const base = `/e/${id}`;
  // A line can name a role of the committee's own, so the event's seats decide what is a role here,
  // not Jollimo's ten.
  const whoName = (w: string) => (b.seats.some((s) => s.key === w) ? seatLabel(b.seats, w as SeatKey) : w);
  const arrived = b.guests.filter((g) => g.arrivedAt).reduce((a, g) => a + g.partySize, 0);
  const expected = b.guests.filter((g) => g.coming).reduce((a, g) => a + g.partySize, 0);
  const notReady = b.planB.filter((p) => !p.ready);
  const holders = b.seats.filter((s) => s.mode !== "off").map((s) => ({ seat: s.key, names: s.personIds.map((p) => personName(b.people, p)) }));
  const ticketList = await ticketsForEvent(id);
  const ticketChecked = ticketList.filter((t) => t.checkedIn).length;
  // True while a multi-day event is actually on, so the page says which day it is rather than
  // telling somebody on the second morning of a festival that it is done.
  const running = b.dayOf !== null && b.dayCount > 1;
  // One day of the running order. On the day itself that is today; before it starts, the first.
  const day = chosenDay(asked, b.dayOf, b.dayCount);
  const onTheDay = orderForDay(b.runningOrder, day, b.dayCount);

  return (
    <div className="flex flex-col gap-10 max-w-2xl">
      <div className="flex flex-col gap-2">
        <div className="eyebrow text-accent">The day</div>
        <h1 className="display text-5xl">{b.event.name}</h1>
        <p className="text-ink-soft">{dateRange(b.event.date, b.event.endDate)}.{b.event.place ? ` ${b.event.place}.` : ""}</p>
      </div>

      <Note
        lead={
          running
            ? b.dayOf === 1
              ? `Day one of ${b.dayCount}. Breathe.`
              : `Day ${b.dayOf} of ${b.dayCount}. Breathe.`
            : b.toGo > 0
              ? "For your phone on the day. Buy the spares now."
              : b.toGo === 0
                ? "Today. Breathe."
                : "It is done."
        }
      >
        {running
          ? `Day ${b.dayOf} of ${b.dayCount}. Big letters, few words. Everything you need is on this one page. Breathe.`
          : b.toGo > 0
            ? `${b.toGo} days to go. Read the what-goes-wrong list now, while there is still time to buy the spares.`
            : b.toGo === 0
              ? "Today. Big letters, few words. Everything you need is on this one page. Breathe."
              : "It is done. Tick off the last things, then go to the report."}
      </Note>

      <section className="flex flex-col gap-3">
        <div className="flex justify-between items-baseline">
          <h2 className="display-md text-3xl">{orderTitle(b.event, "Running order")}{b.dayCount > 1 ? ` · Day ${day}` : ""}</h2>
          <Link href={`${base}/running-order${b.dayCount > 1 ? `?day=${day}` : ""}`} className="text-sm">Change</Link>
        </div>
        {/* On a night of a three-night show, this is that night's order and not the other two. */}
        {b.dayCount > 1 ? (
          <div className="flex flex-wrap gap-2">
            {daysOf(b.dayCount).map((n) => (
              <Link
                key={n}
                href={`${base}/day?day=${n}`}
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
        <h2 className="display-md text-3xl">What goes wrong</h2>
        <p className="text-sm text-muted">{notReady.length === 0 ? "Every line has its spare and its person. Good." : `${notReady.length} not ready yet. Tick each one when the spare is bought and the person is named.`}</p>
        <div className="rule-top">
          {b.planB.map((p) => (
            <div key={p.id} className="flex gap-3 py-4 border-b border-rule items-start">
              <form action={togglePlanB.bind(null, id, p.id)}>
                <button className="tick mt-1" data-done={String(p.ready)} type="submit" aria-label="Ready">{p.ready ? "✓" : ""}</button>
              </form>
              <div className="flex flex-col gap-1 flex-1">
                <span className="text-lg font-medium">{p.problem}</span>
                <span className="text-sm"><span className="text-muted">Spare.</span> {p.spare}</span>
                <span className="text-sm"><span className="text-muted">Plan B.</span> {p.planB}</span>
                <span className="text-xs text-muted"><SeatTag seat={p.seatKey} label={seatLabel(b.seats, p.seatKey)} />{holders.find((h) => h.seat === p.seatKey)?.names.length ? ` · ${holders.find((h) => h.seat === p.seatKey)!.names.join(", ")}` : " · you"}</span>
              </div>
              {!b.readOnly ? (
                <form action={removePlanB.bind(null, id, p.id)}>
                  <button className="btn btn-sm" type="submit" aria-label="Remove">×</button>
                </form>
              ) : null}
            </div>
          ))}
        </div>
        {/* The whole list gone in one press, for an event Jollimo's list does not fit: a trip, or
            anything the committee would rather write themselves. What is below stays: adding your
            own, one at a time, with the spare and the plan B. */}
        {!b.readOnly && b.planB.length > 0 ? (
          <details className="mt-2">
            <summary className="cursor-pointer text-sm text-muted">Clear the whole list</summary>
            <form action={clearPlanB} className="mt-2 flex flex-col gap-2">
              <input type="hidden" name="event" value={id} />
              <p className="text-xs text-muted">
                Every line above goes, and the list is yours to write. This does not come back on its own, though anything can be typed in again.
              </p>
              <Submit className="btn btn-sm self-start" busy="Clearing&hellip;">Clear it</Submit>
            </form>
          </details>
        ) : null}
        {!b.readOnly ? (
          <details className="mt-2">
            <summary className="cursor-pointer text-sm font-medium">Add one Jollimo does not know about</summary>
            <form action={addPlanB.bind(null, id)} className="flex flex-col gap-2 mt-3">
              <input name="problem" className="field" placeholder="What could go wrong" required />
              <input name="spare" className="field" placeholder="The spare, bought before the day" />
              <input name="planB" className="field" placeholder="What we do if it happens" />
              <select name="seat" className="field" defaultValue="safety">
                {b.seats.filter((x) => x.mode !== "off").map((x) => (
                  <option key={x.key} value={x.key}>{seatLabel(b.seats, x.key)}</option>
                ))}
              </select>
              <button className="btn btn-solid" type="submit">Add</button>
            </form>
          </details>
        ) : null}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex justify-between items-baseline">
          <h2 className="display-md text-3xl">The door</h2>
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
              <h2 className="display-md text-3xl">Ticket check-in</h2>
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
        <h2 className="display-md text-3xl">Who is on what</h2>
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
