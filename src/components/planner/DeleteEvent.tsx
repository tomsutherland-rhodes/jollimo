import { deleteEvent } from "@/app/(app)/e/[id]/actions";

// Taking the whole event away, behind one deliberate press.
//
// It is a closed disclosure rather than a button on the page for the same reason the board's delete is
// a row you open: a destructive control that is always there is a control somebody hits while reaching
// for something else. What makes it safe is not a checkbox or a typed name — it is that the sentence
// above the button says, in the event's own name, exactly what goes and that it does not come back.
//
// Only the owner is offered this; the page decides that with ownsEvent(), and the action checks again,
// because a form can be posted by anybody who has seen it.

export function DeleteEvent({ eventId, name }: { eventId: string; name: string }) {
  return (
    <section className="pl-wrap" style={{ paddingTop: "1.2rem", paddingBottom: "4rem" }}>
      <details className="pl-change" data-delete-event>
        <summary className="text-sm text-muted">Delete this event</summary>

        <div
          className="mt-3"
          style={{
            border: "1px solid var(--color-rule)",
            borderLeft: "3px solid var(--color-late)",
            borderRadius: "0 12px 12px 0",
            padding: "0.9rem 1.1rem",
            maxWidth: "34rem",
          }}
        >
          <p className="text-ink-soft" style={{ marginTop: 0 }}>
            <strong>{name}</strong> goes, and with it the plan: every day, every block, the money, the
            packing list — and every link anybody was sent stops working.
          </p>
          <p className="text-sm text-muted mb-3">
            This cannot be undone, and nothing is kept. If you want the plan, print the itinerary first.
          </p>

          <form action={deleteEvent}>
            <input type="hidden" name="eventId" value={eventId} />
            <button className="btn text-late" type="submit" style={{ minHeight: 40 }}>
              Delete it for good
            </button>
          </form>
        </div>
      </details>
    </section>
  );
}
