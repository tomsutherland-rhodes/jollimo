import { seatLabel } from "@/lib/seats";
import type { Event, Person, Seat, SeatKey, Step } from "@/lib/types";

// Who did the work, worked out fresh every time the page draws.
//
// A step only ever stores doneByUserId. The name and the role are resolved here, at
// read time, and never written down. That way a rename, or Sage moving from comms to
// secretary, updates every past entry too — there is no frozen label to go stale.

export interface Worker {
  userId: string;
  name: string;
  /** The seat this person fills on this event. Suppliers and helpers have none. */
  roleKey: SeatKey | null;
  roleName: string | null;
  /** True when this person owns the event, whoever holds the chair. */
  isOwner: boolean;
}

export function buildWorkers(event: Event, people: Person[], seats: Seat[]): Worker[] {
  const workers: Worker[] = [];
  for (const p of people) {
    if (!p.userId) continue; // no login, so can never be the actor of a tick
    const seat = seats.find((s) => (s.personIds ?? []).includes(p.id)) ?? null;
    workers.push({
      userId: p.userId,
      name: p.name,
      roleKey: seat ? seat.key : null,
      roleName: seat ? seatLabel(seats, seat.key) : null,
      isOwner: p.userId === event.accountId,
    });
  }
  return workers.sort((a, b) => a.name.localeCompare(b.name));
}

export function findWorker(workers: Worker[], userId: string | null | undefined): Worker | null {
  if (!userId) return null;
  return workers.find((w) => w.userId === userId) ?? null;
}

// "Sage · Communications" for display. Name first, because the name is who we are
// asking about. No filler word when there is no seat — an empty role is information.
export function workerLabel(w: Worker | null): string {
  if (!w) return "";
  return w.roleName ? `${w.name} · ${w.roleName}` : w.name;
}

export function timeLabel(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Singapore",
  });
}

// --- the two views of the same work -----------------------------------------

export interface DoneByPerson {
  worker: Worker;
  steps: Step[];
}

/** Everything each person actually did. Only steps carrying a doneByUserId. */
export function doneByPerson(steps: Step[], workers: Worker[]): DoneByPerson[] {
  const out: DoneByPerson[] = [];
  for (const w of workers) {
    const mine = steps.filter((s) => s.done && s.doneByUserId === w.userId);
    if (mine.length) out.push({ worker: w, steps: mine });
  }
  return out;
}

export interface RoleBucket {
  roleKey: SeatKey | null;
  roleName: string;
  /** Whoever fills this seat and can be credited, if anyone has signed in. */
  worker: Worker | null;
  /**
   * Everyone named on this seat, linked or not. Somebody who put their name down but
   * has not accepted their login is not "nobody", and reading it that way would be
   * both wrong and a bit insulting to the person who typed it in.
   */
  named: string[];
  open: Step[];
  done: Step[];
}

/** Who has put their name to each seat, whether or not they have a login yet. */
export function namedOnSeats(people: Person[], seats: Seat[]): Map<SeatKey, string[]> {
  const byId = new Map(people.map((p) => [p.id, p.name]));
  const out = new Map<SeatKey, string[]>();
  for (const s of seats) out.set(s.key, (s.personIds ?? []).map((id) => byId.get(id)).filter((n): n is string => !!n));
  return out;
}

/**
 * What is outstanding, grouped by the role that owns it.
 *
 * Every step already carries a seatKey, so "what is still owed and by whom" needs no
 * assignment column at all. This is the view that answers "is the work actually
 * happening" — a bucket with nobody in it is the thing worth seeing.
 */
export function bucketByRole(steps: Step[], workers: Worker[], named: Map<SeatKey, string[]>, seats: Seat[]): RoleBucket[] {
  const keys: (SeatKey | null)[] = [...new Set(steps.map((s) => s.seatKey ?? null))];
  return keys
    .map((roleKey) => ({
      roleKey,
      roleName: roleKey ? seatLabel(seats, roleKey) : "No role",
      worker: roleKey ? workers.find((w) => w.roleKey === roleKey) ?? null : null,
      named: roleKey ? named.get(roleKey) ?? [] : [],
      open: steps.filter((s) => !s.done && (s.seatKey ?? null) === roleKey),
      done: steps.filter((s) => s.done && (s.seatKey ?? null) === roleKey),
    }))
    .sort((a, b) => b.open.length - a.open.length || a.roleName.localeCompare(b.roleName));
}

export function outstanding(steps: Step[]): Step[] {
  return steps.filter((s) => !s.done);
}