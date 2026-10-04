import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import type { Event, Fee, Guest, Meeting, Message, MoneyLine, Person, PlanB, RunningOrderItem, Seat, SeatKey, ShoppingLine, Stage, Step, Supplier, TicketTier, WeeklyChoice } from "@/lib/types";
import { STAGES } from "@/lib/types";
import { getStore } from "@/lib/store";
import { getSession, type Session } from "@/lib/auth";
import { daysToGo } from "@/lib/dates";
import { buildWorkers, type Worker } from "@/lib/work";

export interface Bundle {
  session: Session;
  event: Event;
  seats: Seat[];
  people: Person[];
  workers: Worker[];
  steps: Step[];
  money: MoneyLine[];
  meetings: Meeting[];
  guests: Guest[];
  suppliers: Supplier[];
  runningOrder: RunningOrderItem[];
  shopping: ShoppingLine[];
  planB: PlanB[];
  messages: Message[];
  /** This viewer's own says in and says out for the week. Nobody else's. */
  choices: WeeklyChoice[];
  fee: Fee | null;
  ticketTiers: TicketTier[];
  toGo: number;
  stage: Stage;
  readOnly: boolean;
  mySeats: SeatKey[];
  isOwner: boolean;
}

// Who may open an event. The account that owns it, or a person with a login who holds a seat in it.
export async function accessTo(eventId: string, session: Session): Promise<{ event: Event; isOwner: boolean; person: Person | null } | null> {
  const store = await getStore();
  const event = await store.get("events", eventId);
  if (!event) return null;
  if (event.accountId === session.account.id) return { event, isOwner: true, person: null };
  const person = await store.findOne("people", { eventId, userId: session.account.id });
  if (person) return { event, isOwner: false, person };
  // Put in a seat after they had already signed in. Match by email and attach the login now.
  const byEmail = await store.findOne("people", { eventId, email: session.email.toLowerCase(), role: "seat" });
  if (byEmail) {
    await store.update("people", byEmail.id, { userId: session.account.id });
    return { event, isOwner: false, person: { ...byEmail, userId: session.account.id } };
  }
  return null;
}

// Every event this login may see: the ones it owns, plus the ones it holds a seat on.
// The dashboard used to ask only for owned events, which is why a volunteer like Sage
// signed in and saw nothing at all.
export async function accessibleEvents(session: Session): Promise<Event[]> {
  const store = await getStore();
  const owned = await store.list("events", { accountId: session.account.id });
  const seen = new Map<string, Event>(owned.map((e) => [e.id, e]));
  const links = await store.list("people", { userId: session.account.id });
  for (const p of links) {
    if (seen.has(p.eventId)) continue;
    const e = await store.get("events", p.eventId);
    if (e) seen.set(e.id, e);
  }
  return [...seen.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export const loadEvent = cache(loadEventUncached);

async function loadEventUncached(eventId: string): Promise<Bundle> {
  const session = await getSession();
  if (!session) redirect("/login");
  const access = await accessTo(eventId, session);
  if (!access) notFound();
  const { event, isOwner, person } = access;
  const store = await getStore();
  const w = { eventId };
  const [seats, people, steps, money, meetings, guests, suppliers, runningOrder, shopping, planB, messages, fee, choices, ticketTiers] = await Promise.all([
    store.list("seats", w),
    store.list("people", w),
    store.list("steps", w),
    store.list("money_lines", w),
    store.list("meetings", w),
    store.list("guests", w),
    store.list("suppliers", w),
    store.list("running_order", w),
    store.list("shopping_lines", w),
    store.list("plan_b", w),
    store.list("messages", w),
    store.findOne("fees", w),
    store.list("weekly_choices", { eventId, userId: session.account.id }),
    store.list("ticket_tiers", w),
  ]);
  const toGo = daysToGo(event.date);
  const mySeats = isOwner
    ? seats.filter((s) => s.mode !== "off").map((s) => s.key)
    : seats.filter((s) => person && s.personIds.includes(person.id)).map((s) => s.key);
  return {
    session,
    event,
    seats: seats.sort((a, b) => seatOrder(a.key) - seatOrder(b.key)),
    people,
    workers: buildWorkers(event, people, seats),
    steps: steps.sort((a, b) => b.dueDay - a.dueDay),
    money,
    meetings: meetings.sort((a, b) => a.date.localeCompare(b.date)),
    guests: guests.sort((a, b) => surname(a.name).localeCompare(surname(b.name))),
    suppliers,
    runningOrder: runningOrder.sort((a, b) => a.time.localeCompare(b.time) || a.sortKey - b.sortKey),
    shopping,
    planB,
    messages: messages.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    choices: choices.sort((a, b) => a.position - b.position),
    fee: fee ?? null,
    ticketTiers,
    toGo,
    stage: stageFor(event, steps, toGo),
    readOnly: event.trialState === "read_only" || event.closedAt !== null,
    mySeats,
    isOwner,
  };
}

function seatOrder(k: SeatKey): number {
  const order: SeatKey[] = ["chair", "secretary", "treasurer", "safety", "ops", "comms", "catering", "programme", "sponsorship", "volunteers"];
  return order.indexOf(k);
}

export function surname(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] + " " + parts.slice(0, -1).join(" ") : name;
}

// Where Joe is on the path. The first stage with something still to do, or the day, or after.
export function stageFor(event: Event, steps: Step[], toGo: number): Stage {
  if (event.closedAt) return "after";
  if (toGo < 0) return "after";
  if (toGo === 0) return "day";
  for (const s of STAGES) {
    if (s === "day" || s === "after") continue;
    const open = steps.filter((x) => x.stage === s && !x.done && x.dueDay > 0);
    if (open.length) return s;
  }
  return toGo <= 1 ? "day" : "invite";
}

export const STAGE_LABEL: Record<Stage, { name: string; when: string }> = {
  start: { name: "Start", when: "Day 1" },
  plan: { name: "Plan", when: "Weeks out" },
  money: { name: "Money", when: "Weeks out" },
  people: { name: "People", when: "Day 30" },
  invite: { name: "Invite", when: "Day 21" },
  day: { name: "The day", when: "Day 0" },
  after: { name: "After", when: "Day +7" },
};

// The three things to do this week.
//
// Jollimo's own guess is the due-date sort: overdue first, then soonest. Anything the
// viewer has decided for themselves comes ahead of that guess, in the order they put
// it, and anything they have explicitly pushed out is left out entirely. If they have
// said nothing, this is exactly the list it always was.
export function thisWeek(steps: Step[], toGo: number, seats?: SeatKey[], choices: WeeklyChoice[] = []): Step[] {
  const said = new Map(choices.map((c) => [c.stepId, c]));
  let open = steps.filter((s) => !s.done && said.get(s.id)?.picked !== false);
  if (seats && seats.length) open = open.filter((s) => seats.includes(s.seatKey));

  // A deliberate pick is kept whatever the due date thinks. I said I would do it this week.
  const chosen = open
    .filter((s) => said.get(s.id)?.picked === true)
    .sort((a, b) => (said.get(a.id)?.position ?? 0) - (said.get(b.id)?.position ?? 0));
  const taken = new Set(chosen.map((s) => s.id));

  const pool = open.filter((s) => {
    if (taken.has(s.id)) return false;
    return toGo >= 0 ? s.dueDay >= 0 : s.dueDay < 0;
  });
  const filler = pool
    .map((s) => ({ s, gap: toGo - s.dueDay })) // positive means still time, negative means overdue
    .sort((a, b) => a.gap - b.gap)
    .map((x) => x.s);

  return [...chosen, ...filler].slice(0, 3);
}

export function personName(people: Person[], id: string): string {
  return people.find((p) => p.id === id)?.name ?? "Someone";
}
