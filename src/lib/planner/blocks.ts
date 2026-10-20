import { isSlot, type BlockAnswer, type Slot, type TripItem, type TripLodging, type TripPack } from "./types";

// Blocks, rows and the one operation that moves one.
//
// A block is a thing on the plan: an activity, a meal, a train. Where it sits is two separate facts —
// which day, and which part of that day — and either can be "not yet", which is what the tray is for.
//
// This file is the whole vocabulary of that, and the board and the drag are the only callers. Nothing
// here does arithmetic: a block costs what money.ts says it costs, and where it sits does not change
// that. The one thing it does change is which day's total it lands in, because that comes from the
// day it is on.

/** The rows of a day, in the order the board draws them. Null is a block on the day but at no time. */
export const ROWS: (Slot | null)[] = [null, "morning", "afternoon", "evening"];

/** Where a slot sits in that order. Anything unrecognised — and a missing slot — is the first row. */
export function rowOrder(slot?: Slot | null): number {
  const at = ROWS.indexOf(isSlot(slot) ? slot : null);
  return at === -1 ? 0 : at;
}

/** What a row is called. Used by the board and by the move menu, so they cannot disagree. */
export function rowName(slot: Slot | null): string {
  if (slot === "morning") return "Morning";
  if (slot === "afternoon") return "Afternoon";
  if (slot === "evening") return "Evening";
  return "Anytime";
}

/** A block's row. An unrecognised slot reads as no slot, the same way an unknown basis reads as each. */
export function blockSlot(item: TripItem): Slot | null {
  return isSlot(item.slot) ? item.slot : null;
}

/**
 * Nobody has taken this on.
 *
 * ONE RULE, in the engine, because three places say the same sentence about it: the board's count, the
 * calendar's day, and the two lists on the home page. The board used to write `!item.owner` by hand and
 * the calendar had its own function, which is how two pages come to disagree about whether a thing is
 * somebody's.
 *
 * A NIGHT IS NEVER UNOWNED. Lodging has no owner field at all — nobody is "looking after" the fact
 * that you are sleeping somewhere — so counting it would invent a gap nobody can close. That is the
 * whole reason this is a function and not a comparison: it is two facts, not one.
 */
export function isUnowned(block: {
  lodging?: boolean;
  owner?: string | null;
  ownerId?: string | null;
}): boolean {
  if (block.lodging) return false;
  // A stored block names its owner in `owner`; a block read through the registry names it in `ownerId`
  // and puts the person's name in `owner`. Either one set means somebody has it.
  return !block.owner && !block.ownerId;
}

/**
 * The blocks of one row, in the order a day READS: by the clock.
 *
 * The row is a filter over the day's list and the list is in insertion order, so a buffet added at
 * 19:00 sat above an arrival at 18:00 for ever, and the board showed two evening things in the wrong
 * order. The time on the card and the order of the cards are two ways of saying the same thing, and
 * they disagreed — which is how somebody comes to ask why the times do not follow logically.
 *
 * A block with no time keeps its own order at the END of the row: "after lunch" is not a number, and
 * guessing which minute it means would be the app editing somebody's plan.
 *
 * This is also the order the drag counts in — "drop it in front of the second block" is a position in
 * what the board just drew — which is why the sort lives here rather than in the page. See insertAt().
 */
export function blocksIn(items: readonly TripItem[] | undefined, slot: Slot | null): TripItem[] {
  return (items ?? [])
    .filter((item) => blockSlot(item) === slot)
    .map((item, index) => ({ item, index }))
    .sort((left, right) => {
      const a = left.item;
      const b = right.item;
      const at = minutesOf(a.time);
      const bt = minutesOf(b.time);
      // Exact times first. Untimed/descriptive entries follow in slot order, with source order stable.
      if (at === null && bt === null) {
        const part = rowOrder(blockSlot(a)) - rowOrder(blockSlot(b));
        return part || left.index - right.index;
      }
      if (at === null) return 1;
      if (bt === null) return -1;
      return at - bt || left.index - right.index;
    })
    .map(({ item }) => item);
}

/**
 * All activities on a day, in the order somebody reads a day: by the part of it, then by the clock.
 *
 * PART OF DAY FIRST, because the other way misreads the day: sorting clock times to the top put a 19:00
 * dinner above a morning note, so the note lost its place and the day read as "two appointments, then
 * some thoughts". Within a part, an exact time comes before a note with none, and things with neither
 * keep the order they were written in.
 *
 * Anytime sorts first, which is where the board puts it too: the things not tied to a time.
 */
export function dayItemsInScheduleOrder(items: readonly TripItem[] | undefined): TripItem[] {
  return (items ?? [])
    .map((item, index) => ({ item, index }))
    .sort((left, right) => {
      const part = rowOrder(blockSlot(left.item)) - rowOrder(blockSlot(right.item));
      if (part) return part;

      const aTime = minutesOf(left.item.time);
      const bTime = minutesOf(right.item.time);
      if (aTime !== null && bTime !== null) return aTime - bTime || left.index - right.index;
      if (aTime !== null) return -1;
      if (bTime !== null) return 1;
      return left.index - right.index;
    })
    .map(({ item }) => item);
}

/** A stored time as minutes past midnight, or null when it is not one. "after lunch" is not one. */
function minutesOf(time?: string | null): number | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(time ?? "").trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

/** The tray: blocks written down and not placed. Not a row of any day, and counted by nothing. */
export function poolOf(pack: TripPack): TripItem[] {
  return Array.isArray(pack.pool) ? pack.pool : [];
}

/** Where a block is, addressed by position rather than by id. See the note on TripItem.id. */
export interface BlockRef {
  day: number | "pool";
  index: number;
}

export interface LocatedBlock {
  block: TripItem;
  day: number | "pool";
  index: number;
}

/** The block at a position, or null when there is nothing there — the only way to address one. */
export function locateBlock(pack: TripPack, ref: BlockRef): LocatedBlock | null {
  if (ref.day === "pool") {
    const block = poolOf(pack)[ref.index];
    return block ? { block, day: "pool", index: ref.index } : null;
  }
  const day = (pack.days ?? [])[ref.day];
  const block = day?.items?.[ref.index];
  return block ? { block, day: ref.day, index: ref.index } : null;
}

/** The same pack with one block replaced where it sits. Positions do not move: this is not a move. */
function replaceBlock(pack: TripPack, ref: BlockRef, block: TripItem): TripPack {
  if (ref.day === "pool") {
    return { ...pack, pool: poolOf(pack).map((item, i) => (i === ref.index ? block : item)) };
  }
  return {
    ...pack,
    days: (pack.days ?? []).map((day, i) =>
      i === ref.day
        ? { ...day, items: (day.items ?? []).map((item, j) => (j === ref.index ? block : item)) }
        : day,
    ),
  };
}

export type ScopeOutcome = { ok: true; pack: TripPack; block: TripItem } | { ok: false; why: "no-block" };

/** What came of setting a block's time. The failures are the same two every block edit has. */
export type TimeOutcome =
  | { ok: true; pack: TripPack; block: TripItem; time: string; slot: Slot | null }
  | { ok: false; why: "no-block" | "moved" };

/** What came of saying who is looking after a block. */
export type OwnerOutcome =
  | { ok: true; pack: TripPack; block: TripItem; owner: string }
  | { ok: false; why: "no-block" | "moved" };

/**
 * Where a person's answer is going: a block on a day, a block in the tray, or the room on a day.
 *
 * The room is not a block in the tray or in a row — it hangs off the day — but "are you sleeping here"
 * is a who's-in question like any other, so it is addressed by the same kind of reference.
 */
export type AnswerRef = BlockRef | { day: number; lodging: true };

export type AnswerOutcome =
  | { ok: true; pack: TripPack; block: TripItem | TripLodging; label: string }
  | { ok: false; why: "no-block" | "moved" };

/**
 * One person's answer about one block, written where the block sits.
 *
 * `expectId` is the id the form was rendered with. A press link is answered on a phone, minutes or
 * days after the page was drawn, and the plan may have been rearranged in between — so a form that
 * says "block 3 on day 2" can be pointing at a different thing by the time it arrives. When the id at
 * that position is not the id the form claims, this REFUSES rather than writing somebody's "yes" onto
 * whatever happens to be there now. A position with no id at either end is allowed: a plan written
 * before blocks had ids is the one case where position is all there is.
 */
export function withAnswer(
  pack: TripPack,
  ref: AnswerRef,
  participantId: string,
  answer: BlockAnswer,
  expectId?: string,
): AnswerOutcome {
  // A room is addressed by its day alone, and needs no id to be unambiguous: there is one room per day,
  // so "the room on day 3" cannot come to mean a different room between the render and the press.
  if ("lodging" in ref) {
    const day = (pack.days ?? [])[ref.day];
    const lodging = day?.lodging;
    if (!lodging) return { ok: false, why: "no-block" };

    const next: TripLodging = { ...lodging, answers: { ...(lodging.answers ?? {}), [participantId]: answer } };
    return {
      ok: true,
      block: next,
      label: lodging.place || `the room on day ${ref.day + 1}`,
      pack: { ...pack, days: (pack.days ?? []).map((d, i) => (i === ref.day ? { ...d, lodging: next } : d)) },
    };
  }

  const found = locateBlock(pack, ref);
  if (!found) return { ok: false, why: "no-block" };
  // The form says which block it was drawn for. A block that has an id and is not that one has moved
  // into this position since; a block with no id at all means the plan was rewritten underneath it.
  if (expectId && found.block.id !== expectId) return { ok: false, why: "moved" };

  const next: TripItem = { ...found.block, answers: { ...(found.block.answers ?? {}), [participantId]: answer } };
  return { ok: true, block: next, label: next.label, pack: replaceBlock(pack, ref, next) };
}

/**
 * Who a block is for, set.
 *
 * `null` is EVERYBODY, and it is stored as the absence of a set rather than a list of everybody: a
 * block with no set is live, so somebody added to the trip tomorrow is on it, while a list written
 * today is a snapshot that stays one. An empty list is nobody, which is a real answer — validate.ts
 * warns about it and the board says "for nobody, so it costs nothing" on the card.
 *
 * This is the whole of "lego block style participation": not everybody does every activity, and the
 * money follows whoever is on it, because the cost was never per block — it is per person, divided
 * between the people the block names.
 */
export function withScope(pack: TripPack, ref: BlockRef, ids: readonly string[] | null): ScopeOutcome {
  const found = locateBlock(pack, ref);
  if (!found) return { ok: false, why: "no-block" };

  const block: TripItem = { ...found.block };
  if (ids === null) delete block.participants;
  else block.participants = { participantIds: [...new Set(ids)] };

  return { ok: true, pack: replaceBlock(pack, ref, block), block };
}

/** Where a block is going: a day and a row, or the tray. `at` is a position within that row. */
export interface BlockTarget {
  day: number | "pool";
  slot?: Slot | null;
  /** Which block of the target row to land in front of. Missing means the end of the row. */
  at?: number;
}

export type MoveOutcome =
  | { ok: true; pack: TripPack; block: TripItem; from: LocatedBlock; to: BlockRef }
  | { ok: false; why: "no-block" | "no-day" };

/**
 * One block, moved.
 *
 * The only operation the board performs, and it is deliberately the same one for every gesture: a
 * menu, a drag, a tap-and-tap and a form all end up here. It moves rather than copying, keeps the
 * block's identity and its time, and gives it one if it never had any — so a plan written before
 * blocks had ids acquires them one move at a time.
 *
 * A day's blocks are kept in row order, so the itinerary below the board reads morning to evening
 * rather than in whatever order somebody dragged things around.
 */
export function moveBlockInPack(pack: TripPack, from: BlockRef, to: BlockTarget): MoveOutcome {
  const found = locateBlock(pack, from);
  if (!found) return { ok: false, why: "no-block" };

  const days = [...(pack.days ?? [])];
  if (to.day !== "pool" && !days[to.day]) return { ok: false, why: "no-day" };

  const block: TripItem = { ...found.block, id: found.block.id ?? newBlockId() };

  // Out of where it was. The removal happens first so that the target position is a position in the
  // list the block is no longer in — which is the fiddly case, and the same day is when it bites.
  if (found.day === "pool") {
    pack = { ...pack, pool: poolOf(pack).filter((_, i) => i !== found.index) };
  } else {
    const items = days[found.day].items ?? [];
    days[found.day] = { ...days[found.day], items: items.filter((_, i) => i !== found.index) };
    pack = { ...pack, days };
  }

  // In where it is going. The tray keeps no slot: a block taken off the plan remembers nothing about
  // the row it was in, so putting it back is a decision rather than a default.
  if (to.day === "pool") {
    delete block.slot;
    const pool = [...poolOf(pack), block];
    pack = { ...pack, pool };
    return { ok: true, pack, block, from: found, to: { day: "pool", index: pool.length - 1 } };
  }

  // The slot is decided by the row it was let go of, not by the time written on it. Rewriting
  // somebody's 10:30 because the block landed in the afternoon would be the app editing their plan.
  if (to.slot) block.slot = to.slot;
  else delete block.slot;

  const rest = days[to.day].items ?? [];
  const at = insertAt(rest, to.slot ?? null, to.at);
  const placed = [...rest.slice(0, at), block, ...rest.slice(at)];
  days[to.day] = { ...days[to.day], items: placed };
  pack = { ...pack, days };

  return { ok: true, pack, block, from: found, to: { day: to.day, index: placed.indexOf(block) } };
}

/**
 * Where a block lands in an array: in front of the row's nth block, or at the end of that row.
 *
 * "The end of the row" is after its LAST block in the day's own order rather than at the bottom of the
 * day, so moving something into a row whose blocks are further down the list does not carry it past
 * them. A day whose rows are interleaved is left interleaved: tidying somebody's order is not what
 * they asked for by moving one block.
 */
function insertAt(items: readonly TripItem[], slot: Slot | null, at?: number): number {
  const row = blocksIn(items, slot);
  const anchor = at == null ? undefined : row[at];
  if (anchor) {
    const found = items.indexOf(anchor);
    if (found !== -1) return found;
  }

  const last = row[row.length - 1];
  if (last) return items.indexOf(last) + 1;

  // An empty row has nothing to sit after, so it goes where that row belongs: in front of the first
  // row that comes later in the day, or at the end when there is none.
  const order = rowOrder(slot);
  const firstLater = items.findIndex((item) => rowOrder(blockSlot(item)) > order);
  return firstLater === -1 ? items.length : firstLater;
}

/** The slot an exact time falls in, so a block whose time and slot disagree can be pointed at. */
export function slotForTime(time?: string | null): Slot | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(time ?? "").trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || hour > 23 || minute > 59) return null;
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}

/**
 * A time as the plan stores it: trimmed, with the hour padded.
 *
 * "9:30" is what somebody types; "09:30" is what every time already in the plan looks like, and what
 * makes two blocks sort and compare the way a reader expects. Anything the app cannot read as a time
 * is kept exactly as typed — a plan may well say "after lunch", and the app is not the one to decide
 * that means nothing.
 */
export function normaliseTime(raw: string): string {
  const text = String(raw ?? "").trim();
  const match = /^(\d{1,2}):(\d{2})$/.exec(text);
  if (!match) return text;
  const hour = Number(match[1]);
  return hour <= 23 ? `${String(hour).padStart(2, "0")}:${match[2]}` : text;
}

/**
 * Who is looking after a block, set — or nobody, when the answer is a blank.
 *
 * The owner is a pair of hands rather than a payer, so this touches no money and no scope: the block
 * stays on the same day, in the same row, costing the same to the same people, with one name attached
 * to the question "who is doing something about this". An empty id MEANS nobody rather than "leave it
 * as it was", because un-assigning somebody is a real thing to want when they drop out.
 */
export function withOwner(pack: TripPack, ref: BlockRef, ownerId: string, expectId?: string): OwnerOutcome {
  const found = locateBlock(pack, ref);
  if (!found) return { ok: false, why: "no-block" };
  if (expectId && found.block.id !== expectId) return { ok: false, why: "moved" };

  const block: TripItem = { ...found.block };
  const owner = String(ownerId ?? "").trim();
  if (owner) block.owner = owner;
  else delete block.owner;

  return { ok: true, pack: replaceBlock(pack, ref, block), block, owner };
}

/**
 * When a block is, set — and the row it belongs in moved with it.
 *
 * This is the ONE place a time is allowed to decide a slot, and it is the quick path: somebody looking
 * at the board says "that is at seven" and the block goes to the evening, because the time was the only
 * question they were asked. The Days page asks both questions with both answers on screen, and there
 * the slot somebody chose is honoured — an editor that quietly overrode a field the person can see
 * would be the app arguing with its own form.
 *
 * Three cases, and the difference between them is the whole rule:
 *   a time the app can read    → that time, and the row it falls in
 *   no time at all             → Anytime, which is what "no time of its own" means here
 *   a time it cannot read      → the words are kept and the row is left alone, because "after lunch"
 *                                says nothing the app can use and guessing would move somebody's block
 */
export function withTime(pack: TripPack, ref: BlockRef, raw: string, expectId?: string): TimeOutcome {
  const found = locateBlock(pack, ref);
  if (!found) return { ok: false, why: "no-block" };
  if (expectId && found.block.id !== expectId) return { ok: false, why: "moved" };

  const time = normaliseTime(raw);
  const slot = slotForTime(time);
  const block: TripItem = { ...found.block };

  if (!time) {
    delete block.time;
    delete block.slot;
  } else {
    block.time = time;
    if (slot) block.slot = slot;
    // A valid time is the placement, so an old manually chosen slot must not keep the block in
    // another period. Unreadable descriptive text remains verbatim and leaves its selected slot.
    else if (/^\d{1,2}:\d{2}$/.test(time)) delete block.slot;
  }

  return { ok: true, pack: replaceBlock(pack, ref, block), block, time, slot };
}

/**
 * A block's identity.
 *
 * Not derived from its position or its label: a block that is renamed or moved is the same block, and
 * anything that has been said about it — who is in it, what it costs — stays with it. Only ever
 * minted where there is no id, which is why the model tolerates a plan that predates them.
 */
export function newBlockId(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  return `block-${uuid ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
}
