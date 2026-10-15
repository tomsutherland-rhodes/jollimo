import { addDays, todayISO } from "./dates";
import { eventsFor, type PlannerEvent } from "./events";
import { moduleFor, type PlanBlock, type PlanDay } from "./modules";

// The whole planning life, in one object.
//
// Everything else in this app is scoped to ONE event: a page opens an event and renders its plan. The
// calendar is the first surface that has to answer a different question — "what is all of this,
// together?" — and this is where that answer is assembled, once, so the page above it renders and
// decides nothing.
//
// It reads each event's plan through its own module (see EventModule.plan in lib/modules.ts) rather
// than reaching into `data`. The registry is the only thing that knows a module exists; this file is
// the only thing that knows a person has several events.
//
// The two gaps it counts are the two the board already counts, computed the same way and for the same
// reason:
//
//   nobody looking after it     a block with no owner id. An ownerless block is the one that does not
//                              happen. Lodging is excluded and the engine is why: a room has no owner
//                              field at all, so counting nights as "nobody has taken this on" would
//                              invent a gap that cannot be filled.
//   nobody has said            a block the plan has people down for where somebody has not answered.
//                              The money on it is still moving until they do.
//
// A block can be both, and is then listed in both — they are different jobs, not two states of one.

export interface CockpitBlock extends PlanBlock {
  eventId: string;
  eventName: string;
  /** The event's module key, for the pill and the span's colour. */
  module: string;
  /** The calendar date this block falls on. */
  date: string;
  /** Which day of its event, 0-based. */
  dayIndex: number;
}

export interface CockpitDay {
  date: string;
  /** The events whose dates cover this day, soonest first. */
  events: PlannerEvent[];
  /**
   * The plan's own day, for each event that has one on this date.
   *
   * Separate from `blocks` because a day has a name of its own — "First base", "Lisbon" — and an
   * agenda that showed only blocks would lose the half of it a person recognises.
   */
  days: { event: PlannerEvent; plan: PlanDay }[];
  /** Every event's blocks on this day, in the day's own reading order. */
  blocks: CockpitBlock[];
  /** How many of those blocks nobody has taken on, and how many people have said nothing. */
  unowned: number;
  waiting: number;
}

export interface Cockpit {
  today: string;
  /** Everything this person owns or was asked to help with, soonest first. */
  events: PlannerEvent[];
  byDate: Map<string, CockpitDay>;
  /** Every block nobody has taken on, soonest first. */
  unowned: CockpitBlock[];
  /** Every block somebody has not answered about, soonest first. */
  unanswered: CockpitBlock[];
  totals: { events: number; blocks: number; unowned: number; waiting: number };
}

/**
 * Everything a person is planning, by date.
 *
 * All of their events, not just the ones in the month on screen: the month is the page's business and
 * the two lists at the bottom are deliberately not limited to it — "nobody has said whether they are
 * in" is not a question about October. There are a handful of events per person, and this reads the
 * plans of all of them.
 */
export async function cockpitFor(
  accountId: string,
  email: string,
  today: string = todayISO(),
): Promise<Cockpit> {
  const events = await eventsFor(accountId, email);
  const byDate = new Map<string, CockpitDay>();
  const unowned: CockpitBlock[] = [];
  const unanswered: CockpitBlock[] = [];
  let blocks = 0;

  const dayFor = (date: string): CockpitDay => {
    const found = byDate.get(date);
    if (found) return found;
    const day: CockpitDay = { date, events: [], days: [], blocks: [], unowned: 0, waiting: 0 };
    byDate.set(date, day);
    return day;
  };

  for (const event of events) {
    // The event's own dates decide the span. A plan longer than the event is not drawn past its last
    // day, which is the same rule packFor() follows: the length comes from the event, so a plan
    // cannot outlive the dates it belongs to.
    const length = Math.max(1, event.days);

    for (let i = 0; i < length; i += 1) {
      const day = dayFor(addDays(event.date, i));
      if (!day.events.some((e) => e.id === event.id)) day.events.push(event);
    }

    const plan = moduleFor(event.module)?.plan?.({ data: event.data }) ?? [];
    for (const planDay of plan) {
      if (planDay.index < 0 || planDay.index >= length) continue;
      const date = addDays(event.date, planDay.index);
      const day = dayFor(date);
      day.days.push({ event, plan: planDay });

      for (const block of planDay.blocks) {
        const row: CockpitBlock = {
          ...block,
          eventId: event.id,
          eventName: event.name,
          module: event.module,
          date,
          dayIndex: planDay.index,
        };
        day.blocks.push(row);
        blocks += 1;

        if (isUnowned(row)) {
          day.unowned += 1;
          unowned.push(row);
        }
        if (row.waiting > 0) {
          day.waiting += row.waiting;
          unanswered.push(row);
        }
      }
    }
  }

  unowned.sort(byWhen);
  unanswered.sort(byWhen);

  return {
    today,
    events,
    byDate,
    unowned,
    unanswered,
    totals: {
      events: events.length,
      blocks,
      unowned: unowned.length,
      waiting: unanswered.reduce((total, block) => total + block.waiting, 0),
    },
  };
}

/**
 * Nobody has taken this on.
 *
 * Exported because the page says the same sentence the board says, and it should be the same test:
 * a block's own owner id, and never a night's lodging.
 */
export function isUnowned(block: { lodging?: boolean; ownerId?: string | null }): boolean {
  return !block.lodging && !block.ownerId;
}

/** Soonest first, and within a day by event, so two events' rows do not interleave. */
function byWhen(a: CockpitBlock, b: CockpitBlock): number {
  return a.date.localeCompare(b.date) || a.eventName.localeCompare(b.eventName);
}
