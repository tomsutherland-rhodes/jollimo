import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventTabs } from "@/components/planner/EventTabs";
import { CURRENCIES } from "@/lib/currencies";
import { VALID_KINDS } from "@/lib/planner/validate";
import { openForEdit } from "@/lib/planner/edit";
import { eventMetadata } from "@/lib/planner/meta";
import { moduleFor } from "@/lib/modules";
import type { TripItem } from "@/lib/planner/types";
import { addDay, addItem, deleteDay, saveDay, saveDetails } from "./actions";

// The editor.
//
// One form per day, and one for the event itself. Nothing here has client-side state: adding a row,
// removing one, adding a day and deleting one are all submits, and the server re-renders. That is
// slower than an editor that patched in the browser and it is much harder to get into a state the
// plan is not actually in — which, for a document somebody is relying on, is the trade worth making.
//
// What it edits so far: the event's own name and dates, and every day with everything on it. Money,
// packing, bookings and links are next, in the same shape.

const KINDS: TripItem["kind"][] = [...VALID_KINDS];

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return eventMetadata(id, "edit");
}

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { event, pack } = await openForEdit(id);

  const mod = moduleFor(event.module);
  if (!mod) notFound();

  const days = pack.days ?? [];

  return (
    <>
      <EventTabs event={event} mod={mod} current="edit" />

      <div className="pl-wrap" style={{ paddingTop: "1.8rem", paddingBottom: "5rem" }}>
        <p className="eyebrow text-accent">Editing</p>
        <h1 className="display text-5xl md:text-6xl mb-6">The plan</h1>

        {/* The event's own fields. These are columns on the row, not part of the plan. */}
        <section className="card mb-10">
          <h2 className="display-md text-2xl mb-4">This event</h2>
          <form action={saveDetails} className="flex flex-col gap-4">
            <input type="hidden" name="eventId" value={event.id} />

            <div>
              <label className="label" htmlFor="name">
                Name
              </label>
              <input className="field" id="name" name="name" defaultValue={event.name} required />
            </div>

            <div className="flex gap-4 flex-wrap">
              <div className="flex-1 min-w-[11rem]">
                <label className="label" htmlFor="date">
                  First day
                </label>
                <input className="field" id="date" name="date" type="date" defaultValue={event.date} required />
              </div>
              <div className="flex-1 min-w-[11rem]">
                <label className="label" htmlFor="endDate">
                  Last day
                </label>
                <input className="field" id="endDate" name="endDate" type="date" defaultValue={event.endDate} />
              </div>
              <div className="flex-1 min-w-[8rem]">
                <label className="label" htmlFor="headcount">
                  How many people
                </label>
                <input
                  className="field"
                  id="headcount"
                  name="headcount"
                  type="number"
                  min="0"
                  defaultValue={event.headcount || ""}
                />
              </div>
            </div>

            <div className="flex gap-4 flex-wrap">
              <div className="flex-[2] min-w-[14rem]">
                <label className="label" htmlFor="place">
                  Where
                </label>
                <input className="field" id="place" name="place" defaultValue={event.place} placeholder="Optional" />
              </div>
              <div className="flex-1 min-w-[11rem]">
                <label className="label" htmlFor="currency">
                  Currency
                </label>
                <select className="field" id="currency" name="currency" defaultValue={event.currency}>
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <p className="text-sm text-muted">
              Every figure on this plan is in this currency. Changing it changes what the budget and
              the itinerary say, not the numbers themselves.
            </p>

            <div>
              <button className="btn btn-accent self-start" type="submit">
                Save this event
              </button>
            </div>
          </form>
        </section>

        <h2 className="display-md text-3xl mb-1">
          {days.length} {days.length === 1 ? "day" : "days"}
        </h2>
        <p className="text-muted mb-6">Everything on the trip is one of these.</p>

        {days.map((day, i) => (
          <section className="card mb-6" key={i} id={`day-${i + 1}`}>
            <form action={saveDay} className="flex flex-col gap-4">
              <input type="hidden" name="eventId" value={event.id} />
              <input type="hidden" name="day" value={i} />

              <div className="flex items-baseline gap-3 flex-wrap">
                <span className="pl-badge pl-badge-accent">Day {i + 1}</span>
                <span className="text-sm text-muted">
                  {days.length > 1 ? "Its own card on the itinerary page." : "The whole trip."}
                </span>
              </div>

              <div className="flex gap-4 flex-wrap">
                <div className="flex-[2] min-w-[14rem]">
                  <label className="label" htmlFor={`title-${i}`}>
                    What the day is
                  </label>
                  <input className="field" id={`title-${i}`} name="title" defaultValue={day.title} required />
                </div>
                <div className="flex-1 min-w-[10rem]">
                  <label className="label" htmlFor={`city-${i}`}>
                    Where it happens
                  </label>
                  <input className="field" id={`city-${i}`} name="city" defaultValue={day.city} required />
                </div>
              </div>

              <div>
                <label className="label" htmlFor={`note-${i}`}>
                  A note to whoever is reading it
                </label>
                <input
                  className="field"
                  id={`note-${i}`}
                  name="note"
                  defaultValue={day.note ?? ""}
                  placeholder="Optional. One line of advice, not a paragraph."
                />
              </div>

              <div className="flex gap-4 flex-wrap">
                <div className="flex-[2] min-w-[14rem]">
                  <label className="label" htmlFor={`lodging-${i}`}>
                    Where you sleep
                  </label>
                  <input
                    className="field"
                    id={`lodging-${i}`}
                    name="lodgingPlace"
                    defaultValue={day.lodging?.place ?? ""}
                    placeholder="Leave empty on a day you are not staying anywhere"
                  />
                </div>
                <div className="flex-1 min-w-[8rem]">
                  <label className="label" htmlFor={`lodgingcost-${i}`}>
                    A night, the room
                  </label>
                  <input
                    className="field"
                    id={`lodgingcost-${i}`}
                    name="lodgingCost"
                    type="number"
                    min="0"
                    defaultValue={day.lodging?.cost ?? ""}
                    placeholder="The whole room"
                  />
                </div>
                <div className="flex-1 min-w-[8rem]">
                  <label className="label" htmlFor={`lodgingbasis-${i}`}>
                    Who pays
                  </label>
                  <select
                    className="field"
                    id={`lodgingbasis-${i}`}
                    name="lodgingBasis"
                    // A line that already has a price keeps the meaning it was given: no basis means
                    // each, and this is not the place to change somebody's number behind their back.
                    // A line being filled in for the first time gets the answer that is usually right.
                    defaultValue={day.lodging?.basis ?? (day.lodging?.cost ? "each" : "once")}
                  >
                    <option value="once">shared</option>
                    <option value="each">each</option>
                  </select>
                </div>
              </div>

              <div className="rule-top pt-4">
                <div className="text-sm font-semibold mb-2">On the day</div>
                {(day.items ?? []).length === 0 ? (
                  <p className="text-sm text-muted mb-3">Nothing yet. Add the first thing below.</p>
                ) : null}

                {(day.items ?? []).map((it, j) => (
                  <div key={j} className="flex gap-2 flex-wrap items-start mb-2">
                    <input
                      className="field"
                      style={{ minHeight: 40, width: "6rem", flex: "0 0 auto" }}
                      name="itemTime"
                      defaultValue={it.time ?? ""}
                      placeholder="09:00"
                      aria-label={`Day ${i + 1}, item ${j + 1}, time`}
                    />
                    <input
                      className="field"
                      style={{ minHeight: 40, flex: "3 1 14rem" }}
                      name="itemLabel"
                      defaultValue={it.label}
                      placeholder="What it is"
                      aria-label={`Day ${i + 1}, item ${j + 1}, what it is`}
                    />
                    <input
                      className="field"
                      style={{ minHeight: 40, flex: "4 1 18rem" }}
                      name="itemDetail"
                      defaultValue={it.detail ?? ""}
                      placeholder="Where, and why it is worth it"
                      aria-label={`Day ${i + 1}, item ${j + 1}, detail`}
                    />
                    <input
                      className="field"
                      style={{ minHeight: 40, width: "6rem", flex: "0 0 auto" }}
                      name="itemCost"
                      type="number"
                      min="0"
                      step="0.01"
                      defaultValue={it.cost ? it.cost : ""}
                      placeholder="Cost"
                      aria-label={`Day ${i + 1}, item ${j + 1}, cost`}
                    />
                    <select
                      className="field"
                      style={{ minHeight: 40, width: "6.5rem", flex: "0 0 auto" }}
                      name="itemKind"
                      defaultValue={it.kind ?? "activity"}
                      aria-label={`Day ${i + 1}, item ${j + 1}, kind`}
                    >
                      {KINDS.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                    <select
                      className="field"
                      style={{ minHeight: 40, width: "6.5rem", flex: "0 0 auto" }}
                      name="itemBasis"
                      defaultValue={it.basis ?? "each"}
                      aria-label={`Day ${i + 1}, item ${j + 1}, who pays: each of us, or shared`}
                    >
                      <option value="each">each</option>
                      <option value="once">shared</option>
                    </select>
                    <button
                      className="btn btn-sm"
                      style={{ minHeight: 40 }}
                      type="submit"
                      name="removeItem"
                      value={j}
                      aria-label={`Remove item ${j + 1} from day ${i + 1}`}
                    >
                      Remove
                    </button>
                  </div>
                ))}

                <button className="btn btn-sm mt-2" style={{ minHeight: 40 }} type="submit" formAction={addItem}>
                  Add a thing to do
                </button>
              </div>

              <div className="flex gap-3 flex-wrap items-center rule-top pt-4">
                <button className="btn btn-accent" type="submit">
                  Save this day
                </button>
                <button className="btn" type="submit" formAction={deleteDay}>
                  Delete this day
                </button>
                <span className="text-sm text-muted ml-auto" style={{ maxWidth: "34rem" }}>
                  In {event.currency}. A cost marked <strong>each</strong> is paid by everybody; one
                  marked <strong>shared</strong> is paid once and divided between you, which is what a
                  room is. Leave one empty and it reads as free.
                </span>
              </div>
            </form>
          </section>
        ))}

        <form action={addDay} className="mb-10">
          <input type="hidden" name="eventId" value={event.id} />
          <button className="btn" type="submit">
            Add a day
          </button>
        </form>
      </div>
    </>
  );
}
