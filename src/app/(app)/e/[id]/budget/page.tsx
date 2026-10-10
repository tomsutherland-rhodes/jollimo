import type { Metadata } from "next";
import { Budget } from "@/components/planner/Budget";
import { EventTabs } from "@/components/planner/EventTabs";
import { isForOthers } from "@/lib/events";
import { travelPage } from "@/lib/planner/eventPage";
import { eventMetadata } from "@/lib/planner/meta";
import { saveBudget } from "../edit/actions";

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
  const { event, mod, trip } = await travelPage(id, "budget");

  const numbers = (
    <form action={saveBudget} className="pl-change-form">
      <input type="hidden" name="eventId" value={event.id} />

      <div className="pl-change-field">
        <label className="label" htmlFor="target">
          Target, each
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
      </div>

      <div className="pl-change-field">
        <label className="label" htmlFor="flights">
          Flights, each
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
      </div>

      <div className="pl-change-field">
        <label className="label" htmlFor="buffer">
          A day, for the small stuff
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
      </div>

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
          Compare each person against an even split
        </label>
        <p className="text-sm text-muted" style={{ marginTop: "0.4rem" }}>
          Off unless you turn it on. For the plans where even is the agreement — a house split
          between its residents — and nobody else.
        </p>
      </div>

      <button className="btn btn-accent" type="submit">
        Save these numbers
      </button>
    </form>
  );

  return (
    <>
      <EventTabs event={event} mod={mod} current="budget" />
      <Budget trip={trip} numbers={numbers} forOthers={isForOthers(event)} />
    </>
  );
}
