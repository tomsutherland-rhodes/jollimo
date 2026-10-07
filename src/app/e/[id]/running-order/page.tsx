import Link from "next/link";
import { loadEvent } from "@/lib/events";
import { seatLabel } from "@/lib/seats";
import { shortDate } from "@/lib/dates";
import { chosenDay, dayDate, dayOf, daysOf, orderForDay } from "@/lib/order";
import { type SeatKey } from "@/lib/types";
import { PageTitle, Note } from "@/components/ui";
import { PrintButton } from "@/components/PrintButton";
import { removeRunningOrder, saveRunningOrder } from "../actions";
import { AutoSaveForm } from "@/components/AutoSaveForm";

const PHASES = [
  { key: "setup", name: "Setup" },
  { key: "main", name: "The event" },
  { key: "packdown", name: "Pack down" },
] as const;

// The running order, for one day of the event.
//
// Most events are one day and this is the single list it always was. An event that runs over more
// than one day has a day of its own for each of them, because a show over three nights runs three
// orders: one set of doors, one set of speeches, one pack down, each night. The switcher is only
// there when there is more than one day to switch between.

export default async function RunningOrder({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ day?: string }> }) {
  const { id } = await params;
  const { day: asked } = await searchParams;
  const b = await loadEvent(id);
  const base = `/e/${id}`;
  const dayCount = b.dayCount;
  const multiDay = dayCount > 1;
  // The day the url asks for, or the day the event is on today, or the first.
  const day = chosenDay(asked, b.dayOf, dayCount);
  const items = orderForDay(b.runningOrder, day, dayCount);
  // A line somebody typed a name into, rather than a role, is shown as it was typed.
  const whoName = (w: string) => (b.seats.some((s) => s.key === w) ? seatLabel(b.seats, w as SeatKey) : w);
  const dayLabel = (n: number) => `Day ${n} · ${shortDate(dayDate(b.event, n))}`;

  return (
    <div className="flex flex-col gap-10">
      <PageTitle eyebrow={seatLabel(b.seats, "programme")} title="Running order" right={<PrintButton label="Print it" />} />
      <Note lead={multiDay ? `${dayLabel(day)} of ${dayCount}. One day at a time.` : "A first draft. Move things until it feels right."}>
        {multiDay
          ? "This event runs over more than one day, so each day has its own order and this page shows one of them. A line belongs to the day beside it: change that and it moves to another day, and the other days keep theirs. Setup, the thing itself, pack down."
          : "Setup, the thing itself, pack down. A time, what happens, and who is on. I have put in a first draft for this kind of event. Move things until it feels right, then give everyone on it the same sheet with the same times. Changes save as you go."}
      </Note>

      {multiDay ? (
        <div className="flex flex-wrap items-center gap-2">
          {daysOf(dayCount).map((n) => (
            <Link
              key={n}
              href={`${base}/running-order?day=${n}`}
              className={`btn btn-sm ${n === day ? "btn-solid" : ""}`}
              aria-current={n === day ? "page" : undefined}
            >
              {dayLabel(n)}
            </Link>
          ))}
        </div>
      ) : null}

      <div className="grid md:grid-cols-12 gap-10">
        <div className="md:col-span-8 flex flex-col gap-8">
          {PHASES.map((ph) => {
            const phaseItems = items.filter((r) => r.phase === ph.key);
            return (
              <section key={ph.key} className="flex flex-col gap-2">
                <h2 className="display-md text-2xl">{ph.name}</h2>
                <div className="rule-top">
                  {phaseItems.length === 0 ? <p className="py-3 text-sm text-muted">Nothing here yet.</p> : null}
                  {phaseItems.map((r) => (
                    <AutoSaveForm
                      key={r.id}
                      action={saveRunningOrder.bind(null, id)}
                      className={`grid grid-cols-[80px_1fr] ${multiDay ? "sm:grid-cols-[80px_1fr_150px_150px_auto]" : "sm:grid-cols-[80px_1fr_160px_auto]"} gap-2 items-center py-2 border-b border-rule`}
                    >
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="phase" value={r.phase} />
                      <input name="time" type="time" className="field min-h-[44px] num" defaultValue={r.time} readOnly={b.readOnly} />
                      <input name="what" className="field min-h-[44px]" defaultValue={r.what} readOnly={b.readOnly} />
                      <select name="who" className="field min-h-[44px]" defaultValue={r.who} disabled={b.readOnly}>
                        {b.seats.filter((x) => x.mode !== "off").map((x) => (
                          <option key={x.key} value={x.key}>{seatLabel(b.seats, x.key)}</option>
                        ))}
                        {!b.seats.some((x) => x.key === r.who) && r.who ? <option value={r.who}>{r.who}</option> : null}
                      </select>
                      {multiDay ? (
                        <select name="day" className="field min-h-[44px]" defaultValue={String(dayOf(r, dayCount))} disabled={b.readOnly} aria-label="Which day this line is on">
                          {daysOf(dayCount).map((n) => (
                            <option key={n} value={n}>{dayLabel(n)}</option>
                          ))}
                        </select>
                      ) : null}
                      {!b.readOnly ? (
                        <div className="flex gap-1.5 col-span-2 sm:col-span-1 justify-end no-print">
                          <button className="btn btn-sm" type="submit" formAction={removeRunningOrder.bind(null, id, r.id)} aria-label="Remove">×</button>
                        </div>
                      ) : <span className="text-sm text-muted">{whoName(r.who)}</span>}
                    </AutoSaveForm>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
        <div className="md:col-span-4 no-print">
          {!b.readOnly ? (
            <form action={saveRunningOrder.bind(null, id)} className="card flex flex-col gap-3">
              <span className="eyebrow">Add a line{multiDay ? ` to ${dayLabel(day)}` : ""}</span>
              <input name="time" type="time" className="field" defaultValue="12:00" />
              <input name="what" className="field" placeholder="What happens" required />
              <select name="who" className="field" defaultValue="programme">
                {b.seats.filter((x) => x.mode !== "off").map((x) => (
                  <option key={x.key} value={x.key}>{seatLabel(b.seats, x.key)}</option>
                ))}
              </select>
              <select name="phase" className="field" defaultValue="main">
                {PHASES.map((p) => (
                  <option key={p.key} value={p.key}>{p.name}</option>
                ))}
              </select>
              {multiDay ? (
                <select name="day" className="field" defaultValue={String(day)} aria-label="Which day this line is on">
                  {daysOf(dayCount).map((n) => (
                    <option key={n} value={n}>{dayLabel(n)}</option>
                  ))}
                </select>
              ) : null}
              <button className="btn btn-solid" type="submit">Add</button>
            </form>
          ) : null}
        </div>
      </div>
    </div>
  );
}
