import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventTabs } from "@/components/planner/EventTabs";
import { CURRENCIES } from "@/lib/currencies";
import { VALID_KINDS } from "@/lib/planner/validate";
import { ROWS, rowName } from "@/lib/planner/blocks";
import { openForEdit } from "@/lib/planner/edit";
import { eventMetadata } from "@/lib/planner/meta";
import { rosterFor } from "@/lib/planner/sets";
import { moduleFor } from "@/lib/modules";
import type { TripItem, TripParticipant } from "@/lib/planner/types";
import { addDay, addItem, addPerson, deleteDay, saveDay, saveDetails, saveRoster } from "./actions";

// The editor.
//
// One form per day, and one for the event itself. Nothing here has client-side state: adding a row,
// removing one, adding a day and deleting one are all submits, and the server re-renders. That is
// slower than an editor that patched in the browser and it is much harder to get into a state the
// plan is not actually in — which, for a document somebody is relying on, is the trade worth making.
//
// What it edits so far: the event's own name and dates, who is coming, and every day with everything
// on it. Money, packing, bookings and links are next, in the same shape.

const KINDS: TripItem["kind"][] = [...VALID_KINDS];

/** What a line's scope reads as, in the summary the row shows closed. */
function scopeLabel(set: TripItem["participants"], roster: TripParticipant[]): string {
  if (!set) return "For everyone";
  const count = set.participantIds.length;
  if (count === 0) return "For nobody, so it costs nothing";
  if (count === 1) {
    const one = roster.find((person) => person.id === set.participantIds[0]);
    return `For ${one?.name ?? "one person"} only`;
  }
  return `For ${count} of ${roster.length}`;
}

/**
 * Who one cost is for.
 *
 * Closed it says what the line means; opened it is a choice of everyone or some, and a box each.
 * There is no JavaScript in it, so it is part of the form it sits in like every other control here.
 *
 * "Everyone" is the absence of a set rather than a list of everybody, which is what sets.ts keeps
 * apart: a line with no set is live, so somebody added tomorrow is on it, and a list written today is
 * a snapshot that stays one.
 */
function ScopeFields({
  prefix,
  index,
  label,
  set,
  roster,
}: {
  prefix: "itemScope" | "lodgingScope";
  index: number;
  label: string;
  set: TripItem["participants"];
  roster: TripParticipant[];
}) {
  // A day posts one row of items, so an item's fields are addressed by position. A day has one room,
  // so lodging's are not.
  const idsName = prefix === "itemScope" ? `${prefix}-${index}` : prefix;
  const modeName = prefix === "itemScope" ? `${prefix}Mode-${index}` : `${prefix}Mode`;

  return (
    <details className="w-full">
      <summary className="text-sm text-muted" style={{ cursor: "pointer" }}>
        {scopeLabel(set, roster)}
      </summary>
      <div className="flex gap-3 flex-wrap items-center mt-2">
        <select
          className="field"
          style={{ minHeight: 40, width: "auto", flex: "0 0 auto" }}
          name={modeName}
          defaultValue={set ? "some" : "all"}
          aria-label={`${label}, who it is for`}
        >
          <option value="all">Everyone</option>
          <option value="some">Only some of us</option>
        </select>
        {roster.map((person) => (
          <label key={person.id} className="flex items-center gap-1 text-sm">
            <input
              type="checkbox"
              name={idsName}
              value={person.id}
              defaultChecked={set?.participantIds.includes(person.id) ?? false}
            />
            {person.name}
          </label>
        ))}
      </div>
    </details>
  );
}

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

  // Who the money is divided between. A pack that has never named anybody still has a roster: the
  // headcount it was written with, as anonymous slots. Saving this card is what turns one into the
  // other, which is why the event's own headcount field goes away once the list exists.
  const roster = rosterFor(pack);
  const planOwnsRoster = Array.isArray(pack.participants);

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
              {/* Once the plan has a roster, the list below is the count. Two places to say how many
                  people are coming is one place too many, and the list is the one the money uses. */}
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
                ? "Who is coming is the list below, and every shared cost is divided between it."
                : "Name the people who are coming below and the plan stops counting them."}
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

        {/* Who is on it.
            The plan's roster, not the People tab: the People tab is who may work on the event, and
            this is who the money is divided between. They are deliberately two lists — a treasurer
            works on events they are not coming to — and this is the one a shared cost divides by. */}
        <section className="card mb-10" id="who">
          <h2 className="display-md text-2xl mb-1">Who is coming</h2>
          <p className="text-sm text-muted mb-4">
            {roster.length === 0
              ? "Nobody yet. Add somebody, and every shared cost is divided between them."
              : `${roster.length} ${roster.length === 1 ? "person" : "people"}. A shared cost is divided between them, and a line can be for only some of them.`}
          </p>

          <form action={saveRoster} className="flex flex-col gap-3">
            <input type="hidden" name="eventId" value={event.id} />

            {roster.map((person, i) => (
              <div key={person.id} className="flex gap-2 flex-wrap items-center">
                <input type="hidden" name="participantId" value={person.id} />
                <input
                  className="field"
                  style={{ flex: "1 1 14rem" }}
                  name="participantName"
                  defaultValue={person.name}
                  placeholder={`Person ${i + 1}`}
                  aria-label={`Person ${i + 1}, name`}
                />
                <button
                  className="btn btn-sm"
                  type="submit"
                  name="removeParticipant"
                  value={i}
                  aria-label={`Take ${person.name} off the trip`}
                >
                  Remove
                </button>
              </div>
            ))}

            <div className="flex gap-3 flex-wrap items-center rule-top pt-4">
              <button className="btn" type="submit" formAction={addPerson}>
                Add somebody
              </button>
              <button className="btn btn-accent" type="submit">
                Save who is coming
              </button>
            </div>

            <p className="text-sm text-muted">
              Taking somebody off takes them out of every group and every line they were on, rather
              than leaving their name on a cost nobody is paying.
            </p>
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
                <ScopeFields
                  prefix="lodgingScope"
                  index={0}
                  label={`Day ${i + 1}, where you sleep`}
                  set={day.lodging?.participants}
                  roster={roster}
                />
                <input type="hidden" name="lodgingAllocation" value={day.lodging?.allocation ?? ""} />
              </div>

              <div className="rule-top pt-4">
                <div className="text-sm font-semibold mb-2">On the day</div>
                {(day.items ?? []).length === 0 ? (
                  <p className="text-sm text-muted mb-3">Nothing yet. Add the first thing below.</p>
                ) : null}

                {(day.items ?? []).map((it, j) => (
                  <div key={j} className="flex gap-2 flex-wrap items-start mb-2">
                    {/* The block's own identity, carried through the form so that renaming it or
                        repricing it does not make it a different block. */}
                    <input type="hidden" name="itemId" value={it.id ?? ""} />
                    <input
                      className="field"
                      style={{ minHeight: 40, width: "6rem", flex: "0 0 auto" }}
                      name="itemTime"
                      defaultValue={it.time ?? ""}
                      placeholder="09:00"
                      aria-label={`Day ${i + 1}, item ${j + 1}, time`}
                    />
                    <select
                      className="field"
                      style={{ minHeight: 40, width: "7rem", flex: "0 0 auto" }}
                      name="itemSlot"
                      defaultValue={it.slot ?? ""}
                      aria-label={`Day ${i + 1}, item ${j + 1}, which part of the day`}
                    >
                      {ROWS.map((row) => (
                        <option key={row ?? "anytime"} value={row ?? ""}>
                          {rowName(row)}
                        </option>
                      ))}
                    </select>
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
                    <ScopeFields
                      prefix="itemScope"
                      index={j}
                      label={`Day ${i + 1}, item ${j + 1}`}
                      set={it.participants}
                      roster={roster}
                    />
                    <input type="hidden" name="itemAllocation" value={it.allocation ?? ""} />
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
                  marked <strong>shared</strong> is paid once and divided between them, which is what a
                  room is. <strong>Anytime</strong> is a thing on the day with no time of its own.
                  Open <strong>who it is for</strong> to put a line on some of the trip only.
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
