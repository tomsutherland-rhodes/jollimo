import type { Metadata } from "next";
import { EventTabs } from "@/components/planner/EventTabs";
import { BoardCanvas, DraggableBlock, DraggablePerson, DroppableRow } from "@/components/planner/board-drag";
import { PageHero, Section } from "@/components/planner/shell";
import { isForOthers } from "@/lib/events";
import { openForEdit } from "@/lib/planner/edit";
import { ROWS, blockSlot, blocksIn, poolOf, rowName, slotForTime } from "@/lib/planner/blocks";
import { tripFor } from "@/lib/planner/fromEvent";
import { eventMetadata } from "@/lib/planner/meta";
import { itemCost, scopedIds, stillToAnswer } from "@/lib/planner/money";
import { consensusOf, rosterFor, scopeFor, viewerParticipant } from "@/lib/planner/sets";
import { pressPath } from "@/lib/planner/press";
import { eventPath, moduleFor } from "@/lib/modules";
import { getSession } from "@/lib/auth";
import type { BlockAnswer, ParticipantSet, Trip, TripDay, TripItem, TripParticipant } from "@/lib/planner/types";
import { addToPool, agreePlan, forgetBlock, moveBlock, setBlockOwner, setBlockScope, setBlockTime, withdrawAgreement } from "../edit/actions";

// The Plan: the heartbeat of the event.
//
// Days across, rows down — Anytime, Morning, Afternoon, Evening — and a tray on the left for the
// ideas that have no day yet. A block is a thing in its own right: it has an id, it keeps its cost and
// the people it is for wherever it goes, and moving it is one operation with one implementation
// (lib/planner/blocks.ts) whichever gesture asks for it.
//
// This is also where the plan is AGREED, person by person, and the itinerary is published only when
// everybody coming has pressed their own agreement here. Until then the itinerary says so and shows
// nothing else — the moving parts live on this page, which is the point of calling it The Plan.
//
// What this page is NOT is the only way to do anything. Every move it offers is a form, so it works
// with no JavaScript, on a keyboard, and with a single pointer — which is WCAG 2.5.7's requirement
// and also the thing that made this page testable. The drag that will sit on top of it is a shortcut
// over these forms, not a replacement for them.
//
// Nothing here does arithmetic. A block costs what money.ts says it costs, in the day it is on; a
// block in the tray is on no day, so it is in no total, and the tray says so rather than leaving
// somebody to wonder.

const ERRORS: Record<string, string> = {
  "no-block":
    "That block is not where this page thought it was, so nothing was moved. Somebody may have moved it, or the page may be out of date.",
  "no-day": "That day is not on this event any more, so nothing was moved.",
  "nothing-to-add": "An idea needs a name before it can go in the tray.",
  consensus:
    "Agreeing is for the people coming, and it finds you by the email on your roster row. Nothing was changed — put your address on your row on the People page and the press is yours.",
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
  searchParams: Promise<{ err?: string }>;
}) {
  const { id } = await params;
  const { err } = await searchParams;

  const { event, pack } = await openForEdit(id);
  const mod = moduleFor(event.module);
  // The stored plan is what the forms address by position; the trip is where the money and the dates
  // come from. They are the same days — packFor() folds the event's own name and dates over the plan
  // — so a block's position means the same thing to both.
  const trip = tripFor(event);
  const scope = scopeFor(pack);
  const days = pack.days ?? [];
  const pool = poolOf(pack);
  // The names that can be put on a block. Only a plan that names its people has any: a pack carrying a
  // headcount has anonymous slots, and offering to drag "Person 3" onto something would be the app
  // showing its working.
  const roster = Array.isArray(pack.participants) ? rosterFor(pack) : [];
  const consensus = consensusOf(pack);
  // Arranging it FOR other people: agreement becomes information rather than a gate, because the people
  // it would wait on never signed up to this app and cannot be made to press anything.
  const forOthers = isForOthers(event);
  const session = await getSession();
  const viewer = session ? viewerParticipant(pack, session.email) : null;

  // The other half of the press, and the half the people coming serve themselves: a block the plan has
  // somebody down for, where that person has not said whether they are in. Until they do, the money on
  // it is still moving — which is why this is on the page rather than in a report somewhere.
  const answerable: { participants?: ParticipantSet; answers?: Record<string, BlockAnswer> }[] = days.flatMap(
    (day) => [...(day.items ?? []), ...(day.lodging ? [day.lodging] : [])],
  );
  const waitingBlocks = answerable.filter(
    (block) => stillToAnswer(scope, scopedIds(scope, block.participants), block.answers).length > 0,
  ).length;

  // The other gap the plan should not be quiet about: things nobody has taken on. An ownerless activity
  // is the one that does not happen, and it costs nothing to say so — which is why it is a count here
  // and a name on the card rather than a badge on all twenty-nine of them.
  const unowned = days.flatMap((day) => day.items ?? []).filter((item) => !item.owner).length;

  return (
    <>
      <EventTabs event={event} mod={mod} current="board" />

      <PageHero
        eyebrow="This event"
        title="The plan"
        lede={
          <>
            Everything on the trip is a block. Move one to another day or another part of the day, or
            leave it in the tray until you know.{" "}
            {trip.money(trip.perPerson)} each so far, across {trip.totalDays}{" "}
            {trip.totalDays === 1 ? "day" : "days"}.
            {roster.length ? (
              consensus.settled ? (
                " Everybody coming has agreed, and the itinerary is ready to print."
              ) : (
                " The itinerary prints when everybody coming has agreed."
              )
            ) : null}
          </>
        }
      />

      <div className="pl-wrap" style={{ paddingTop: "1.8rem", paddingBottom: "5rem" }}>
        {err ? (
          <div className="pl-note pl-note-warn" role="alert" style={{ marginBottom: "1.4rem" }}>
            <p>{ERRORS[err] ?? "That did not go through. Nothing was changed."}</p>
          </div>
        ) : null}

        {/* Is this the plan? The agreement, person by person — and the gate the itinerary waits on.
            Only a plan that names its people can be agreed: a headcount has nobody to ask, and its
            itinerary has always been visible. When everybody has agreed, the Print button appears:
            the itinerary is the artifact this page produces at the end, not a place to work. */}
        {roster.length ? (
          <Section
            title="Is this the plan?"
            desc={
              forOthers
                ? "You are arranging this for other people, so the itinerary is yours to share whenever you are ready. Sending somebody their link below lets them answer for themselves, and what they say is recorded — but nothing waits on them."
                : "The itinerary prints when everybody coming has agreed to it here. The press is your own — nobody agrees for you, and you can take it back while the plan still moves. Send each person their own link below and they can answer from their phone, with no account to make."
            }
          >
            <div className="card">
              <ul className="flex flex-col gap-3 mb-4">
                {roster.map((person) => {
                  const isAgreed = consensus.agreed.includes(person.id);
                  const link = pressPath(event.id, person.id);
                  return (
                    <li key={person.id} className="flex items-baseline gap-3 flex-wrap">
                      <span className={`pl-badge ${isAgreed ? "pl-badge-accent" : ""}`}>
                        {isAgreed ? "Agreed" : "Waiting"}
                      </span>
                      <span className="font-semibold">{person.name}</span>
                      {consensus.agreedBy[person.id] === "proxy" ? (
                        <span className="text-sm text-muted">
                          agreed through their link, not by them
                        </span>
                      ) : null}

                      {/* Their own link. This is how the press is served: one link, one page, and no
                          account to make — which is the difference between asking people and asking
                          them to sign up first. There is no link when the deployment has no secret to
                          sign one with, in which case this says nothing rather than something broken. */}
                      {link ? (
                        <details className="ml-auto" style={{ minWidth: "10rem" }}>
                          <summary className="text-sm text-muted" style={{ cursor: "pointer" }}>
                            Their link
                          </summary>
                          <p className="text-sm mt-2 mb-1" style={{ wordBreak: "break-all" }}>
                            <code>{link}</code>
                          </p>
                          <p className="text-sm text-muted" style={{ maxWidth: "28rem" }}>
                            Send it to {person.name} however you talk to them. It opens one page — their
                            own answers, and nothing else about the trip. If they would rather somebody
                            answered for them, send them <code>{link}?as=proxy</code> instead, and the
                            plan records that it was not their own press.
                          </p>
                        </details>
                      ) : null}
                    </li>
                  );
                })}
              </ul>

              <p className="text-sm text-muted mb-4">
                {forOthers
                  ? `${consensus.agreed.length} of ${roster.length} have agreed so far. Nothing waits on anybody — the itinerary below is ready whenever you are.`
                  : consensus.settled
                    ? "Everybody has agreed. This is the plan, and the itinerary is ready to print."
                    : `${consensus.agreed.length} of ${roster.length} have agreed. The itinerary is waiting on ${consensus.waiting
                        .map((id) => roster.find((person) => person.id === id)?.name ?? id)
                        .join(", ")}.`}
                {waitingBlocks
                  ? ` ${waitingBlocks} ${waitingBlocks === 1 ? "thing on the plan has" : "things on the plan have"} somebody who has not said whether they are in, so the money on those is still moving.`
                  : ""}
                {unowned
                  ? ` ${unowned} ${unowned === 1 ? "thing has" : "things have"} nobody looking after them yet.`
                  : ""}
              </p>

              <div className="flex gap-3 flex-wrap items-center">
                {/* Ours: printing waits for the last agreement, because the plan is ours to agree. Theirs:
                    the button is simply there. An artifact the organiser cannot produce because one
                    guest never opened a link is the app holding the work hostage. */}
                {consensus.settled || forOthers ? (
                  <a className="btn btn-accent" href={eventPath(event.id, "itinerary")}>
                    {forOthers ? "Open the itinerary" : "Print the itinerary"}
                  </a>
                ) : null}

                {viewer ? (
                  consensus.agreed.includes(viewer.id) ? (
                    <form action={withdrawAgreement}>
                      <input type="hidden" name="eventId" value={event.id} />
                      <button className="btn" type="submit">
                        Take it back
                      </button>
                    </form>
                  ) : (
                    <form action={agreePlan}>
                      <input type="hidden" name="eventId" value={event.id} />
                      <button className="btn btn-accent" type="submit">
                        I agree with this plan
                      </button>
                    </form>
                  )
                ) : null}
              </div>

              {!viewer ? (
                <p className="text-sm text-muted mt-3">
                  {forOthers ? (
                    <>
                      There is no press here for you — and there does not need to be. You are arranging
                      this for other people, so the plan is yours to arrange and theirs to answer if you
                      send them a link. Nothing on this page waits for you to be on the list.
                    </>
                  ) : (
                    <>
                      There is no press here for you: agreeing belongs to the people coming, and it
                      finds them by the email on their roster row. Put your address on your row on the{" "}
                      <a href={`/e/${event.id}/people#who`} style={{ fontWeight: 650 }}>
                        People page
                      </a>{" "}
                      and it is yours.
                    </>
                  )}
                </p>
              ) : null}
            </div>
          </Section>
        ) : null}

        <Section
          title="Arrange it"
          desc="Drag a block by its grip, or open Move to on any block and say where it should go. The menu, the grip and the form beside it all do the same thing, so this works on a phone, on a keyboard, and with the scripts off."
        >          <BoardCanvas eventId={event.id}>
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
              <div className="pl-board-col is-tray">
                <div className="pl-board-head">
                  <h3>Tray</h3>
                  <p className="text-sm text-muted">
                    {pool.length === 0
                      ? "Ideas with no day yet. Nothing here is counted."
                      : `${pool.length} ${pool.length === 1 ? "idea" : "ideas"}, counted in nothing.`}
                  </p>
                </div>

                <DroppableRow toDay="pool" label="the tray">
                  {pool.length === 0 ? (
                    <p className="pl-row-empty">Drop something here to take it off the plan.</p>
                  ) : null}

                  {pool.map((block, index) => (
                    <DraggableBlock
                      key={block.id ?? `pool-${index}`}
                      label={block.label}
                      fromDay="pool"
                      fromIndex={index}
                    >
                      <BlockCard
                        trip={trip}
                        block={block}
                        from={{ day: "pool", index }}
                        days={days}
                        scope={scope}
                        roster={roster}
                        eventId={event.id}
                      />
                    </DraggableBlock>
                  ))}
                </DroppableRow>

                <form action={addToPool} className="pl-tray-add">
                  <input type="hidden" name="eventId" value={event.id} />
                  <div style={{ flex: "1 1 100%" }}>
                    <label className="label" htmlFor="blockLabel">
                      An idea
                    </label>
                    <input
                      className="field"
                      id="blockLabel"
                      name="blockLabel"
                      placeholder="Something you might do"
                      maxLength={120}
                    />
                  </div>
                  <div style={{ flex: "1 1 6rem" }}>
                    <label className="label" htmlFor="blockCost">
                      Each, if it costs
                    </label>
                    <input
                      className="field"
                      id="blockCost"
                      name="blockCost"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Optional"
                    />
                  </div>
                  <button className="btn btn-sm" type="submit" style={{ minHeight: 40 }}>
                    Put it in the tray
                  </button>
                </form>
              </div>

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
                />
              ))}
            </div>
          </BoardCanvas>
        </Section>

        <p className="text-sm text-muted" style={{ maxWidth: "44rem" }}>
          The plan arranges; it does not price or name anything. Costs, who each block is for, and the
          words on the days are the Days page&rsquo;s, and everything here can also be done there.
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
}: {
  trip: Trip;
  day: TripDay;
  index: number;
  scope: ReturnType<typeof scopeFor>;
  days: TripDay[];
  roster: TripParticipant[];
  eventId: string;
}) {
  const items = day.items ?? [];

  return (
    <div className="pl-board-col">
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
      </div>

      <div className="pl-board-rows">
        {ROWS.map((slot) => {
          const row = blocksIn(items, slot);
          const rowCost = row.reduce((sum, item) => sum + itemCost(item, scope), 0);

          return (
            <DroppableRow
              key={slot ?? "anytime"}
              toDay={index}
              toSlot={slot}
              label={`Day ${index + 1}, ${rowName(slot).toLowerCase()}`}
            >
              <div className="pl-row-head">
                <span>{rowName(slot)}</span>
                <span>{rowCost ? trip.money(rowCost) : row.length ? "free" : ""}</span>
              </div>

              {row.length === 0 ? <p className="pl-row-empty">Nothing yet.</p> : null}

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
                  />
                </DraggableBlock>
              ))}
            </DroppableRow>
          );
        })}
      </div>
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
}: {
  trip: Trip;
  block: TripItem;
  from: { day: number | "pool"; index: number };
  days: TripDay[];
  scope: ReturnType<typeof scopeFor>;
  roster: TripParticipant[];
  eventId: string;
}) {
  const time = block.time?.trim() || "";
  const slot = blockSlot(block);
  const belongs = slotForTime(time);
  // Said, not fixed. A block whose time and row disagree is the organiser's own two answers, and the
  // app editing one of them on their behalf is exactly what it must not do.
  const mismatch = time && belongs && belongs !== slot ? belongs : null;
  const who = block.participants ? `${block.participants.participantIds.length} of ${trip.people}` : "";
  const cost = itemCost(block, scope);
  // A price on a card in the tray is a price that is not in anybody's total, and the card has to say
  // so: an idea that quietly cost money would be a figure nobody could explain.
  const placed = from.day !== "pool";
  const where = `${from.day}-${from.index}`;
  // Who is looking after it, as a person rather than an id — the card shows a name or says nobody has
  // it, and the id is only ever for the form.
  const owner = block.owner ? roster.find((person) => person.id === block.owner) : undefined;

  return (
    <article className="pl-block">
      <div className="pl-block-top">
        <span className="pl-block-label">{block.label}</span>
        {cost ? <span className="pl-block-cost">{trip.money(cost)}</span> : null}
      </div>

      {/* When it is, as the thing you press to change it — and only for a block that is ON a day,
          because a row is what the time moves it to and the tray has no rows. A closed disclosure like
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
            <form action={setBlockTime} className="pl-time-form">
              <input type="hidden" name="eventId" value={eventId} />
              <input type="hidden" name="fromDay" value={from.day} />
              <input type="hidden" name="fromIndex" value={from.index} />
              <input type="hidden" name="block" value={block.id ?? ""} />
              <div style={{ flex: "0 0 8rem" }}>
                <label className="label" htmlFor={`time-${where}`}>
                  When it is
                </label>
                <input
                  className="field"
                  id={`time-${where}`}
                  name="time"
                  defaultValue={time}
                  placeholder="09:30"
                  style={{ minHeight: 40 }}
                />
              </div>
              <button className="btn btn-sm btn-accent" type="submit" style={{ minHeight: 40 }}>
                Set the time
              </button>
              <p className="text-sm text-muted" style={{ flex: "1 1 14rem", margin: 0 }}>
                The row follows the time: before noon is the morning, before five the afternoon, after
                that the evening. Clear it and the block goes to Anytime.
              </p>
            </form>
          </details>
        ) : time ? (
          <span>{time}</span>
        ) : null}

        {who ? <span className="pl-badge pl-badge-muted">{who}</span> : null}
        {block.basis === "once" ? <span className="pl-badge pl-badge-muted">shared</span> : null}
        {!placed ? <span className="pl-badge pl-badge-muted">not counted</span> : null}
        {mismatch ? (
          <span className="pl-badge pl-badge-late">
            {time} is {rowName(mismatch).toLowerCase()}
          </span>
        ) : null}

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
      </div>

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
              <option value="pool">In the tray</option>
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

        {from.day === "pool" ? (
          <form action={forgetBlock} className="pl-tray-forget">
            <input type="hidden" name="eventId" value={eventId} />
            <input type="hidden" name="fromDay" value="pool" />
            <input type="hidden" name="fromIndex" value={from.index} />
            <button className="btn btn-sm" type="submit" style={{ minHeight: 40 }}>
              Forget it
            </button>
          </form>
        ) : (
          <form action={moveBlock} className="pl-tray-forget">
            <input type="hidden" name="eventId" value={eventId} />
            <input type="hidden" name="fromDay" value={from.day} />
            <input type="hidden" name="fromIndex" value={from.index} />
            <input type="hidden" name="toDay" value="pool" />
            <button className="btn btn-sm" type="submit" style={{ minHeight: 40 }}>
              Take it off the plan
            </button>
          </form>
        )}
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
    </article>
  );
}
