import { redirect } from "next/navigation";
import { getSession, type Session } from "./auth";
import { getStore } from "./store";
import type { EventTypeKey } from "./types";

// The site owner's view of every event being planned.
//
// What this may show: who owns an event, when it is, how far through its steps it
// is, and when it was last touched. That is enough to spot a stalled event or a
// customer who needs a nudge.
//
// What this deliberately never receives: guest lists, money lines, suppliers,
// meetings, messages, step wording, notes, venue, headcount, budget. Not filtered
// out of a wider read -- never fetched. That is what makes it possible to tell a
// customer their event data stays private, so treat this file as the boundary.
//
// The loader reads rows through the store because that is the only abstraction
// that works for both Supabase and a local machine, but it reduces them to counts
// here and returns AdminEventRow, which has no field for any of the private
// columns. The page cannot render a title it never receives. Keep it that way:
// if you add a field to AdminEventRow, you are choosing to widen what the owner
// can see about someone else's event.

export interface AdminEventRow {
  id: string;
  name: string;
  type: EventTypeKey;
  date: string;
  startedAt: string;
  ownerName: string;
  ownerEmail: string;
  stepsTotal: number;
  stepsDone: number;
  onTheCommittee: number;
  lastTickAt: string | null;
}

export function isAdmin(session: Session): boolean {
  return session.account.isAdmin === true;
}

// Server side, before any data is read. A hidden nav link is not a permission.
export async function requireAdmin(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!isAdmin(session)) redirect("/");
  return session;
}

export async function adminEventRows(): Promise<AdminEventRow[]> {
  const store = await getStore();
  const [events, accounts, steps, people] = await Promise.all([
    store.list("events"),
    store.list("accounts"),
    store.list("steps"),
    store.list("people", { role: "seat" }),
  ]);

  const byEvent = new Map<string, { total: number; done: number; lastTickAt: string | null }>();
  for (const s of steps) {
    // Count only. The title and note are deliberately dropped on the floor here.
    const cur = byEvent.get(s.eventId) ?? { total: 0, done: 0, lastTickAt: null };
    cur.total += 1;
    if (s.done) {
      cur.done += 1;
      if (s.doneAt && (!cur.lastTickAt || s.doneAt > cur.lastTickAt)) cur.lastTickAt = s.doneAt;
    }
    byEvent.set(s.eventId, cur);
  }

  const committee = new Map<string, number>();
  for (const p of people) committee.set(p.eventId, (committee.get(p.eventId) ?? 0) + 1);

  const rows = events.map((e) => {
    const owner = accounts.find((a) => a.id === e.accountId);
    const agg = byEvent.get(e.id) ?? { total: 0, done: 0, lastTickAt: null };
    return {
      id: e.id,
      name: e.name,
      type: e.type,
      date: e.date,
      startedAt: e.createdAt,
      // A deleted account should not blank the row, and should not leak an id either.
      ownerName: owner?.name ?? "unknown",
      ownerEmail: owner?.email ?? "",
      stepsTotal: agg.total,
      stepsDone: agg.done,
      onTheCommittee: committee.get(e.id) ?? 0,
      lastTickAt: agg.lastTickAt,
    } satisfies AdminEventRow;
  });

  // Soonest first. Past events sink so what is coming stays at the top.
  return rows.sort((a, z) => {
    const today = new Date().toISOString().slice(0, 10);
    const az = a.date >= today, zz = z.date >= today;
    if (az !== zz) return az ? -1 : 1;
    return az ? a.date.localeCompare(z.date) : z.date.localeCompare(a.date);
  });
}