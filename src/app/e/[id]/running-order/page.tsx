import Link from "next/link";
import { loadEvent } from "@/lib/events";
import { seatLabel } from "@/lib/seats";
import { shortDate } from "@/lib/dates";
import { chosenDay, dayDate, dayOf, daysOf, itemsForSection, orderForDay, orderTitle, sectionsFor } from "@/lib/order";
import { type SeatKey } from "@/lib/types";
import { PageTitle, Note } from "@/components/ui";
import { PrintButton } from "@/components/PrintButton";
import { SaveBar } from "@/components/SaveBar";
import { addOrderSection, moveOrderSection, removeOrderSection, removeRunningOrder, saveOrderHeadings, saveRunningOrder } from "../actions";
import { AutoSaveForm } from "@/components/AutoSaveForm";

// The running order, for one day of the event.
//
// Most events are one day and this is the single list it always was. An event that runs over more than
// one day has a day of its own for each of them, because a show over three nights runs three orders:
// one set of doors, one set of speeches, one pack down, each night. The switcher is only there when
// there is more than one day to switch between.
//
// The list is divided into parts, and both the names of those parts and how many there are belong to
// the committee (see lib/order.ts). Jollimo's three are where every event starts, so an event nobody
// has touched reads exactly as it did.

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
  const sections = sectionsFor(b.event);
  const title = orderTitle(b.event);
  const canEdit = !b.readOnly && b.isOwner;
  // A new line usually happens during the event itself, so the middle part is where one starts.
  const middleSection = sections[Math.min(1, sections.length - 1)].key;
  // A line somebody typed a name into, rather than a role, is shown as it was typed.
  const whoName = (w: string) => (b.seats.some((s) => s.key === w) ? seatLabel(b.seats, w as SeatKey) : w);
  const dayLabel = (n: number) => `Day ${n} · ${shortDate(dayDate(b.event, n))}`;

  return (
    <div className="flex flex-col gap-10">
      <PageTitle eyebrow={seatLabel(b.seats, "programme")} title={title} right={<PrintButton label="Print it" />} />
      <Note lead={multiDay ? `${dayLabel(day)} of ${dayCount}. One day at a time.` : "A first draft. Move things until it feels right."}>
        {multiDay
          ? "This event runs over more than one day, so each day has its own order and this page shows one of them. A line belongs to the day beside it: change that and it moves to another day, and the other days keep theirs."
          : "A time, what happens, and who is on. I have put in a first draft for this kind of event. Move things until it feels right, then give everyone on it the same sheet with the same times. Changes save as you go."}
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

      {/* The words on this page belong to the committee. One form for the lot, saved once, with the
          fields living in the rows below and belonging to it by its id - the same shape the roles
          sheet uses. Each row's own buttons are separate forms, because a form cannot nest. */}
      {canEdit ? (
        <details className="card no-print">
          <summary className="cursor-pointer text-sm font-medium">What it is called, and how many parts it has</summary>
          <p className="mt-3 text-sm text-muted">
            Jollimo divides a day three ways: setting up, the thing itself, and packing down. That is
            wrong for a braai with nothing to pack down, and wrong for a show whose middle part is a
            different show each night. Call this what you call it, cut it into as many parts as your day
            needs, and say which parts guests see.
          </p>

          <form id="order-headings" action={saveOrderHeadings} className="mt-4 flex flex-col gap-3">
            <input type="hidden" name="event" value={id} />
            <label className="flex flex-col gap-1">
              <span className="eyebrow">What you call it</span>
              <input name="title" className="field sm:w-72" defaultValue={b.event.runningOrderName ?? ""} placeholder={title} maxLength={40} />
            </label>
          </form>

          <div className="mt-4 flex flex-col">
            <span className="eyebrow pb-2">The parts of the day, in order</span>
            {sections.map((s, i) => (
              <div key={s.key} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2 border-b border-rule">
                <input
                  form="order-headings"
                  name={`name-${s.key}`}
                  className="field w-44 sm:w-56"
                  defaultValue={s.name}
                  maxLength={40}
                  aria-label={`What you call part ${i + 1} of the day`}
                />
                <label className="flex items-center gap-2 text-xs text-muted">
                  <input form="order-headings" type="checkbox" name={`guests-${s.key}`} defaultChecked={s.guests} className="w-4 h-4" />
                  Guests see these
                </label>
                {sections.length > 1 ? (
                  <span className="ml-auto flex items-center gap-1">
                    <form action={moveOrderSection}>
                      <input type="hidden" name="event" value={id} />
                      <input type="hidden" name="key" value={s.key} />
                      <input type="hidden" name="dir" value="up" />
                      <button className="btn btn-sm" type="submit" disabled={i === 0} aria-label={`Move ${s.name} up`}>&uarr;</button>
                    </form>
                    <form action={moveOrderSection}>
                      <input type="hidden" name="event" value={id} />
                      <input type="hidden" name="key" value={s.key} />
                      <input type="hidden" name="dir" value="down" />
                      <button className="btn btn-sm" type="submit" disabled={i === sections.length - 1} aria-label={`Move ${s.name} down`}>&darr;</button>
                    </form>
                    <form action={removeOrderSection}>
                      <input type="hidden" name="event" value={id} />
                      <input type="hidden" name="key" value={s.key} />
                      <button className="btn btn-sm" type="submit" aria-label={`Remove ${s.name}`}>&times;</button>
                    </form>
                  </span>
                ) : null}
              </div>
            ))}
          </div>

          <form action={addOrderSection} className="mt-4 flex flex-wrap items-center gap-2">
            <input type="hidden" name="event" value={id} />
            <input name="name" className="field sm:w-56" placeholder="Another part of the day" maxLength={40} />
            <label className="flex items-center gap-2 text-xs text-muted">
              <input type="checkbox" name="guests" className="w-4 h-4" />
              Guests see these
            </label>
            <button className="btn btn-sm btn-solid" type="submit">Add a part</button>
          </form>

          <form action={saveOrderHeadings} className="mt-4">
            <input type="hidden" name="event" value={id} />
            <div className="flex flex-wrap items-center gap-3">
              <SaveBar />
              <span className="text-xs text-muted">Renaming a part leaves its lines where they are.</span>
            </div>
          </form>
        </details>
      ) : null}

      <div className="grid md:grid-cols-12 gap-10">
        <div className="md:col-span-8 flex flex-col gap-8">
          {sections.map((s) => {
            const sectionItems = itemsForSection(items, sections, s.key);
            return (
              <section key={s.key} className="flex flex-col gap-2">
                <h2 className="display-md text-2xl">{s.name}</h2>
                <div className="rule-top">
                  {sectionItems.length === 0 ? <p className="py-3 text-sm text-muted">Nothing here yet.</p> : null}
                  {sectionItems.map((r) => (
                    <AutoSaveForm
                      key={r.id}
                      action={saveRunningOrder.bind(null, id)}
                      className={`grid grid-cols-[80px_1fr] ${multiDay ? "sm:grid-cols-[80px_1fr_130px_130px_130px_auto]" : "sm:grid-cols-[80px_1fr_130px_150px_auto]"} gap-2 items-center py-2 border-b border-rule`}
                    >
                      <input type="hidden" name="id" value={r.id} />
                      <input name="time" type="time" className="field min-h-[44px] num" defaultValue={r.time} readOnly={b.readOnly} />
                      <input name="what" className="field min-h-[44px]" defaultValue={r.what} readOnly={b.readOnly} />
                      <select name="who" className="field min-h-[44px]" defaultValue={r.who} disabled={b.readOnly} aria-label="Who is on">
                        {b.seats.filter((x) => x.mode !== "off").map((x) => (
                          <option key={x.key} value={x.key}>{seatLabel(b.seats, x.key)}</option>
                        ))}
                        {!b.seats.some((x) => x.key === r.who) && r.who ? <option value={r.who}>{r.who}</option> : null}
                      </select>
                      {/* Which part of the day this line is in. A line is shown under one of them, so
                          choosing another moves it there as soon as the box changes. */}
                      <select name="phase" className="field min-h-[44px]" defaultValue={s.key} disabled={b.readOnly} aria-label="Which part of the day this is in">
                        {sections.map((x) => (
                          <option key={x.key} value={x.key}>{x.name}</option>
                        ))}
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
                          <button className="btn btn-sm" type="submit" formAction={removeRunningOrder.bind(null, id, r.id)} aria-label="Remove">&times;</button>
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
              <select name="phase" className="field" defaultValue={middleSection} aria-label="Which part of the day this is in">
                {sections.map((x) => (
                  <option key={x.key} value={x.key}>{x.name}</option>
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
