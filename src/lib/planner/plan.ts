import type { EventPlanInput, PlanBlock, PlanDay } from "@/lib/modules";
import { blockSlot, rowOrder } from "./blocks";
import { scopedIds, stillToAnswer, type PartyScope } from "./money";
import { rosterFor, scopeFor } from "./sets";
import { isSlot, type TripDay, type TripItem, type TripLodging, type TripPack } from "./types";

// A travel plan, read by something that is not travel.
//
// The calendar is the first reader that is not the module that wrote the plan. 0032 says `data` is
// never read except by the module that wrote it, and this file is how that promise survives being
// read: the registry asks the module, the module reads its own pack here, and what comes back is
// plain — a label, when, who is looking after it, and two counts.
//
// The two counts are the same two the board's card carries, computed from the same helpers rather
// than from a second opinion about what "waiting" means: stillToAnswer() over the block's own
// participant set, and an owner id that is missing. A block with nobody looking after it is the one
// that does not happen; a block somebody has not answered about is money that is still moving.
//
// Two things are deliberately NOT here:
//
//   the seeded fallback. fromEvent.ts will hand a plan to a page that renders one, inventing it from
//   the module's template when the event has nothing stored. A calendar must not: it would draw a
//   template as though it were a fact about somebody's weekend.
//
//   the tray. A block in pack.pool is on no day, so it is on no calendar cell, which is the same rule
//   the money follows and the tests already assert.

export function planDays({ data }: EventPlanInput): PlanDay[] {
  const pack = asPack(data);
  if (!pack) return [];

  const scope = scopeFor(pack);
  const names = new Map(rosterFor(pack).map((person) => [person.id, person.name]));

  return pack.days.map((day, index) => ({
    index,
    title: day.title ?? "",
    city: day.city ?? "",
    blocks: blocksOf(day, scope, names),
  }));
}

/** The day's blocks in the order somebody reads a day: by the clock, then by the part of it. */
function blocksOf(day: TripDay, scope: PartyScope, names: Map<string, string>): PlanBlock[] {
  const blocks = [
    ...(day.items ?? []).map((item) => blockOf(item, scope, names)),
    ...(day.lodging ? [lodgingBlock(day.lodging, scope)] : []),
  ];
  // Stable, so two blocks with neither a time nor a part keep the plan's own order.
  return blocks.sort(byWhen);
}

function byWhen(a: PlanBlock, b: PlanBlock): number {
  if (a.time && b.time) return a.time.localeCompare(b.time);
  if (a.time) return -1;
  if (b.time) return 1;
  return partOrder(a.part) - partOrder(b.part);
}

function partOrder(part?: string | null): number {
  return rowOrder(isSlot(part) ? part : null);
}

function blockOf(item: TripItem, scope: PartyScope, names: Map<string, string>): PlanBlock {
  const proposed = scopedIds(scope, item.participants);
  const ownerId = item.owner ?? null;

  return {
    id: item.id,
    label: item.label ?? "",
    time: item.time,
    // The stored slot, or the one the time implies — the same reading the board's rows make, so a
    // block cannot be in the evening here and the morning there.
    part: isSlot(item.slot) ? item.slot : blockSlot(item),
    cost: item.cost,
    ownerId,
    owner: ownerId ? (names.get(ownerId) ?? null) : null,
    people: proposed.length,
    waiting: stillToAnswer(scope, proposed, item.answers).length,
  };
}

/**
 * A night, as a block on the day it starts.
 *
 * Lodging is a block the plan counts and the money divides — the board puts it in the same answerable
 * set as everything else — but it has NO OWNER in the engine: nobody is "looking after" the fact
 * that you are sleeping somewhere. So it carries no owner id and is never counted among the things
 * nobody has taken on, which is exactly how the board counts them.
 */
function lodgingBlock(lodging: TripLodging, scope: PartyScope): PlanBlock {
  const proposed = scopedIds(scope, lodging.participants);
  return {
    label: lodging.place || "Somewhere to sleep",
    part: null,
    cost: lodging.cost,
    lodging: true,
    ownerId: null,
    owner: null,
    people: proposed.length,
    waiting: stillToAnswer(scope, proposed, lodging.answers).length,
  };
}

/**
 * The stored value, if it is a pack with days in it.
 *
 * Anything else — nothing stored, a shape from a module that builds nothing, a row written before
 * 0032 — reads as "this plan has no days", which the calendar draws as an event with dates and no
 * blocks. That is a true statement about the row, and the alternative is inventing one.
 */
function asPack(data: unknown): TripPack | null {
  if (!data || typeof data !== "object") return null;
  const days = (data as TripPack).days;
  if (!Array.isArray(days)) return null;
  return { ...(data as TripPack), days: days.filter((day): day is TripDay => !!day && typeof day === "object") };
}
