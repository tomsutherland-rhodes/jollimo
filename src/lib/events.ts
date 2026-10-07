import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import type { Account, ChatMessage, Event, Fee, Guest, Meeting, Message, MoneyLine, Person, PlanB, RunningOrderItem, Seat, SeatKey, ShoppingLine, Stage, Step, Supplier, TicketTier, WeeklyChoice } from "@/lib/types";
import { STAGES } from "@/lib/types";
import { getStore } from "@/lib/store";
import { getSession, type Session } from "@/lib/auth";
import { daysToGo, dayNumber, daySpan, isFinished } from "@/lib/dates";
import { buildWorkers, findWorker, workerLabel, type Worker } from "@/lib/work";
import { chatFor } from "@/lib/chat";
import { droppedSteps, liveSteps } from "@/lib/steps";
// orderDay answers a different question from the dayOf this file computes for the bundle, which is
// which day of a multi-day event today is. Two good names for two different things, so one is aliased.
import { seatRank } from "@/lib/seats";
import { dayOf as orderDay } from "@/lib/order";

export interface Bundle {
  session: Session;
  event: Event;
  seats: Seat[];
  people: Person[];
  workers: Worker[];
  steps: Step[];
  /** Jobs this event decided not to do. Out of the way everywhere, but not gone: they can be put
   *  back, and they are how Jollimo learns what a committee always drops. */
  droppedSteps: Step[];
  money: MoneyLine[];
  meetings: Meeting[];
  guests: Guest[];
  suppliers: Supplier[];
  runningOrder: RunningOrderItem[];
  shopping: ShoppingLine[];
  planB: PlanB[];
  messages: Message[];
  /** The committee chat, oldest first. */
  chat: ChatMessage[];
  /** How many of those this viewer has not seen. */
  chatUnread: number;
  /** The owner's name. They do not always hold a seat, so the chat needs it from the account. */
  ownerName: string;
  /** The owner's account row. Where ticket money goes, so the ticketing page can say. */
  owner: Account | null;
  /** This viewer's own says in and says out for the week. Nobody else's. */
  choices: WeeklyChoice[];
  fee: Fee | null;
  ticketTiers: TicketTier[];
  toGo: number;
  /** Which day of a multi-day event today is, counting from one, or null when it is not running. */
  dayOf: number | null;
  /** How many days it runs for. One, for the usual kind of event. */
  dayCount: number;
  /** True from the day after the last day. On day two of three, this is false. */
  isOver: boolean;
  stage: Stage;
  readOnly: boolean;
  mySeats: SeatKey[];
  /** True when the viewer may run the event: the account that owns it, or somebody handed it. */
  isOwner: boolean;
  /** True only for the account that owns the event. The two things that spend that account's money —
   *  going live, which charges the card on file, and connecting Stripe, which decides whose account
   *  the ticket money reaches — are theirs and nobody else's, so the pages that offer them ask this
   *  rather than isOwner. */
  accountOwner: boolean;
}

// Every id in the site is a uuid, because they all come from newId(). Postgres will not compare
// a uuid column to anything that is not a uuid, so a made-up or mistyped id in a url has to be
// turned away here rather than thrown back by the database as a 500.
export function isEventId(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

// Who may open an event. The account that owns it, or a person with a login who holds a seat in it.
//
// This is a read, and it is reached from loadEvent, which generateMetadata calls. So it must
// not write. When someone was put in a seat after they had already signed in, it matches
// them by email and says so with needsAttach; the write itself belongs to attachLogin in
// lib/auth.ts, which runs at the action boundary or when a session is created.
export async function accessTo(eventId: string, session: Session): Promise<{ event: Event; isOwner: boolean; person: Person | null; needsAttach: boolean } | null> {
  if (!isEventId(eventId)) return null;
  const store = await getStore();
  const event = await store.get("events", eventId);
  if (!event) return null;
  if (event.accountId === session.account.id) return { event, isOwner: true, person: null, needsAttach: false };
  // Somebody the owner has handed the running of the event to counts as the owner from here on: the
  // roles, the event's own details, who is on it. This is the one place that decides, which is why
  // handing it over needs no change anywhere else. What it does not cover is spending the owner's
  // money, and the two places that do that check the account directly.
  const person = await store.findOne("people", { eventId, userId: session.account.id });
  if (person) return { event, isOwner: person.isAdmin === true, person, needsAttach: false };
  const byEmail = await store.findOne("people", { eventId, email: session.email.toLowerCase(), role: "seat" });
  if (byEmail) return { event, isOwner: byEmail.isAdmin === true, person: { ...byEmail, userId: session.account.id }, needsAttach: true };
  return null;
}

// The attach itself lives in lib/auth.ts with the rest of the session code, as attachLogin,
// so the email-link callback, /join and the action boundary all share one implementation.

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
  const { event, isOwner, person, needsAttach } = access;
  const store = await getStore();
  const w = { eventId };
  const [seats, people, steps, money, meetings, guests, suppliers, runningOrder, shopping, planB, messages, fee, choices, ticketTiers, room, owner] = await Promise.all([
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
    chatFor(eventId, session.account.id),
    store.get("accounts", event.accountId),
  ]);
  const { chat, read: chatRead } = room;
  // The attach write belongs to the action boundary, not to a render. This fills the gap in
  // memory so the page is right on the first look: their login counts for this view before
  // it is stored. See needsAttach in accessTo.
  const view = needsAttach && person
    ? people.map((p) => (p.id === person.id ? { ...p, userId: session.account.id } : p))
    : people;
  const toGo = daysToGo(event.date);
  // An event can run over more than one day, so "days to go" is not the whole story: on the second
  // morning of a three-day festival the countdown has gone negative while the thing is still on.
  const dayOf = dayNumber(event.date, event.endDate);
  const dayCount = daySpan(event.date, event.endDate);
  const isOver = isFinished(event.date, event.endDate);
  // Timestamps come back in two shapes, "...Z" from this app and "...+00:00" from Postgres, so
  // anything that compares them compares dates, never the strings.
  const since = chatRead ? new Date(chatRead.lastReadAt).getTime() : 0;
  const chatUnread = chat.filter((c) => new Date(c.createdAt).getTime() > since).length;
  const mySeats = isOwner
    ? seats.filter((s) => s.mode !== "off").map((s) => s.key)
    : seats.filter((s) => person && s.personIds.includes(person.id)).map((s) => s.key);
  return {
    session,
    event,
    seats: seats.sort((a, b) => seatRank(a.key) - seatRank(b.key)),
    people: view,
    workers: buildWorkers(event, view, seats),
    steps: liveSteps(steps).sort((a, b) => b.dueDay - a.dueDay),
    droppedSteps: droppedSteps(steps).sort((a, b) => b.dueDay - a.dueDay),
    money,
    meetings: meetings.sort((a, b) => a.date.localeCompare(b.date)),
    guests: guests.sort((a, b) => surname(a.name).localeCompare(surname(b.name))),
    suppliers,
    runningOrder: runningOrder.sort((a, b) => orderDay(a, dayCount) - orderDay(b, dayCount) || a.time.localeCompare(b.time) || a.sortKey - b.sortKey),
    shopping,
    planB,
    messages: messages.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    chat: chat.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()),
    chatUnread,
    ownerName: owner?.name || "The organiser",
    owner: owner ?? null,
    choices: choices.sort((a, b) => a.position - b.position),
    fee: fee ?? null,
    ticketTiers,
    toGo,
    /** Which day of a multi-day event today is, counting from one, or null when it is not running. */
    dayOf,
    /** How many days it runs for. One, for the usual kind of event. */
    dayCount,
    /** True from the day after the last day. On day two of three, this is false. */
    isOver,
    stage: stageFor(event, steps, toGo, isOver),
    readOnly: event.trialState === "read_only" || event.closedAt !== null,
    mySeats,
    isOwner,
    accountOwner: event.accountId === session.account.id,
  };
}

export function surname(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] + " " + parts.slice(0, -1).join(" ") : name;
}

// Where Joe is on the path. The first stage with something still to do, or the day, or after.
export function stageFor(event: Event, steps: Step[], toGo: number, isOver = toGo < 0): Stage {
  if (event.closedAt) return "after";
  // The day of, and every day of it while it is still running. A three-day festival is at the day
  // stage on its second morning, not after it.
  if (isOver) return "after";
  if (toGo <= 0) return "day";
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

// Who said it, in the same shape the work page uses: the name first, then the seat they hold.
// Nothing is written onto a chat row but the account id, so renaming someone, or moving them to
// another seat, corrects the whole history at once instead of leaving a frozen label behind.
export function chatAuthor(b: Bundle, userId: string): string {
  const worker = findWorker(b.workers, userId);
  if (worker) return workerLabel(worker);
  return userId === b.event.accountId ? b.ownerName : "Someone";
}
