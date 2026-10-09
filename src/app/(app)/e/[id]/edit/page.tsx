import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DayForm } from "@/components/planner/DayForms";
import { EventTabs } from "@/components/planner/EventTabs";
import { CURRENCIES } from "@/lib/currencies";
import { openForEdit } from "@/lib/planner/edit";
import { eventMetadata } from "@/lib/planner/meta";
import { rosterFor } from "@/lib/planner/sets";
import { moduleFor } from "@/lib/modules";
import { addDay, saveDetails } from "./actions";

// The day editor.
//
// One form per day, and one for the event itself. Nothing here has client-side state: adding a row,
// removing one, adding a day and deleting one are all submits, and the server re-renders. That is
// slower than an editor that patched in the browser and it is much harder to get into a state the
// plan is not actually in — which, for a document somebody is relying on, is the trade worth making.
//
// The people moved to the People page, with everything else about people. What is left here is the
// plan's shapes: the event's own fields, and a form per day. The roster still matters to a day —
// a line can be for only some of the people coming — so it is read here and handed to DayForm,
// and edited where it lives.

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

  // Who the money is divided between, read for the day forms: a line can be for only some of them.
  const roster = rosterFor(pack);
  const planOwnsRoster = Array.isArray(pack.participants);

  return (
    <>
      <EventTabs event={event} mod={mod} current="edit" />

      <div className="pl-wrap" style={{ paddingTop: "1.8rem", paddingBottom: "5rem" }}>
        <p className="eyebrow text-accent">Editing</p>
        <h1 className="display text-5xl md:text-6xl mb-6">The days</h1>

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
              {/* Once the plan has a roster, the People page's list is the count. Two places to
                  say how many are coming is one too many, and the list is the one the money uses. */}
              {planOwnsRoster ? null : (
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
              )}
            </div>

            <p className="text-sm text-muted">
              {planOwnsRoster
                ? "Who is coming is the People page's list, and every shared cost is divided between it."
                : "Name the people who are coming on the People page and the plan stops counting them."}
            </p>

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
            <div className="flex items-baseline gap-3 flex-wrap mb-4">
              <span className="pl-badge pl-badge-accent">Day {i + 1}</span>
              <span className="text-sm text-muted">
                {days.length > 1 ? "Its own card on the itinerary page." : "The whole trip."}
              </span>
            </div>

            <DayForm eventId={event.id} day={day} index={i} roster={roster} currency={event.currency} />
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
