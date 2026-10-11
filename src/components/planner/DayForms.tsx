import { ROWS, rowName } from "@/lib/planner/blocks";
import { VALID_KINDS } from "@/lib/planner/validate";
import type { TripDay, TripItem, TripParticipant } from "@/lib/planner/types";
import { addItem, deleteDay, saveDay } from "@/app/(app)/e/[id]/edit/actions";

// A day, editable. The one implementation of it, used by the editor AND by the itinerary.
//
// It was the editor's alone until the itinerary could edit too. Lifting it here is not tidying for its
// own sake: two copies of "a day's fields" would be two lists of field names to keep in step with the
// action that reads them, and the action reads them by POSITION — the nth itemTime belongs to the nth
// itemLabel — so a form that forgets one field silently shifts every row after it. One copy, one place
// to add the next field.
//
// `back` is what makes that possible: the same form saves from two pages, and each says where the
// person should land afterwards. Without it, editing a day on the itinerary would throw you into the
// editor, which is exactly the sort of thing that makes a page feel like it is not really editable.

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

/**
 * One day's form: what the day is, where it happens, where you sleep, and everything on it.
 *
 * The caller supplies the frame — a card in the editor, a disclosure on the itinerary — and this is
 * the form inside it. `back` is where the save sends the person afterwards.
 */
export function DayForm({
  eventId,
  day,
  index,
  roster,
  currency,
  back,
  focus,
}: {
  eventId: string;
  day: TripDay;
  index: number;
  roster: TripParticipant[];
  currency: string;
  back?: string;
  /**
   * Put the cursor in the day's first field, and the browser scrolls it into view.
   *
   * This is how somebody lands back on the day they just saved. The address used to carry `#day-N` for
   * it, but a redirect to the page you are already on drops the fragment, and a focused field does the
   * same job with no JavaScript at all — which matters on the page whose whole point is that it works
   * without any.
   */
  focus?: boolean;
}) {
  const where = back && back.startsWith("/") ? back : "";

  return (
    <form action={saveDay} className="flex flex-col gap-4">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="day" value={index} />
      {where ? <input type="hidden" name="back" value={where} /> : null}

      <div className="flex gap-4 flex-wrap">
        <div className="flex-[2] min-w-[14rem]">
          <label className="label" htmlFor={`title-${index}`}>
            What the day is
          </label>
          <input
            className="field"
            id={`title-${index}`}
            name="title"
            defaultValue={day.title}
            required
            autoFocus={focus}
          />
        </div>
        <div className="flex-1 min-w-[10rem]">
          <label className="label" htmlFor={`city-${index}`}>
            Where it happens
          </label>
          <input className="field" id={`city-${index}`} name="city" defaultValue={day.city} required />
        </div>
      </div>

      <div>
        <label className="label" htmlFor={`note-${index}`}>
          A note to whoever is reading it
        </label>
        <input
          className="field"
          id={`note-${index}`}
          name="note"
          defaultValue={day.note ?? ""}
          placeholder="Optional. One line of advice, not a paragraph."
        />
      </div>

      <div className="flex gap-4 flex-wrap">
        <div className="flex-[2] min-w-[14rem]">
          <label className="label" htmlFor={`lodging-${index}`}>
            Where you sleep
          </label>
          <input
            className="field"
            id={`lodging-${index}`}
            name="lodgingPlace"
            defaultValue={day.lodging?.place ?? ""}
            placeholder="Leave empty on a day you are not staying anywhere"
          />
        </div>
        <div className="flex-1 min-w-[8rem]">
          <label className="label" htmlFor={`lodgingcost-${index}`}>
            A night, the room
          </label>
          <input
            className="field"
            id={`lodgingcost-${index}`}
            name="lodgingCost"
            type="number"
            min="0"
            defaultValue={day.lodging?.cost ?? ""}
            placeholder="The whole room"
          />
        </div>
        <div className="flex-1 min-w-[8rem]">
          <label className="label" htmlFor={`lodgingbasis-${index}`}>
            Who pays
          </label>
          <select
            className="field"
            id={`lodgingbasis-${index}`}
            name="lodgingBasis"
            // A line that already has a price keeps the meaning it was given: no basis means each, and
            // this is not the place to change somebody's number behind their back. A line being filled
            // in for the first time gets the answer that is usually right.
            defaultValue={day.lodging?.basis ?? (day.lodging?.cost ? "each" : "once")}
          >
            <option value="once">shared</option>
            <option value="each">each</option>
          </select>
        </div>
        <ScopeFields
          prefix="lodgingScope"
          index={0}
          label={`Day ${index + 1}, where you sleep`}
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
          <div key={it.id ?? j} className="flex gap-2 flex-wrap items-start mb-2">
            {/* The block's own identity, carried through the form so that renaming it or repricing it
                does not make it a different block. */}
            <input type="hidden" name="itemId" value={it.id ?? ""} />
            <input
              className="field"
              style={{ minHeight: 40, width: "6rem", flex: "0 0 auto" }}
              name="itemTime"
              defaultValue={it.time ?? ""}
              placeholder="09:00"
              aria-label={`Day ${index + 1}, item ${j + 1}, time`}
            />
            <select
              className="field"
              style={{ minHeight: 40, width: "7rem", flex: "0 0 auto" }}
              name="itemSlot"
              defaultValue={it.slot ?? ""}
              aria-label={`Day ${index + 1}, item ${j + 1}, which part of the day`}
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
              aria-label={`Day ${index + 1}, item ${j + 1}, what it is`}
            />
            <input
              className="field"
              style={{ minHeight: 40, flex: "4 1 18rem" }}
              name="itemDetail"
              defaultValue={it.detail ?? ""}
              placeholder="Where, and why it is worth it"
              aria-label={`Day ${index + 1}, item ${j + 1}, detail`}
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
              aria-label={`Day ${index + 1}, item ${j + 1}, cost`}
            />
            <select
              className="field"
              style={{ minHeight: 40, width: "6.5rem", flex: "0 0 auto" }}
              name="itemKind"
              defaultValue={it.kind ?? "activity"}
              aria-label={`Day ${index + 1}, item ${j + 1}, kind`}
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
              aria-label={`Day ${index + 1}, item ${j + 1}, who pays: each of us, or shared`}
            >
              <option value="each">each</option>
              <option value="once">shared</option>
            </select>
            <ScopeFields
              prefix="itemScope"
              index={j}
              label={`Day ${index + 1}, item ${j + 1}`}
              set={it.participants}
              roster={roster}
            />
            <input type="hidden" name="itemAllocation" value={it.allocation ?? ""} />
            {/* The row rides in the button's own name and value, which is how a Remove says WHICH row
                without a field that every submit would carry. It works because this button is a plain
                submit of the form it sits in: React replaces the `name` of a button that also carries
                a `formAction`, to encode which action to run, and the row would arrive unnamed and
                the press would do nothing. Adding a `formAction` here means giving the row a form of
                its own as well — people/page.tsx has that shape, and the reason written out. */}
            <button
              className="btn btn-sm"
              style={{ minHeight: 40 }}
              type="submit"
              name="removeItem"
              value={j}
              aria-label={`Remove item ${j + 1} from day ${index + 1}`}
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
          In {currency}. A cost marked <strong>each</strong> is paid by everybody; one marked{" "}
          <strong>shared</strong> is paid once and divided between them, which is what a room is.{" "}
          <strong>Anytime</strong> is a thing on the day with no time of its own. Open{" "}
          <strong>who it is for</strong> to put a line on some of the trip only.
        </span>
      </div>
    </form>
  );
}
