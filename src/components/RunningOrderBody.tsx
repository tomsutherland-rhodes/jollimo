import Link from "next/link";
import { Fragment } from "react";
import { type Bundle } from "@/lib/events";
import { seatLabel } from "@/lib/seats";
import { shortDate } from "@/lib/dates";
import { activityGoing, dayBanner, dayDate, dayOf, daysOf, goingLabel, itemsForSection, orderForDay, orderTitle, perHead, sectionsFor } from "@/lib/order";
import { type Currency, type Guest, type RunningOrderItem, type SeatKey } from "@/lib/types";
import { fmt } from "@/lib/money";
import { Note } from "@/components/ui";
import { PrintButton } from "@/components/PrintButton";
import { SaveBar } from "@/components/SaveBar";
import { Submit } from "@/components/Submit";
import { AutoSaveForm } from "@/components/AutoSaveForm";
import { cap, wordsFor } from "@/lib/words";
import { addOrderSection, moveActivity, moveOrderSection, removeOrderSection, removeRunningOrder, saveActivity, saveOrderHeadings, saveRunningOrder, setActivityGoing } from "@/app/e/[id]/actions";
import { ActivityBoard } from "@/components/ActivityBoard";

// The running order for one day of the event.
//
// This was a page of its own and is a panel inside the calendar now, which is where anything with a
// date on it lives: the order is the only part of the plan with a time on it, so it belongs beside the
// meetings and the deadlines rather than in a place of its own. The page that used to hold it answers
// with a redirect, so an old link still lands on this panel.
//
// Most events are one day and this is the single list it always was. An event that runs over more than
// one day has a day of its own for each of them, because a show over three nights runs three orders:
// one set of doors, one set of speeches, one pack down, each night. The switcher is only there when
// there is more than one day to switch between.
//
// The list is divided into parts, and both the names of those parts and how many there are belong to
// the committee (see lib/order.ts). Jollimo's three are where every event starts, so an event nobody
// has touched reads exactly as it did.

/** Where a day of this event lives on the calendar, with this panel open when you get there. */
export function orderHref(b: Bundle, day: number): string {
  return `/e/${b.event.id}/calendar?view=day&d=${dayDate(b.event, day)}&panel=order`;
}

/**
 * Everything an activity is besides its time and its four words: what it involves, where it is, whether
 * travellers choose it, what its breakaway budget is, and who said yes.
 *
 * Collapsed, so a list of twelve activities still reads as a list. Opened, it is the one place an
 * organiser needs: the cost goes in, and the money line behind it is made or changed by the same save.
 */
function ActivityDetails({ item, travellers, canEdit, id, currency, cost, shownDay }: { item: RunningOrderItem; travellers: Guest[]; canEdit: boolean; id: string; currency: Currency; cost: number | null; shownDay: number }) {
  const { people } = activityGoing(item, travellers);
  const each = perHead(cost, people);
  const note = item.note?.trim();
  const place = item.place?.trim();
  const summary = [
    item.signup ? goingLabel(item, travellers) : `everyone${people ? ` · ${people}` : ""}`,
    cost ? `${fmt(cost, currency)}${each ? ` · ${fmt(each, currency)} each` : ""}` : null,
    place ?? null,
  ].filter(Boolean).join(" · ");
  return (
    <details className="ml-2 no-print">
      <summary className="cursor-pointer py-1 text-xs text-muted">{summary}</summary>
      {canEdit ? (
        <form action={saveActivity} className="mt-2 mb-3 ml-2 flex flex-col gap-2">
          <input type="hidden" name="event" value={id} />
          <input type="hidden" name="activity" value={item.id} />
          {/* Which day the panel is on, so saving leaves you there rather than jumping to day one. */}
          <input type="hidden" name="day" value={shownDay} />
          <input name="note" className="field" defaultValue={note ?? ""} placeholder="What it involves" maxLength={300} />
          <input name="place" className="field sm:w-72" defaultValue={place ?? ""} placeholder="Where it happens" maxLength={80} />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <label className="flex items-center gap-2 text-xs text-muted">
              <input type="checkbox" name="signup" defaultChecked={Boolean(item.signup)} className="w-4 h-4" />
              Travellers choose this one
            </label>
            <label className="flex items-center gap-2 text-xs text-muted">
              Costs
              <input name="cost" className="field w-28 num" defaultValue={cost ? String(cost) : ""} placeholder="0" inputMode="decimal" />
            </label>
            <Submit className="btn btn-sm" busy="Saving&hellip;">Save</Submit>
          </div>
          {item.signup ? (
            <div className="flex flex-col gap-1 pt-1">
              <span className="eyebrow">Who is in · {people} so far</span>
              {travellers.length === 0 ? <span className="text-xs text-muted">Nobody on the list of who is coming yet.</span> : null}
              {travellers.filter((g) => g.coming !== false).map((g) => (
                <label key={g.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name={`going-${g.id}`} defaultChecked={(item.goingIds ?? []).includes(g.id)} className="w-4 h-4" />
                  {g.name}{g.partySize > 1 ? ` +${g.partySize - 1}` : ""}
                </label>
              ))}
              <span className="text-xs text-muted">They can tick themselves in from their own link too.</span>
            </div>
          ) : null}
        </form>
      ) : (
        <div className="mb-3 ml-2 flex flex-col gap-1 text-sm text-muted">
          {note ? <span>{note}</span> : null}
          {place ? <span>{place}</span> : null}
        </div>
      )}
    </details>
  );
}

export function RunningOrderBody({ b, day }: { b: Bundle; day: number }) {
  const id = b.event.id;
  const dayCount = b.dayCount;
  const multiDay = dayCount > 1;
  const items = orderForDay(b.runningOrder, day, dayCount);
  const sections = sectionsFor(b.event);
  // What this gathering calls the people who come, for the "who sees this part" wording. See lib/words.ts.
  const people = wordsFor(b.event.type);
  const title = orderTitle(b.event);
  const canEdit = !b.readOnly && b.isOwner;
  // Whether an optional activity can be saved at all: see the note beside the board. Only asked of a
  // real database, because local mode has no schema to be missing from and every row here is JSON.
  const onSupabase = Boolean(process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL);
  const optionalOff = onSupabase && b.runningOrder.length > 0 && !("signup" in b.runningOrder[0]);
  // A new line usually happens during the event itself, so the middle part is where one starts.
  const middleSection = sections[Math.min(1, sections.length - 1)].key;
  // A line somebody typed a name into, rather than a role, is shown as it was typed.
  const whoName = (w: string) => (b.seats.some((s) => s.key === w) ? seatLabel(b.seats, w as SeatKey) : w);
  const dayLabel = (n: number) => `Day ${n} · ${shortDate(dayDate(b.event, n))}`;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="eyebrow">{seatLabel(b.seats, "programme")}</span>
        <PrintButton label="Print it" />
      </div>

      <Note lead={multiDay ? `${dayBanner(b.event, day, dayCount)}. One day at a time.` : "A first draft. Move things until it feels right."}>
        {multiDay
          ? "This event runs over more than one day, so each day has its own order and this panel shows one of them. A line belongs to the day on it: move it and the other days keep theirs."
          : "A time, what happens, and who is on. I have put in a first draft for this kind of event. Move things until it feels right, then give everyone on it the same sheet with the same times. Changes save as you go."}
      </Note>

      {multiDay ? (
        <div className="flex flex-wrap items-center gap-2">
          {daysOf(dayCount).map((n) => (
            <Link
              key={n}
              href={orderHref(b, n)}
              className={`btn btn-sm ${n === day ? "btn-solid" : ""}`}
              aria-current={n === day ? "page" : undefined}
            >
              {dayLabel(n)}
            </Link>
          ))}
        </div>
      ) : null}

      {/* The words belong to the committee. One form for the lot, saved once, with the part names
          living in the rows below and belonging to it by its id - the same shape the roles sheet uses.
          It has to be one form, because SaveBar submits by id and two forms cannot share one. Each
          row's own buttons are separate forms, because a form cannot nest. */}
      {canEdit ? (
        <details className="card no-print">
          <summary className="cursor-pointer text-sm font-medium">What it is called, and how many parts it has</summary>
          <p className="mt-3 text-sm text-muted">
            Jollimo divides a day three ways: setting up, the thing itself, and packing down. That is
            wrong for a braai with nothing to pack down, and wrong for a show whose middle part is a
            different show each night. Call this what you call it, cut it into as many parts as your day
            needs, and say which parts {people.many} see.
          </p>

          <form id="order-headings" action={saveOrderHeadings} className="mt-4 flex flex-col gap-3">
            <input type="hidden" name="event" value={id} />
            <label className="flex flex-col gap-1">
              <span className="eyebrow">What you call it</span>
              <input name="title" className="field sm:w-72" defaultValue={b.event.runningOrderName ?? ""} placeholder={title} maxLength={40} />
            </label>
            <SaveBar formId="order-headings" kind="order" label="Save what it is called" />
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
                  {cap(people.many)} see these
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
              {cap(people.many)} see these
            </label>
            <Submit className="btn btn-sm btn-solid" busy="Adding&hellip;">Add a part</Submit>
          </form>

          <p className="mt-3 text-xs text-muted">Renaming a part leaves its lines where they are.</p>
        </details>
      ) : null}

      {/* The set as blocks on a calendar, for moving things around. The list below is still the way to
          change the words, and it works with no JavaScript at all; this is the pleasant way, not the
          required one. Open by default, because a calendar nobody opens is a calendar nobody has. */}
      {canEdit ? (
        <details className="card no-print" open>
          <summary className="cursor-pointer text-sm font-medium">The set as blocks</summary>
          <div className="mt-4">
            {/* Whether the columns an optional activity needs are there at all. On Supabase a column that
                exists comes back as null; one that does not exist is simply absent from the row - and
                local mode has no schema, so this only speaks when the store is Supabase. Saying it here
                rather than waiting for a failed gesture is the difference between a menu and a puzzle. */}
            {optionalOff ? (
              <p className="mb-3 rounded-lg border border-rule bg-shade px-3 py-2 text-xs text-late">
                Optional activities need a database change that has not been run yet: migration 0031. Until
                then a name can be dragged onto an activity and nothing will stick. Moving blocks works.
              </p>
            ) : null}
            <ActivityBoard
              eventId={id}
              days={daysOf(dayCount).map((n) => ({ day: n, label: dayCount > 1 ? `Day ${n} · ${shortDate(dayDate(b.event, n))}` : shortDate(dayDate(b.event, 1)) }))}
              travellers={b.guests.filter((g) => g.coming !== false).map((g) => ({ id: g.id, name: g.name }))}
              activities={b.runningOrder.map((r) => {
                const cost = b.money.find((l) => l.activityId === r.id)?.budget ?? null;
                return {
                  id: r.id,
                  day: dayOf(r, dayCount),
                  time: r.time,
                  what: r.what,
                  signup: Boolean(r.signup),
                  goingIds: r.goingIds ?? [],
                  place: r.place ?? null,
                  people: activityGoing(r, b.guests).people,
                  cost: cost ? fmt(cost, b.event.currency) : null,
                };
              })}
              move={moveActivity}
              setGoing={setActivityGoing}
            />
            <p className="mt-3 text-xs text-muted">
              What the optional parts add up to, and who owes what for them, is on{" "}
              <Link href={`/e/${id}/money`} className="underline">the money page</Link>.
            </p>
          </div>
        </details>
      ) : null}

      <div className="grid md:grid-cols-12 gap-10">
        <div className="md:col-span-8 flex flex-col gap-8">
          {sections.map((s) => {
            const sectionItems = itemsForSection(items, sections, s.key);
            return (
              <section key={s.key} className="flex flex-col gap-2">
                <h3 className="display-md text-2xl">{s.name}</h3>
                <div className="rule-top">
                  {sectionItems.length === 0 ? <p className="py-3 text-sm text-muted">Nothing here yet.</p> : null}
                  {sectionItems.map((r) => (
                    <Fragment key={r.id}>
                    <AutoSaveForm
                      action={saveRunningOrder.bind(null, id)}
                      className={`grid grid-cols-[120px_1fr] ${multiDay ? "sm:grid-cols-[120px_1fr_130px_130px_auto]" : "sm:grid-cols-[120px_1fr_130px_150px_auto]"} gap-2 items-center py-2 border-b border-rule`}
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
                      {!b.readOnly ? (
                        <div className="col-span-2 sm:col-span-1 flex items-center justify-end gap-1.5 no-print">
                          {/* Moving a line to another day is a small menu rather than a box on every
                              row, and picking a day submits this row's own form with that day on it, so
                              the move and any edit being made at the same time both land. */}
                          {multiDay ? (
                            <details className="relative">
                              <summary className="btn btn-sm cursor-pointer list-none whitespace-nowrap [&::-webkit-details-marker]:hidden">Move to&hellip;</summary>
                              <div className="card absolute right-0 top-full z-20 mt-1 flex flex-col gap-1 p-2">
                                {daysOf(dayCount).map((n) => (
                                  // No formAction here on purpose: Next rewrites the name of a button
                                  // that carries one to its own action reference, and the name is how
                                  // the day travels. AutoSaveForm sends a named button's pair by hand.
                                  <button key={n} type="submit" className="btn btn-sm justify-start whitespace-nowrap" name="day" value={n}>
                                    {dayLabel(n)}
                                  </button>
                                ))}
                              </div>
                            </details>
                          ) : null}
                          <button className="btn btn-sm" type="submit" formAction={removeRunningOrder.bind(null, id, r.id)} aria-label="Remove">&times;</button>
                        </div>
                      ) : <span className="text-sm text-muted">{whoName(r.who)}</span>}
                    </AutoSaveForm>
                    {/* An activity's own identity: what it involves, where, whether travellers choose
                        it, what it costs, and who is in. Outside the row's form, because a form cannot
                        nest - the same reason the part names belong to their own form above. */}
                    <ActivityDetails item={r} travellers={b.guests} canEdit={canEdit} id={id} currency={b.event.currency} cost={b.money.find((l) => l.activityId === r.id)?.budget ?? null} shownDay={day} />
                    </Fragment>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
        <div className="md:col-span-4 no-print">
          {!b.readOnly ? (
            // The key is the number of lines, so a successful add remounts this form and it comes back
            // empty. Without it the words stay in the box after the page comes back - the action ends
            // in a redirect, so React never gets the chance to reset the form itself - and the next
            // press adds the same line twice.
            <form key={`add-line-${b.runningOrder.length}`} action={saveRunningOrder.bind(null, id)} className="card flex flex-col gap-3">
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
              {/* No day to choose: a new line belongs to the day being looked at. */}
              {multiDay ? <input type="hidden" name="day" value={day} /> : null}
              <Submit className="btn btn-solid" busy="Adding&hellip;">Add</Submit>
            </form>
          ) : null}
        </div>
      </div>
    </div>
  );
}
