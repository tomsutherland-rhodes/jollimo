import type { Metadata } from "next";
import { Budget } from "@/components/planner/Budget";
import { EventTabs } from "@/components/planner/EventTabs";
import { isForOthers } from "@/lib/events";
import { breakEvenAt } from "@/lib/planner/budget";
import { modulePage } from "@/lib/planner/eventPage";
import { guestCounts, guestsOf } from "@/lib/planner/guests";
import { eventMetadata } from "@/lib/planner/meta";
import { handlingOn } from "@/lib/tickets";
import { saveBlock, saveBudget, saveDayFields } from "../edit/actions";

// The money, and the three numbers it is judged against.
//
// Setting them happens HERE rather than in the editor because this is the page that renders the
// verdict: a target nobody can set is a verdict that can never fire, which is what this page was
// until now — every event arrived from the template with a target of zero and no way to change it.

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return eventMetadata(id, "budget");
}

export default async function BudgetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { event, mod, trip } = await modulePage(id, "budget");

  const numbers = (
    <form action={saveBudget} className="pl-change-form">
      <input type="hidden" name="eventId" value={event.id} />

      <div className="pl-change-field">
        <label className="label" htmlFor="target">
          Spending target per person
        </label>
        <input
          className="field"
          id="target"
          name="target"
          type="number"
          min="0"
          step="0.01"
          defaultValue={trip.target || ""}
          placeholder="No target"
        />
        <p className="text-xs text-muted mt-1">Your spending goal for each person.</p>
      </div>

      <div className="pl-change-field">
        <label className="label" htmlFor="flights">
          Flight estimate per person
        </label>
        <input
          className="field"
          id="flights"
          name="flights"
          type="number"
          min="0"
          step="0.01"
          defaultValue={trip.flightsPerPerson || ""}
          placeholder="Nothing yet"
        />
        <p className="text-xs text-muted mt-1">Optional estimate for each person travelling.</p>
      </div>

      <div className="pl-change-field">
        <label className="label" htmlFor="buffer">
          Extra per person, per day
        </label>
        <input
          className="field"
          id="buffer"
          name="buffer"
          type="number"
          min="0"
          step="0.01"
          defaultValue={trip.bufferPerDay || ""}
          placeholder="Nothing yet"
        />
        <p className="text-xs text-muted mt-1">Optional extra for each person on every day.</p>
      </div>

      {/* ONLY WHERE SOMETHING CAN BE SOLD. A trip among friends is a cost being split, and a
          break-even on it would be a question nobody asked; a type that can sell gets the one figure a
          host with a price on the door actually needs. Left blank, no break-even is drawn. */}
      {mod?.sellable ? (
        <div className="pl-change-field">
          <label className="label" htmlFor="ticketPrice">
            Ticket price
          </label>
          <input
            className="field"
            id="ticketPrice"
            name="ticketPrice"
            type="number"
            min="0"
            step="0.01"
            defaultValue={trip.pack.budget?.pricePerPlace || ""}
            placeholder="Nothing — a split"
          />
        </div>
      ) : null}

      {/* The comparison against an even split. A hidden "off" under a box that adds "on", so an
          unticked box posts an answer rather than an absence — and the parse can tell "off" from
          "this form never asked". Off unless it is asked for: a split nobody agreed to is nobody's
          yardstick. */}
      <div className="pl-change-field" style={{ flexBasis: "100%" }}>
        <label className="pl-who-one" htmlFor="evenSplit" style={{ display: "inline-flex", gap: "0.5rem" }}>
          <input type="hidden" name="evenSplit" value="off" />
          <input
            type="checkbox"
            id="evenSplit"
            name="evenSplit"
            value="on"
            defaultChecked={trip.pack.budget?.evenSplit === true}
          />
          Compare each person with an even split
        </label>
        <p className="text-sm text-muted" style={{ marginTop: "0.4rem" }}>
          Optional. Use this if you expect everyone to pay the same amount.
        </p>
      </div>

      <button className="btn btn-accent" type="submit">
        Save these numbers
      </button>
    </form>
  );

  // EVERY LINE, ONE FORM EACH, AND IT LIVES UNDER ITS OWN DAY IN THE TABLE.
  //
  // The write is not a new one: a block's cost is saveBlock() and a night's is saveDayFields(), the same
  // two actions The Plan's own forms post to. This is a second HANDLE on the plan's lines rather than a
  // second ledger — and it is a form per line rather than one form for the lot for the reason the page
  // exists: you notice one figure at a time, and a page that made you re-post thirty numbers to change
  // one would be a page nobody used twice.
  //
  // WHERE it is matters as much as what it does. It used to be one disclosure four sections above the
  // numbers, which is not where anybody notices a wrong figure: the figure is in the table, so the
  // editor is a row in the table, under the day it changes. See DayTable.
  //
  // `back` is the budget page, so a save lands where the person was rather than throwing them onto the
  // plan to find their place again. That is the same `back` field the itinerary uses.
  const back = `/e/${event.id}/budget`;

  const money = (n: number | undefined) => (n ? String(n) : "");

  /** One entry per day, `undefined` for a day with nothing on it to price. */
  const linesByDay = trip.days.map((day, index) => {
    const items = day.items ?? [];
    if (!day.lodging && items.length === 0) return undefined;

    return (
      <div key={index} className="flex flex-col gap-2" data-budget-lines>
        {day.lodging ? (
                <form action={saveDayFields} className="flex gap-2 flex-wrap items-center">
                  <input type="hidden" name="eventId" value={event.id} />
                  <input type="hidden" name="day" value={index} />
                  <input type="hidden" name="back" value={back} />
                  {/* The place rides along untouched: an empty one would take the night off the day,
                      and this form is about the price of it. */}
                  <input type="hidden" name="lodgingPlace" value={day.lodging.place ?? ""} />
                  <span style={{ flex: "1 1 12rem", fontSize: "0.9rem" }}>
                    The night — {day.lodging.place || "where you sleep"}
                  </span>
                  <input
                    className="field"
                    style={{ width: "7rem", minHeight: 40 }}
                    name="lodgingCost"
                    type="number"
                    min="0"
                    step="0.01"
                    defaultValue={money(day.lodging.cost)}
                    placeholder="No price"
                    aria-label={`Day ${index + 1}, the night, what it costs`}
                  />
                  <select
                    className="field"
                    style={{ width: "8rem", minHeight: 40 }}
                    name="lodgingBasis"
                    defaultValue={day.lodging.basis ?? "once"}
                    aria-label={`Day ${index + 1}, the night, how it is paid`}
                  >
                    <option value="once">Shared</option>
                    <option value="each">Each</option>
                  </select>
                  <button className="btn btn-sm" type="submit" style={{ minHeight: 40 }}>
                    Save the night
                  </button>
                </form>
              ) : null}

              {items.map((item, i) => (
                <form
                  key={item.id ?? `day-${index}-item-${i}`}
                  action={saveBlock}
                  className="flex gap-2 flex-wrap items-center"
                >
                  <input type="hidden" name="eventId" value={event.id} />
                  <input type="hidden" name="day" value={index} />
                  <input type="hidden" name="fromIndex" value={i} />
                  <input type="hidden" name="blockId" value={item.id ?? ""} />
                  <input type="hidden" name="back" value={back} />
                  <span style={{ flex: "1 1 12rem", fontSize: "0.9rem" }}>{item.label || "An unnamed thing"}</span>
                  <input
                    className="field"
                    style={{ width: "7rem", minHeight: 40 }}
                    name="cost"
                    type="number"
                    min="0"
                    step="0.01"
                    defaultValue={money(item.cost)}
                    placeholder="No price"
                    aria-label={`${item.label || `Day ${index + 1} item ${i + 1}`}, what it costs`}
                  />
                  <select
                    className="field"
                    style={{ width: "8rem", minHeight: 40 }}
                    name="basis"
                    defaultValue={item.basis ?? "each"}
                    aria-label={`${item.label || `Day ${index + 1} item ${i + 1}`}, how it is paid`}
                  >
                    <option value="each">Each</option>
                    <option value="once">Shared</option>
                  </select>
                  <button className="btn btn-sm" type="submit" style={{ minHeight: 40 }}>
                    Save
                  </button>
                </form>
              ))}
      </div>
    );
  });

  const nothingToPrice = trip.days.every((day) => !day.lodging && (day.items ?? []).length === 0) ? (
    <p className="text-sm text-muted" style={{ margin: 0, padding: "0.6rem 0" }}>
      Nothing on the plan yet, so there is no line to price.
    </p>
  ) : null;

  // THE BREAK-EVEN, for the types that can sell. What the host keeps per place is the price less
  // Jollimo's cut when the organiser carries it — a break-even on the gross would be short by the fee.
  // Planned places are the guest list's heads when there is one (plus-ones are heads), otherwise the
  // party: the people the money is already divided between.
  const price = trip.pack.budget?.pricePerPlace ?? 0;
  const carriedByOrganiser = event.ticketed === true && event.passFeeOn !== true;
  const breakEven = breakEvenAt({
    cost: trip.totalGroup,
    price,
    takenPerPlace: carriedByOrganiser ? handlingOn(price) : 0,
    planned: guestCounts(guestsOf(trip.pack)).heads || trip.people,
  });

  return (
    <>
      <EventTabs event={event} mod={mod} current="budget" />
      <Budget
        trip={trip}
        numbers={numbers}
        linesByDay={linesByDay}
        linesNote={nothingToPrice}
        breakEven={breakEven}
        sellable={mod?.sellable === true}
        forOthers={isForOthers(event)}
      />
    </>
  );
}
