import type { Metadata } from "next";
import { EventTabs } from "@/components/planner/EventTabs";
import { KeepScroll } from "@/components/planner/KeepScroll";
import { BoardCanvas, DraggableBlock, DraggablePerson, DroppableRow } from "@/components/planner/board-drag";
import { PageHero, Section } from "@/components/planner/shell";
import { openForEdit, undoPointOf } from "@/lib/planner/edit";
import { ROWS, blockSlot, blocksIn, isUnowned, poolOf, rowName, slotForTime } from "@/lib/planner/blocks";
import { answerFeed, isSettled, openQuestions, settlement } from "@/lib/planner/answers";
import { tripFor } from "@/lib/planner/fromEvent";
import { eventMetadata } from "@/lib/planner/meta";
import { itemCost } from "@/lib/planner/money";
import { computeBudget, perPersonSpread } from "@/lib/planner/budget";
import { roleList } from "@/lib/planner/roles";
import { rosterFor, scopeFor } from "@/lib/planner/sets";
import { eventPath, moduleFor } from "@/lib/modules";
import { CURRENCIES } from "@/lib/currencies";
import { VALID_KINDS } from "@/lib/planner/validate";
import type { Trip, TripDay, TripItem, TripParticipant } from "@/lib/planner/types";
import {
  addBlock,
  addDay,
  deleteDay,
  forgetBlock,
  moveBlock,
  saveBlock,
  saveDetails,
  saveDayFields,
  setBlockOwner,
  setBlockScope,
  setBlockTime,
  undoPlan,
} from "../edit/actions";

/** A block's kind is optional in the engine, so the four names are the four that exist. */
type Kind = (typeof VALID_KINDS)[number];

const KINDS: Kind[] = [...VALID_KINDS];

/**
 * What a kind is called in words.
 *
 * The four values are the engine's, and they are right there — but "transport" and "rest" are the words
 * of somebody who wrote the engine, and this form is for somebody arranging a weekend. The select asks a
 * question a person can answer, and stores the engine's word underneath.
 */
const KIND_WORDS: Record<Kind, string> = {
  activity: "Something to do",
  food: "Food or drink",
  transport: "Getting there",
  rest: "A rest",
};

// the plan: the heartbeat of the event.
//
// Days across, rows down — Anytime, Morning, Afternoon, Evening — and nothing off to the side.
// A block is a thing in its own right: it has an id, it keeps its cost and
// the people it is for wherever it goes, and moving it is one operation with one implementation
// (lib/planner/blocks.ts) whichever gesture asks for it.
//
// What this page is NOT is the only way to do anything. Every move it offers is a form, so it works
// with no JavaScript, on a keyboard, and with a single pointer — which is WCAG 2.5.7's requirement
// and also the thing that made this page testable. The drag that will sit on top of it is a shortcut
// over these forms, not a replacement for them.
//
// Nothing here does arithmetic. A block costs what money.ts says it costs, in the day it is on. A
// block with no day is in no total, and its card says so rather than leaving
// somebody to wonder.

/** The times a plan is likely to want, every half hour from six in the morning to midnight. Half-hour steps
    because a plan is a sketch: a 09:17 on a holiday itinerary is a number nobody meant, and a list with
    ninety-six entries in it is a worse picker than one with thirty-eight. */
const TIME_CHOICES: string[] = Array.from({ length: 37 }, (_, i) => {
  const minutes = 6 * 60 + i * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
});

const ERRORS: Record<string, string> = {
  "no-block":
    "That block is not where this page thought it was, so nothing was moved. Somebody may have moved it, or the page may be out of date.",
  "no-day": "That day is not on this event any more, so nothing was moved.",
  // The one a person reaches by pressing a button that was drawn on a stale page, or by pressing undo
  // twice on a plan whose second change was never made. Nothing to put back is a fact, not a failure.
  "nothing-to-undo": "There is nothing to undo yet. This plan has not been changed since it was made.",
};
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return eventMetadata(id, "board");
}

export default async function BoardPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ err?: string; open?: string }>;
}) {
  const { id } = await params;
  const { err, open } = await searchParams;

  const { event, pack, row } = await openForEdit(id);
  const mod = moduleFor(event.module);
  // Whether there is a way back, asked of the row rather than of the plan: the undo point is what the
  // last write kept, and undoPointOf() is the same read the undo action makes, so the button is drawn
  // exactly when pressing it would do something.
  const undo = undoPointOf(row) !== null;
  // The stored plan is what the forms address by position; the trip is where the money and the dates
  // come from. They are the same days — packFor() folds the event's own name and dates over the plan
  // — so a block's position means the same thing to both.
  const trip = tripFor(event);
  const scope = scopeFor(pack);
  // What the party actually pays, as a range — see the note on the hero below.
  const spread = perPersonSpread(computeBudget(trip).byParticipant);
  const days = pack.days ?? [];
  const pool = poolOf(pack);
  // The names that can be put on a block. Only a plan that names its people has any: a pack carrying a
  // headcount has anonymous slots, and offering to drag "Person 3" onto something would be the app
  // showing its working.
  const roster = Array.isArray(pack.participants) ? rosterFor(pack) : [];

  // THE NUMBER THAT ONLY GOES DOWN, and the receipts for it going down. Counted in (block, person) pairs
  // rather than blocks: three people on a boat nobody has answered is three answers to go, because three
  // people each have something to do about it. See lib/planner/answers.ts — the roster nudge and the daily
  // digest read the same functions, so the three surfaces cannot disagree about what is outstanding.
  const leftToDecide = openQuestions(trip);
  const feed = answerFeed(trip, 5);
  const settledNow = isSettled(trip);
  const settlementOf = settlement(trip);

  // The other gap the plan should not be quiet about: things nobody has taken on. An ownerless activity
  // is the one that does not happen, and it costs nothing to say so — which is why it is a count here
  // and a name on the card rather than a badge on all twenty-nine of them.
  // isUnowned() rather than `!item.owner`: the same rule the calendar's lists use, in one place, and it
  // is the function that also knows a night's lodging is never "nobody has taken this on".
  const unowned = days.flatMap((day) => day.items ?? []).filter((item) => isUnowned(item)).length;

  // Who is on what, as names rather than ids. Only the areas somebody is actually on: a gap in an area
  // is said in full on the People page, and repeating thirteen of them here would be a wall of nobody
  // in the middle of the page people work in. What this is for is the other half of naming somebody —
  // everybody can see who to ask.
  const onWhat = roleList(pack, roster)
    .filter((held) => held.person)
    .map((held) => ({ role: held.role, name: held.person!.name }));

  return (
    <>
      <EventTabs event={event} mod={mod} current="board" />

      <PageHero
        eyebrow="This event"
        title="Plan"
        lede={
          <>
            Everything here is a block. Move one to another day or another part of the day, or
            move it to another day, or take it off.{" "}
            {/* THE RANGE, because there is no group account and no single "each". The old figure was the
                bill of a hypothetical person who is on absolutely everything, which is nobody: Tom pays
                the train, Nikki does not, and a number between them that claims to be both is wrong for
                each. */}
            {spread.even
              ? `${trip.money(spread.low)} each`
              : `${trip.money(spread.low)}–${trip.money(spread.high)} each`}{" "}
            so far, across {trip.totalDays} {trip.totalDays === 1 ? "day" : "days"}.
          </>
        }
      />

      <div className="pl-wrap" style={{ paddingTop: "0.9rem", paddingBottom: "2rem" }}>
        {err ? (
          <div className="pl-note pl-note-warn" role="alert" style={{ marginBottom: "1.4rem" }}>
            <p>{ERRORS[err] ?? "That did not go through. Nothing was changed."}</p>
          </div>
        ) : null}

        {/* The artifact this page produces, the number of questions it is still waiting on, and a receipt
            for every answer that has come in. The itinerary is readable whenever — nothing here collects an
            agreement first — so the link is simply there, and what is said beside it is information rather
            than a gate. */}
        <div className="card pl-tally" style={{ marginBottom: "1.4rem" }} data-tally>
          <div className="flex gap-3 flex-wrap items-center">
            {/* THE NUMBER THAT ONLY GOES DOWN. Every press on a person's link takes one off it, which is the
                one thing here that rewards chasing — and it is a fact rather than a score, because it counts
                the questions the plan is actually waiting on: three people on a boat nobody answered is
                three, not one. */}
            <div className="pl-tally-count">
              <b data-left-to-decide>{leftToDecide}</b>
              <span>{leftToDecide === 1 ? "answer to go" : "answers to go"}</span>
            </div>

            <a className="btn btn-accent" href={eventPath(event.id, "itinerary")}>
              Open the itinerary
            </a>

            {unowned ? (
              <p className="text-sm text-muted" style={{ flex: "1 1 18rem", margin: 0 }}>
                {unowned} {unowned === 1 ? "thing has" : "things have"} nobody looking after{" "}
                {unowned === 1 ? "it" : "them"} yet.
              </p>
            ) : null}
          </div>

          {/* WHAT JUST HAPPENED. An answer lands in the database and, until this existed, nobody was told:
              the organiser had to go looking to find out that Sage had said no to the boat. A receipt for
              every press is the reward for chasing, and the money moving is what makes it a receipt. */}
          {feed.length ? (
            <ul className="pl-feed" data-answer-feed>
              {feed.map((entry: { blockId: string; personId: string; personName: string; in: boolean; by: "self" | "proxy"; blockLabel: string; day: number; share: number }) => (
                <li key={`${entry.blockId}-${entry.personId}`} data-answer={entry.personId}>
                  <span className={entry.in ? "pl-feed-yes" : "pl-feed-no"}>
                    {entry.personName} {entry.in ? "is in" : "is out"}
                  </span>{" "}
                  <span className="pl-feed-what">
                    {entry.blockLabel}
                    {entry.day ? `, day ${entry.day}` : ""}
                  </span>
                  {entry.share ? (
                    <span className="pl-feed-money">
                      {entry.in ? ` · ${trip.money(entry.share)} each` : ` · ${trip.money(entry.share)} back each`}
                    </span>
                  ) : null}
                  {entry.by === "proxy" ? <span className="pl-feed-by"> · answered for them</span> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted" style={{ margin: "0.6rem 0 0" }} data-feed-empty>
              Nothing answered yet. A person&rsquo;s own link is on their row on People — send it, and their
              answer lands here.
            </p>
          )}

          {/* THE FINISH LINE. A plan with no questions left is the thing that gets printed, so it says so
              once and stops asking: a completion state, not a badge. */}
          {settledNow ? (
            <p className="pl-settled" data-settled>
              Everything is decided. {settlementOf.things}{" "}
              {settlementOf.things === 1 ? "thing" : "things"}, {settlementOf.people}{" "}
              {settlementOf.people === 1 ? "person" : "people"}
              {settlementOf.low
                ? `, ${trip.money(settlementOf.low)}${
                    settlementOf.high !== settlementOf.low ? `–${trip.money(settlementOf.high)}` : ""
                  } each`
                : ""}
              .
            </p>
          ) : null}

          {/* The way back, and it is here because this card is where the plan's own facts live rather
              than because undo is a product of the itinerary: every change anybody makes to the plan —
              theirs, a person answering a press link, the budget, the roster — left one of these
              behind, and one press puts the last of them back. Drawn only when there is something to
              put back, so nobody presses a button that can do nothing. */}
          {/* THE EVENT ITSELF. Its name, its dates, where it is and the money it is counted in are the
              event's own columns rather than the plan's, and they were the one thing this page could not
              reach — they lived on the Days page, which no longer exists. The length of the trip IS the
              number of days, so saving the dates re-fits the plan (fitDays): one fact, told twice, and
              the save is what keeps the two saying the same thing. */}
          <details className="rule-top mt-4 pt-4" data-event-form>
            <summary className="text-sm text-muted" style={{ cursor: "pointer" }}>
              This event — its name, its dates, the money it is counted in
            </summary>
            <form action={saveDetails} className="flex flex-col gap-4 mt-3">
              <input type="hidden" name="eventId" value={event.id} />
              <div>
                <label className="label" htmlFor="event-name">
                  Name
                </label>
                <input className="field" id="event-name" name="name" defaultValue={event.name} required />
              </div>
              <div className="flex gap-4 flex-wrap">
                <div className="flex-1 min-w-[11rem]">
                  <label className="label" htmlFor="event-date">
                    First day
                  </label>
                  <input className="field" id="event-date" name="date" type="date" defaultValue={event.date} required />
                </div>
                <div className="flex-1 min-w-[11rem]">
                  <label className="label" htmlFor="event-end">
                    Last day
                  </label>
                  <input className="field" id="event-end" name="endDate" type="date" defaultValue={event.endDate} />
                </div>
              </div>
              <div className="flex gap-4 flex-wrap">
                <div className="flex-[2] min-w-[12rem]">
                  <label className="label" htmlFor="event-place">
                    Where
                  </label>
                  <input className="field" id="event-place" name="place" defaultValue={event.place} placeholder="Optional" />
                </div>
                <div className="flex-1 min-w-[9rem]">
                  <label className="label" htmlFor="event-currency">
                    Money in
                  </label>
                  <select className="field" id="event-currency" name="currency" defaultValue={event.currency}>
                    {CURRENCIES.map((one) => (
                      <option key={one.code} value={one.code}>
                        {one.code} — {one.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex gap-3 items-center flex-wrap">
                <button className="btn btn-sm btn-accent" type="submit" style={{ minHeight: 40 }}>
                  Save the event
                </button>
                <p className="text-sm text-muted" style={{ flex: "1 1 18rem", margin: 0 }}>
                  How many people are coming is the People page&rsquo;s list, and the money divides
                  between it. Changing the dates changes how many days the plan has.
                </p>
              </div>
            </form>
          </details>

          {undo ? (
            <form
              action={undoPlan}
              className="flex gap-3 flex-wrap items-center rule-top mt-4 pt-4"
            >
              <input type="hidden" name="eventId" value={event.id} />
              <button className="btn btn-sm" type="submit" style={{ minHeight: 40 }}>
                Undo the last change
              </button>
              <p className="text-sm text-muted" style={{ flex: "1 1 22rem", margin: 0 }}>
                the plan goes back to how it was before the last change. Press it again and the change
                comes back.
              </p>
            </form>
          ) : null}

          {/* WHO IS ON WHAT. The whole point of putting somebody's name against an area is that
              everybody can see who to ask, and this is where everybody already is — so the areas
              somebody has taken are named here, and the ones nobody has are said in full on the
              People page rather than as thirteen lines of nobody in the middle of the board. */}
          {onWhat.length ? (
            <div className="rule-top mt-4 pt-4" data-roles>
              <p className="text-sm text-muted" style={{ margin: "0 0 0.5rem" }}>
                Who&rsquo;s on what
              </p>
              <ul className="flex gap-2 flex-wrap" style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {onWhat.map((held) => (
                  <li key={held.role} className="flex items-baseline gap-2" data-role={held.role}>
                    <span className="pl-badge pl-badge-accent">{held.name}</span>
                    <span className="text-sm">{held.role}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <Section
          title="Arrange it"
          desc="Drag a block by its grip, or open Move to on any block and say where it should go. The menu, the grip and the form beside it all do the same thing, so this works on a phone, on a keyboard, and with the scripts off."
        >          <KeepScroll />
          <BoardCanvas eventId={event.id}>
            {roster.length ? (
              <div className="pl-people">
                <span className="pl-people-label">Who is coming</span>
                {roster.map((person) => (
                  <DraggablePerson key={person.id} id={person.id} name={person.name} />
                ))}
                <span className="text-sm text-muted">
                  Drag a name onto a block to put them on it. The block&rsquo;s own form does the rest.
                </span>
              </div>
            ) : null}

            <div className="pl-board">
              {days.map((day, i) => (
                <DayColumn
                  key={i}
                  trip={trip}
                  day={day}
                  index={i}
                  scope={scope}
                  days={days}
                  roster={roster}
                  eventId={event.id}
                  openId={open}
                />
              ))}
              <div className="pl-board-col is-add">
                <form action={addDay} data-jump>
                  <input type="hidden" name="eventId" value={event.id} />
                  <button className="btn btn-sm" type="submit" style={{ minHeight: 44 }}>
                    ＋ Another day
                  </button>
                </form>
                <p className="text-sm text-muted" style={{ margin: "0.75rem 0 0" }}>
                  A new day arrives empty, and the event&rsquo;s last day moves out to meet it.
                </p>
              </div>
            </div>

            {/* NOTHING IS LEFT IN THE TRAY ANY MORE — it was a second place to put things, its add form
                duplicated "Add a plan", and "take it off the plan" now removes the block outright. This
                is the way out for a plan written while the tray existed: those blocks are on no day, so
                nothing counts them, and they are listed here until somebody puts one on a day or lets it
                go. It disappears the moment there are none. */}
            {pool.length ? (
              <div className="pl-board-col is-orphans" data-not-on-a-day style={{ marginTop: "1rem" }}>
                <div className="pl-board-head">
                  <h3>Not on a day</h3>
                  <p className="text-sm text-muted">
                    {pool.length === 1 ? "One leftover idea" : `${pool.length} leftover ideas`}, counted in
                    nothing. Put one on a day, or let it go.
                  </p>
                </div>

                {pool.map((block, index) => (
                  // data-block, which the draggable wrapper normally supplies: a leftover is not
                  // draggable — there is no row to drag it onto — but everything that addresses a block
                  // (a test, a screenshot, a person reading the page source) expects the name on it.
                  <div key={block.id ?? `pool-${index}`} data-block={block.label}>
                    <BlockCard
                      trip={trip}
                      block={block}
                      from={{ day: "pool", index }}
                      days={days}
                      scope={scope}
                      roster={roster}
                      eventId={event.id}
                    />
                  </div>
                ))}
              </div>
            ) : null}
          </BoardCanvas>
        </Section>

        <p className="text-sm text-muted" style={{ maxWidth: "44rem" }}>
          Everything about the plan is here and here alone: the days&rsquo; own words, what a block costs,
          who it is for, who is looking after it, and where it sits. Nothing about this plan lives on
          another page, and every control is a form — so it works on a phone, on a keyboard, and with
          the scripts off.
        </p>
      </div>
    </>
  );
}

function DayColumn({
  trip,
  day,
  index,
  scope,
  days,
  roster,
  eventId,
  openId,
}: {
  trip: Trip;
  day: TripDay;
  index: number;
  scope: ReturnType<typeof scopeFor>;
  days: TripDay[];
  roster: TripParticipant[];
  eventId: string;
  openId?: string;
}) {
  const items = day.items ?? [];

  return (
    <div className="pl-board-col" id={`day-${index + 1}`}>
      <div className="pl-board-head">
        <h3>
          Day {index + 1}
          {day.city ? <span className="text-muted"> · {day.city}</span> : null}
        </h3>
        <p className="pl-day-date">
          {trip.fmt(trip.dateForDay(index + 1), "medium")}
          {day.title ? ` · ${day.title}` : ""}
        </p>
        <p className="text-sm text-muted">
          {items.length === 0
            ? "Nothing on it yet."
            : `${trip.money(trip.dayTotal(day))} each for the day`}
        </p>

        {/* THE DAY'S OWN WORDS, on the page that holds the day. These were the Days page's, and a day
            whose title you had to go somewhere else to change was the exact "two doors to one object"
            this merge is about. A form of its own: saveDayFields() writes the day and puts its blocks
            back as they were, so saving the words can never cost somebody a line of the plan. */}
        <details className="pl-day-edit" data-day-edit={index}>
          <summary className="text-sm text-muted" style={{ cursor: "pointer" }}>
            The day&rsquo;s own words
          </summary>
          <form action={saveDayFields} className="flex flex-col gap-3 mt-3">
            <input type="hidden" name="eventId" value={eventId} />
            <input type="hidden" name="day" value={index} />
            <div>
              <label className="label" htmlFor={`title-${index}`}>
                What the day is
              </label>
              <input
                className="field"
                id={`title-${index}`}
                name="title"
                defaultValue={day.title}
                maxLength={120}
              />
            </div>
            <div>
              <label className="label" htmlFor={`city-${index}`}>
                Where it happens
              </label>
              <input className="field" id={`city-${index}`} name="city" defaultValue={day.city} required />
            </div>
            <div>
              <label className="label" htmlFor={`note-${index}`}>
                A note for the day
              </label>
              <textarea
                className="field"
                id={`note-${index}`}
                name="note"
                defaultValue={day.note ?? ""}
                rows={2}
                maxLength={600}
                placeholder="Optional"
              />
            </div>
            <div className="flex gap-3 flex-wrap">
              <div className="flex-[2] min-w-[9rem]">
                <label className="label" htmlFor={`lodging-${index}`}>
                  Where you sleep
                </label>
                <input
                  className="field"
                  id={`lodging-${index}`}
                  name="lodgingPlace"
                  defaultValue={day.lodging?.place ?? ""}
                  placeholder="Optional"
                />
              </div>
              <div className="flex-1 min-w-[6rem]">
                <label className="label" htmlFor={`lodgingcost-${index}`}>
                  A night costs
                </label>
                <input
                  className="field"
                  id={`lodgingcost-${index}`}
                  name="lodgingCost"
                  type="number"
                  min="0"
                  step="0.01"
                  defaultValue={day.lodging?.cost || ""}
                />
              </div>
              <div className="flex-1 min-w-[7rem]">
                <label className="label" htmlFor={`lodgingbasis-${index}`}>
                  Paid
                </label>
                <select
                  className="field"
                  id={`lodgingbasis-${index}`}
                  name="lodgingBasis"
                  defaultValue={day.lodging?.basis ?? "once"}
                >
                  <option value="once">Once, shared</option>
                  <option value="each">By each</option>
                </select>
              </div>
            </div>
            <button className="btn btn-sm btn-accent" type="submit" style={{ minHeight: 40 }}>
              Save the day
            </button>
          </form>

          <form action={deleteDay} className="mt-2">
            <input type="hidden" name="eventId" value={eventId} />
            <input type="hidden" name="day" value={index} />
            <button className="btn btn-sm" type="submit" style={{ minHeight: 40 }}>
              Take day {index + 1} off
            </button>
          </form>
        </details>
      </div>

      <div className="pl-board-rows" data-day-plan>
        {ROWS.map((slot) => {
          const row = blocksIn(items, slot);
          const rowCost = row.reduce((sum, item) => sum + itemCost(item, scope), 0);

          // Keep the plan quiet while it is being started. Four empty buckets read like four jobs to
          // fill in; until a day has an actual timed block, present one plain list instead. The row
          // model is still there for drag-and-drop and explicit moves once the organiser uses it.
          if (items.length === 0) {
            if (slot !== null) return null;

            return (
              <DroppableRow key="anytime" toDay={index} toSlot={null} label={`Day ${index + 1}`}>
                <div className="pl-day-plan-empty" data-empty-day>
                  <p>Nothing planned yet.</p>
                  <span>Add the first thing you want to do.</span>
                </div>
              </DroppableRow>
            );
          }

          const plainList = slot === null && items.every((item) => !blockSlot(item));

          // AN EMPTY PERIOD IS STILL A PLACE TO DROP SOMETHING. The head and the "Nothing yet" line are
          // what made four empty boxes read as four jobs to fill in, so those are gone — but the row
          // itself stays, as a thin line that is only visible while something is being dragged onto it.
          // Removing it entirely (as this did for one revision) meant a block could not be dragged into
          // the evening of a day that had no evening yet, which is the ordinary way of arranging a day.
          if (row.length === 0) {
            return (
              <DroppableRow
                key={slot ?? "anytime"}
                toDay={index}
                toSlot={slot}
                label={`Day ${index + 1}, ${rowName(slot).toLowerCase()}`}
              >
                <div className="pl-row-dropline" aria-hidden="true" />
              </DroppableRow>
            );
          }

          return (
            <DroppableRow
              key={slot ?? "anytime"}
              toDay={index}
              toSlot={slot}
              label={plainList ? `Day ${index + 1}` : `Day ${index + 1}, ${rowName(slot).toLowerCase()}`}
            >
              {plainList ? null : (
                <div className="pl-row-head">
                  <span>{rowName(slot)}</span>
                  <span>{rowCost ? trip.money(rowCost) : "free"}</span>
                </div>
              )}

              {row.map((block) => (
                <DraggableBlock
                  key={block.id ?? `at-${items.indexOf(block)}`}
                  label={block.label}
                  // A position in the day's own list, which is what the move action addresses. The row
                  // it is drawn in is a filter over that list, not a second place things live.
                  fromDay={index}
                  fromIndex={items.indexOf(block)}
                >
                  <BlockCard
                    trip={trip}
                    block={block}
                    from={{ day: index, index: items.indexOf(block) }}
                    days={days}
                    scope={scope}
                    roster={roster}
                    eventId={eventId}
                    openId={openId}
                  />
                </DraggableBlock>
              ))}
            </DroppableRow>
          );
        })}
      </div>

      {/* A BLANK LINE ON THIS DAY, AT THE FOOT OF IT. It used to sit above the rows, where it read as a
          heading over a column of nothing; a day grows downward, so the thing that adds to it belongs
          where the day ends — which is also where you are looking when you have read it. It is a form of
          its own because appending to what is stored cannot lose what is there, whereas posting a day out
          of a form that carries no blocks would. */}
      <form action={addBlock} className="pl-block-move" data-add-block>
        <input type="hidden" name="eventId" value={eventId} />
        <input type="hidden" name="day" value={index} />
        <button className="btn btn-sm btn-accent" type="submit" style={{ minHeight: 44 }}>
          ＋ Add a plan
        </button>
      </form>

    </div>
  );
}

function BlockCard({
  trip,
  block,
  from,
  days,
  scope,
  roster,
  eventId,
  openId,
}: {
  trip: Trip;
  block: TripItem;
  from: { day: number | "pool"; index: number };
  days: TripDay[];
  scope: ReturnType<typeof scopeFor>;
  roster: TripParticipant[];
  eventId: string;
  openId?: string;
}) {
  const time = block.time?.trim() || "";
  const slot = blockSlot(block);
  const belongs = slotForTime(time);
  // Said, not fixed. A block whose time and row disagree is the organiser's own two answers, and the
  // app editing one of them on their behalf is exactly what it must not do.
  const mismatch = time && belongs && belongs !== slot ? belongs : null;
  const who = block.participants ? `${block.participants.participantIds.length} of ${trip.people}` : "";
  const cost = itemCost(block, scope);
  // A price on a leftover card is a price that is not in anybody's total, and the card has to say
  // so: an idea that quietly cost money would be a figure nobody could explain.
  const placed = from.day !== "pool";
  const where = `${from.day}-${from.index}`;
  // THE TILE, EXPLODED. One fragment per block, so the link on the face and the panel it opens cannot
  // drift apart; and the way out goes back to the day, which is where the person was standing.
  const sheetId = `open-${where}`;
  // A BRAND-NEW BLOCK ARRIVES WITH ITS PANEL OPEN, named by the query rather than a fragment: the
  // redirect that follows "add a plan" loses a hash, and losing it would put an empty card on the board
  // and make the person go and find the form they are already looking at.
  const sheetOpen = openId === where;
  const sheetBack = from.day === "pool" ? "#top" : `#day-${Number(from.day) + 1}`;
  // Who is looking after it, as a person rather than an id — the card shows a name or says nobody has
  // it, and the id is only ever for the form.
  const owner = block.owner ? roster.find((person) => person.id === block.owner) : undefined;
    // IS THIS A CLOCK TIME, OR WORDS? The picker lists times and keeps words: a block saying "after lunch"
    // keeps them as its own option, so opening the list can never rewrite somebody into a time they did
    // not choose. A time on the half hour always exists as an option; a quarter past nine does not, and
    // picking "09:30" for a block at 09:17 is the app editing an answer — so the current value is carried
    // into the list as an option of its own.
    const onClock = /^(\d{1,2}):(\d{2})$/.test(time);
    const timeChoices = onClock && !TIME_CHOICES.includes(time) ? [time, ...TIME_CHOICES] : TIME_CHOICES;

  return (
    <article className="pl-block" data-block-index={from.index}>
      <div className="pl-block-top">
        {/* THE TITLE IS THE WAY IN. It is the biggest thing on the card, and the one thing a person
            reaches for when they want to know more about it — so it is a link to the panel rather than a
            label with a button beside it. */}
        <a
          className="pl-block-label pl-block-title"
          href={`#${sheetId}`}
          aria-label={`Open ${block.label}: what it is, who is in it, where it goes`}
        >
          {block.label}
          <span className="pl-block-chevron" aria-hidden="true">
            ›
          </span>
        </a>
        {/* THE PRICE, AS THE THING YOU PRESS TO CHANGE IT.
            The card has always SHOWN what a thing costs and made you open the block's own form to
            change it, which is the wrong way round for the one number a person adjusts while looking
            at the whole week. What this keeps is the rule the card is built on — the card carries
            facts, the exploded view carries controls — because a closed disclosure with the figure on
            it is still a fact; what it opens is the narrowest form on the page: one amount and how it
            is paid. It is the same shape as the time beside it, for the same reason: no script, a
            keyboard works, and it prints as a number rather than as a field.

            It is NOT shown on a leftover block. A block with no day has a price that is counted nowhere, and
            an editor there would be changing a figure the page has already said does not count. */}
        {placed ? (
          <details className={`pl-block-money${cost ? "" : " is-unpriced"}`}>
            <summary
              aria-label={
                cost
                  ? `What ${block.label} costs, ${trip.money(cost)}. Press to change it.`
                  : `Give ${block.label} a price`
              }
            >
              {cost ? trip.money(cost) : "Add a price"}
            </summary>

            <form action={saveBlock} className="pl-money-form">
              <input type="hidden" name="eventId" value={eventId} />
              <input type="hidden" name="day" value={from.day} />
              <input type="hidden" name="fromIndex" value={from.index} />
              <input type="hidden" name="blockId" value={block.id ?? ""} />
              <div style={{ flex: "0 0 9rem" }}>
                <label className="label" htmlFor={`money-cost-${where}`}>
                  What it costs
                </label>
                {/* The WHOLE amount, not the divided one: the number on the card is what it comes to
                    each, and the number in the box is what it costs. A field that showed the share
                    would double the bill the next time somebody saved it.

                    The id is prefixed because the block's OWN form, further down the same card, has a
                    cost field on the same block: two inputs with one id is invalid, and it silently
                    breaks every label association on the card — including the ones this did not touch. */}
                <input
                  className="field"
                  id={`money-cost-${where}`}
                  name="cost"
                  type="number"
                  min="0"
                  step="0.01"
                  defaultValue={block.cost || ""}
                  placeholder="0"
                  style={{ minHeight: 40 }}
                />
              </div>
              <div style={{ flex: "0 0 11rem" }}>
                <label className="label" htmlFor={`money-basis-${where}`}>
                  How to split it
                </label>
                <select
                  className="field"
                  id={`money-basis-${where}`}
                  name="basis"
                  defaultValue={block.basis ?? "each"}
                  style={{ minHeight: 40 }}
                >
                  <option value="each">Each person pays this amount</option>
                  <option value="once">Split this total between everyone</option>
                </select>
              </div>
              <button className="btn btn-sm btn-accent" type="submit" style={{ minHeight: 40 }}>
                Save
              </button>
              <p className="text-sm text-muted" style={{ flex: "1 1 15rem", margin: 0 }}>
                Enter the total. The card shows what each person pays.
              </p>
            </form>
          </details>
        ) : cost ? (
          <span className="pl-block-cost">{trip.money(cost)}</span>
        ) : null}
      </div>

      {/* When it is, as the thing you press to change it — and only for a block that is ON a day,
          because a row is what the time moves it to and a block with no day has none. A closed disclosure like
          everything else here: no script, works on a keyboard, prints as nothing. What it saves is the
          time AND the row, because the app reads 09:30 as morning — which is the difference between a
          time somebody typed and a time the plan believes. */}
      <div className="pl-block-meta">
        {placed ? (
          <details className="pl-block-time">
            <summary
              aria-label={
                time
                  ? `Change the time of ${block.label}, now ${time}`
                  : `Give ${block.label} a time`
              }
            >
              {time || "Add a time"}
            </summary>
            {/* THE SIMPLEST TIME PICKER THERE IS: one list, one Save.
                It has been a typed box (a colon behind a shift key on a phone) and a 12-hour dial (three
                controls doing what one should). This is a native select with the times in it, which the
                phone answers with its own wheel and the desktop with its own list — the platform is doing
                the picking and this page is only deciding what the choices are.

                IT HOLDS WORDS AS WELL AS TIMES, because the plan is allowed to say "after lunch" and that
                cannot be picked off a list: a block whose time is words keeps them as the selected option,
                so opening this can never quietly rewrite somebody into a time they did not choose. */}
            <form action={setBlockTime} className="pl-time-form">
              <input type="hidden" name="eventId" value={eventId} />
              <input type="hidden" name="fromDay" value={from.day} />
              <input type="hidden" name="fromIndex" value={from.index} />
              <input type="hidden" name="block" value={block.id ?? ""} />

              <label className="label" htmlFor={`time-${where}`}>
                When it is
              </label>
              <select
                className="field"
                id={`time-${where}`}
                name="time"
                defaultValue={time}
                aria-describedby={`time-help-${where}`}
              >
                {/* Anytime first, because "no time" is the commonest answer and means the top row. */}
                <option value="">Anytime</option>
                {/* A time in words, kept as its own choice rather than thrown away. */}
                {time && !onClock ? <option value={time}>{time}</option> : null}
                {timeChoices.map((choice) => (
                  <option key={choice} value={choice}>
                    {choice}
                  </option>
                ))}
              </select>

              {/* Its own words, because the card has other Save buttons in its other disclosures and a
                  person should not have to guess which one they are pressing. */}
              <button className="btn btn-sm btn-accent" type="submit" style={{ minHeight: 44 }}>
                Set the time
              </button>

              <p id={`time-help-${where}`} className="text-sm text-muted" style={{ flex: "1 1 14rem", margin: 0 }}>
                A time puts it in that part of the day: before noon is morning, before five the afternoon,
                after that the evening. Anytime is the top row, where things with no time live.
              </p>
            </form>
          </details>
        ) : time ? (
          <span>{time}</span>
        ) : null}

        {who ? <span className="pl-badge pl-badge-muted">{who}</span> : null}
        {block.basis === "once" ? <span className="pl-badge pl-badge-muted">shared</span> : null}
        {!placed ? <span className="pl-badge pl-badge-muted">not counted</span> : null}
        {/* WHO HAS IT, AS A NAME AND NOTHING ELSE. The control that changes it is in the panel, but
            "who is looking after this" is one of the four things this face is for — so a plan that has an
            owner says so in a chip, and a plan that has not says nothing here. The nudge for the unsaid
            ones is already on the page above the board, said once rather than once per card. */}
        {owner ? <span className="pl-badge pl-badge-muted" data-owner>{owner.name}</span> : null}
        {mismatch ? (
          <span className="pl-badge pl-badge-late">
            {time} is {rowName(mismatch).toLowerCase()}
          </span>
        ) : null}
      </div>

      {/* THE FACE IS THE SUMMARY; THE TILE EXPLODES IN THE PANEL BELOW.
          Joe reads a board at a glance: what it is, what time, what it costs, who is in. The three
          disclosures that used to sit on every card — what it is, move to, who's in — were 84px of
          controls under 60px of facts, which is why a tile was three times taller than what it said and
          a week did not fit on a screen. They live behind one press on the card now, where there is room
          to answer them. What stays on the face is the price and the time, both still editable where
          they are: those are facts a person changes while looking at the whole week.

          :target rather than a script, and every control inside the panel is still a plain form, so the
          property this page is built on — works with the scripts off, on a keyboard, on a phone —
          survives a popup, which is the one place it usually does not. The title sets the fragment; the
          away-link and the Close button clear it and put you back on the day. */}
      <div className={`pl-block-sheet${sheetOpen ? " is-open" : ""}`} id={sheetId}>
        <a className="pl-block-sheet-away" href={sheetBack} aria-label="Close" tabIndex={-1} />
        <div className="pl-block-sheet-panel">
          <div className="pl-block-sheet-head">
            <h3>{block.label}</h3>
            <span className="text-sm text-muted">{trip.money(cost)} each</span>
            <a className="btn btn-sm ml-auto" href={sheetOpen ? `/e/${eventId}/board${sheetBack}` : sheetBack}>
              Close
            </a>
          </div>

        {/* Who is looking after it. A different question from who is IN it — everybody is in on the
            boat and somebody has to book it — so it gets its own control rather than a line in the
            who's-in form. A plan that names nobody has nobody to give the job to, and then this is not
            offered at all: the app does not ask a question it has no answer for. */}
        {roster.length ? (
          <details className="pl-block-owner">
            <summary
              aria-label={
                owner
                  ? `${owner.name} is looking after ${block.label}. Change who`
                  : `Nobody is looking after ${block.label} yet. Say who`
              }
            >
              {owner ? owner.name : "Nobody looking after it"}
            </summary>
            <form action={setBlockOwner} className="pl-owner-form">
              <input type="hidden" name="eventId" value={eventId} />
              <input type="hidden" name="fromDay" value={from.day} />
              <input type="hidden" name="fromIndex" value={from.index} />
              <input type="hidden" name="block" value={block.id ?? ""} />
              <div>
                <label className="label" htmlFor={`owner-${where}`}>
                  Looking after it
                </label>
                <select className="field" id={`owner-${where}`} name="owner" defaultValue={block.owner ?? ""}>
                  <option value="">Nobody yet</option>
                  {roster.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name}
                    </option>
                  ))}
                </select>
              </div>
              <button className="btn btn-sm btn-accent" type="submit" style={{ minHeight: 40 }}>
                Save
              </button>
              <p className="text-sm text-muted" style={{ flex: "1 1 14rem", margin: 0 }}>
                One person, because two owners is a meeting. It changes no money: whoever is looking
                after it pays exactly what they were paying.
              </p>
            </form>
          </details>
        ) : null}

      {/* WHAT IT IS. Two questions, because two are what a block is: what is it, and what does it cost.
          Everything else — the kind, how it is paid, the detail, which part of the day — is a detail, and
          a detail behind one press is a form somebody can finish on a phone.

          This is the collapse the sweep asked for: the same seven fields, in the order a person answers
          them, with the four that need a decision after the two that need a keyboard. */}
      {placed ? (
        <details className="pl-block-move" open={!block.label} data-block-fields>
          <summary>What it is</summary>
          <form action={saveBlock} className="pl-block-fields">
            <input type="hidden" name="eventId" value={eventId} />
            <input type="hidden" name="day" value={from.day} />
            <input type="hidden" name="fromIndex" value={from.index} />
            <input type="hidden" name="blockId" value={block.id ?? ""} />

            <div style={{ flex: "1 1 12rem" }}>
              <label className="label" htmlFor={`label-${where}`}>
                What it is
              </label>
              <input
                className="field"
                id={`label-${where}`}
                name="label"
                defaultValue={block.label}
                maxLength={120}
                required
              />
            </div>

            <div style={{ flex: "0 0 7rem" }}>
              <label className="label" htmlFor={`cost-${where}`}>
                What it costs
              </label>
              <input
                className="field"
                id={`cost-${where}`}
                name="cost"
                type="number"
                min="0"
                step="0.01"
                defaultValue={block.cost || ""}
                placeholder="Optional"
              />
            </div>

            <button className="btn btn-sm btn-accent" type="submit" style={{ minHeight: 40 }}>
              Save
            </button>

            <details className="pl-block-more" style={{ flex: "1 1 100%" }} data-block-more>
              <summary className="text-sm text-muted">
                More — what kind of thing, how it is paid, the detail, which part of the day
              </summary>

              <div className="flex gap-3 flex-wrap mt-2">
                <div style={{ flex: "1 1 100%" }}>
                  <label className="label" htmlFor={`detail-${where}`}>
                    The detail
                  </label>
                  <input
                    className="field"
                    id={`detail-${where}`}
                    name="detail"
                    defaultValue={block.detail ?? ""}
                    placeholder="Optional — a booking reference, an address"
                    maxLength={400}
                  />
                </div>
                <div style={{ flex: "0 0 10rem" }}>
                  <label className="label" htmlFor={`kind-${where}`}>
                    What kind of thing
                  </label>
                  <select className="field" id={`kind-${where}`} name="kind" defaultValue={block.kind}>
                    {KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {KIND_WORDS[kind] ?? kind}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ flex: "0 0 9rem" }}>
                  <label className="label" htmlFor={`basis-${where}`}>
                    How to split it
                  </label>
                  <select className="field" id={`basis-${where}`} name="basis" defaultValue={block.basis ?? "each"}>
                    <option value="each">Each person pays this amount</option>
                    <option value="once">Split this total between everyone</option>
                  </select>
                </div>
                <div style={{ flex: "0 0 8rem" }}>
                  <label className="label" htmlFor={`dslot-${where}`}>
                    When
                  </label>
                  <select className="field" id={`dslot-${where}`} name="slot" defaultValue={slot ?? ""}>
                    {ROWS.map((row) => (
                      <option key={row ?? "anytime"} value={row ?? ""}>
                        {rowName(row)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </details>
          </form>
        </details>
      ) : null}

      <details className="pl-block-move">
        <summary>Move to…</summary>
        <form action={moveBlock} className="pl-move-form">
          <input type="hidden" name="eventId" value={eventId} />
          <input type="hidden" name="fromDay" value={from.day} />
          <input type="hidden" name="fromIndex" value={from.index} />

          <div>
            <label className="label" htmlFor={`day-${where}`}>
              Day
            </label>
            <select className="field" id={`day-${where}`} name="toDay" defaultValue={from.day === "pool" ? "pool" : String(from.day)}>
              
              {days.map((day, i) => (
                <option key={i} value={i}>
                  Day {i + 1}
                  {day.city ? ` · ${day.city}` : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label" htmlFor={`slot-${where}`}>
              When
            </label>
            <select className="field" id={`slot-${where}`} name="toSlot" defaultValue={slot ?? ""}>
              {ROWS.map((row) => (
                <option key={row ?? "anytime"} value={row ?? ""}>
                  {rowName(row)}
                </option>
              ))}
            </select>
          </div>

          <button className="btn btn-sm" type="submit" style={{ minHeight: 40 }}>
            Move
          </button>
        </form>

        {/* OFF THE PLAN IS OFF THE PLAN. This used to move the block to the tray, and the tray was a
            second press to actually forget it — two steps and a permanent column for something nobody
            wanted. The block is removed now, and the plan's Undo is the way back, which is the job the
            tray was standing in for. A block left over FROM the tray keeps its own words. */}
        <form action={forgetBlock} className="pl-tray-forget">
          <input type="hidden" name="eventId" value={eventId} />
          <input type="hidden" name="fromDay" value={from.day} />
          <input type="hidden" name="fromIndex" value={from.index} />
          <button className="btn btn-sm" type="submit" style={{ minHeight: 40 }}>
            {from.day === "pool" ? "Forget it" : "Take it off the plan"}
          </button>
        </form>
      </details>

      {/* Who is on it. The lego half of the idea: not everybody does every activity, so a block names
          the people it is for — and the money follows them, because a cost was never per block. */}
      <details className="pl-block-move">
        <summary>Who&rsquo;s in</summary>

        {roster.length === 0 ? (
          <p className="text-sm text-muted" style={{ margin: "0.5rem 0 0" }}>
            Nobody is named on this plan yet.{" "}
            <a href={`/e/${eventId}/people#who`} style={{ fontWeight: 650 }}>
              Name who is coming
            </a>{" "}
            and this is where you put them on a block.
          </p>
        ) : (
          <form action={setBlockScope} className="pl-who-form">
            <input type="hidden" name="eventId" value={eventId} />
            <input type="hidden" name="fromDay" value={from.day} />
            <input type="hidden" name="fromIndex" value={from.index} />

            <select
              className="field"
              name="whoMode"
              defaultValue={block.participants ? "some" : "all"}
              aria-label={`${block.label}, who it is for`}
            >
              <option value="all">Everyone</option>
              <option value="some">Only some of us</option>
            </select>

            <div className="pl-who-list">
              {roster.map((person) => (
                <label key={person.id} className="pl-who-one">
                  <input
                    type="checkbox"
                    name="whoId"
                    value={person.id}
                    defaultChecked={block.participants?.participantIds.includes(person.id) ?? false}
                  />
                  {person.name}
                </label>
              ))}
            </div>

            <button className="btn btn-sm" type="submit" style={{ minHeight: 40 }}>
              Save who is in
            </button>
          </form>
        )}
      </details>
        </div>
      </div>
    </article>
  );
}
