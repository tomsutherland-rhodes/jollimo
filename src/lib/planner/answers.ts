import { itemCost, scopedIds, stillToAnswer } from "./money";
import { rosterFor, scopeFor } from "./sets";
import { isUnowned } from "./blocks";
import type { BlockAnswer, Trip, TripDay, TripItem } from "./types";

// What the plan is still waiting for, and what has just happened on it.
//
// Three surfaces ask the same two questions — the plan page's strip, the roster's per-person nudge, and the
// daily digest — so they are answered once, here, in terms of people rather than blocks. "Three things left
// to decide" means three (block, person) pairs: a boat for four that nobody has answered is four, not one,
// because four people each have something to do about it. That is the number that goes down when somebody
// presses a link, which is the whole point of showing it.
//
// NOTHING HERE WRITES. It is a reading of the pack, so it can be used on a page, in a cron job and in a test
// with the same answer.

/** One answer, as the feed says it: who, about what, and what it did to the money. */
export interface AnswerEvent {
  blockId: string;
  blockLabel: string;
  /** 1-based, as the page says it. */
  day: number;
  personId: string;
  personName: string;
  in: boolean;
  by: "self" | "proxy";
  /** ISO, or undefined on an answer given before answers had a clock. */
  at?: string;
  /** What that person pays for the block — their share, in the event's currency. */
  share: number;
}

/** A person with something outstanding, and how much of it there is. */
export interface Awaiting {
  personId: string;
  name: string;
  email?: string;
  count: number;
}

/** Every block that carries people, on a day or in the pool, with its day number. */
function blocksWithDay(trip: Trip): { block: TripItem; day: number }[] {
  const out: { block: TripItem; day: number }[] = [];
  trip.days.forEach((day: TripDay, index) => {
    for (const item of day.items ?? []) out.push({ block: item, day: index + 1 });
    if (day.lodging) out.push({ block: day.lodging as unknown as TripItem, day: index + 1 });
  });
  for (const block of trip.pack.pool ?? []) out.push({ block, day: 0 });
  return out;
}

/**
 * The answers that have happened, newest first.
 *
 * An answer with no timestamp sorts last: it happened, it counts, and claiming it happened "now" would put
 * a plan's old answers above a live one. The alternative — hiding them — would make a plan look unanswered.
 */
export function answerFeed(trip: Trip, limit = 6): AnswerEvent[] {
  const roster = rosterFor(trip.pack);
  const nameOf = (id: string) => roster.find((person) => person.id === id)?.name ?? "Somebody";
  const events: AnswerEvent[] = [];

  for (const { block, day } of blocksWithDay(trip)) {
    const answers = block.answers ?? {};
    for (const [personId, answer] of Object.entries(answers)) {
      const typed = answer as BlockAnswer;
      events.push({
        blockId: block.id ?? block.label,
        blockLabel: block.label || "Something on the plan",
        day,
        personId,
        personName: nameOf(personId),
        in: typed.in,
        by: typed.by,
        at: typed.at,
        share: itemCost(block, scopeFor(trip.pack)),
      });
    }
  }

  return events
    .sort((a, b) => {
      if (a.at && b.at) return b.at.localeCompare(a.at);
      if (a.at) return -1;
      if (b.at) return 1;
      return 0;
    })
    .slice(0, limit);
}

/**
 * Who a block actually ASKED, which is not the same as who it is for.
 *
 * A block naming four people asks those four. A block naming nobody is for everybody and asks nobody: the
 * plan assumes you are in unless somebody scopes you onto something, and counting a question for each of the
 * party on every unscoped line would put the tally in the hundreds on an ordinary trip and make the number
 * meaningless. That difference is the whole reason this helper exists rather than a call to scopedIds().
 */
function askedOf(scope: ReturnType<typeof scopeFor>, block: TripItem): string[] {
  const explicit = block.participants?.participantIds ?? [];
  return explicit.filter((id) => scope.partyIds.includes(id));
}

/** How many (block, person) pairs still want an answer. Zero means the plan is settled. */
export function openQuestions(trip: Trip): number {
  const scope = scopeFor(trip.pack);
  return blocksWithDay(trip).reduce(
    (total, { block }) => total + stillToAnswer(scope, askedOf(scope, block), block.answers).length,
    0,
  );
}

/** Who is holding the plan up, and by how much — biggest first, because that is who to chase. */
export function awaitingPeople(trip: Trip): Awaiting[] {
  const roster = rosterFor(trip.pack);
  const scope = scopeFor(trip.pack);
  const counts = new Map<string, number>();

  for (const { block } of blocksWithDay(trip)) {
    for (const personId of stillToAnswer(scope, askedOf(scope, block), block.answers)) {
      counts.set(personId, (counts.get(personId) ?? 0) + 1);
    }
  }

  return [...counts.entries()]
    .map(([personId, count]) => {
      const person = roster.find((p) => p.id === personId);
      return { personId, name: person?.name ?? "Somebody", email: person?.email, count };
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Things nobody has taken on. Said next to the answer count, because both are "left to decide". */
export function unownedThings(trip: Trip): number {
  return trip.days.reduce(
    (total, day) => total + (day.items ?? []).filter((item) => isUnowned(item)).length,
    0,
  );
}

/**
 * Is the plan finished?
 *
 * Settled means every question about who is in has an answer — not that every block has an owner, which is
 * a thing somebody can carry on doing while the plan is already good enough to print.
 */
export function isSettled(trip: Trip): boolean {
  const blocks = blocksWithDay(trip).filter(({ block }) => askedOf(scopeFor(trip.pack), block).length > 0);
  return blocks.length > 0 && blocks.every(({ block }) => openQuestionsFor(trip, block) === 0);
}

function openQuestionsFor(trip: Trip, block: TripItem): number {
  const scope = scopeFor(trip.pack);
  return stillToAnswer(scope, scopedIds(scope, block.participants), block.answers).length;
}

/**
 * What the plan comes to, for the finishing line: the range each person pays, and how many things it holds.
 *
 * A range rather than a figure, because that is what the plan can honestly say: people are on different
 * things, and the number that matters to a person is their own.
 */
export function settlement(trip: Trip): { low: number; high: number; things: number; people: number } {
  // Each person's own share, summed from the same itemCost() the budget uses rather than a second sum here:
  // one person is on the boat and not the spa, and the number that matters to them is their own.
  const scope = scopeFor(trip.pack);
  const per = trip.participants
    .map((person) =>
      blocksWithDay(trip)
        .filter(({ block }) => scopedIds(scope, block.participants).includes(person.id))
        .reduce((sum, { block }) => sum + itemCost(block, scope), 0),
    )
    .filter((n) => n > 0);
  const things = trip.days.reduce((total, day) => total + (day.items ?? []).length, 0);
  return {
    low: per.length ? Math.min(...per) : 0,
    high: per.length ? Math.max(...per) : 0,
    things,
    people: trip.people,
  };
}
