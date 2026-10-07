"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Currency, Event, MoneyDirection, SeatKey, SeatMode, Step, Supplier } from "@/lib/types";
import { CURRENCIES, SEAT_KEYS, SEAT_MODES, STAGES, EVENT_TYPE_KEYS, type CoreSeatKey, type Stage } from "@/lib/types";
import { getStore, newId, newToken, now } from "@/lib/store";
import { requireSession, attachLogin } from "@/lib/auth";
import { accessTo, isEventId, personName } from "@/lib/events";
import { committeeName } from "@/lib/committee";
import { knowledgeFor, catalogue, SEATS, isCoreSeat } from "@/lib/knowledge";
import { seatLabel, seatLabelLower, seatJob } from "@/lib/seats";
import { shoppingFromRules } from "@/lib/quantities";
import { appUrl, sendMessage } from "@/lib/mail";
import { chargeFee, retryFee, cardSetupUrl, stripeConfigured, hasCard } from "@/lib/fee";
import { connectConfigured, connectOnboardingUrl } from "@/lib/connect";
import { longDate, clockTime, daySpan } from "@/lib/dates";
import { sectionOf, sectionsFor } from "@/lib/order";
import { defaultBrief, sponsorBrief } from "@/lib/briefs";
import { removeTier as removeTierRow, saveTier as saveTierRow, toggleTicketCheckedIn, refundOrder as refundOrderRow } from "@/lib/ticketing";
import { joinLink } from "@/lib/join";
import { chatRecipients, markChatRead as markChatReadRow, notifyChat, postChat } from "@/lib/chat";

// Every change to an event comes through here. Each one checks who is asking and whether the
// event is read-only.

// A refusal is not a crash. The old code threw a plain Error, which reached the person as a 500
// with nothing in it, and in a production build a thrown message does not survive the trip to the
// browser anyway. So a refusal goes back to the event with the reason on it, which the page shows
// as a toast.
function refuse(eventId: string, message: string): never {
  redirect(`/e/${eventId}?msg=${encodeURIComponent(message)}`);
}

async function open(eventId: string, allowReadOnly = false) {
  const session = await requireSession();
  const access = await accessTo(eventId, session);
  if (!access) refuse(eventId, "That event is not yours to open.");
  const { event } = access;
  if (!allowReadOnly && (event.trialState === "read_only" || event.closedAt)) {
    refuse(eventId, event.closedAt ? "This event is closed." : "The card on file needs fixing first, so this event is read-only.");
  }
  const store = await getStore();
  // Every change to an event comes through here, and this is the one write that must never
  // happen during a page render: someone who was put in a seat after they had already
  // signed in gets their login attached the first time they touch the event.
  // See accessTo in lib/events.ts and attachLogin in lib/auth.ts.
  if (access.needsAttach) await attachLogin(session, eventId);
  return { session, event, store, isOwner: access.isOwner };
}

// Working on an event is what holding a seat is for: the treasurer keeps the money, comms sends
// the invitations, whoever is on the door ticks people in. Three things are not work, they are
// the owner's, and they are the three that can cost somebody money or change who is on the
// committee: the event's own details, the moment it goes live (which charges the fee), and the
// seats themselves. This is how a call site says so, and it reads better there than a third
// boolean argument would.
async function openAsOwner(eventId: string, allowReadOnly = false) {
  const ctx = await open(eventId, allowReadOnly);
  if (!ctx.isOwner) refuse(eventId, "Only the organiser can do that.");
  return ctx;
}

// Spending the owner's money is the owner's, and nobody else's.
//
// openAsOwner above covers running the event, which an admin can be handed. It deliberately does not
// cover the two things that cost somebody money or decide where money lands: going live, which
// charges the card on file, and connecting Stripe, which decides whose account the ticket money
// reaches. An admin is running an event; they are not the account holder, and these two are not the
// event's to give away.
async function openAsAccountOwner(eventId: string, allowReadOnly = false) {
  const ctx = await open(eventId, allowReadOnly);
  const { event, session } = ctx;
  if (event.accountId !== session.account.id) {
    refuse(eventId, "That is the organiser's own account to do, not the event's: it spends their money.");
  }
  return ctx;
}

function done(eventId: string, path = "", msg?: string) {
  revalidatePath(`/e/${eventId}`, "layout");
  if (path) redirect(`/e/${eventId}/${path}${msg ? `?msg=${encodeURIComponent(msg)}` : ""}`);
}

/** Trimmed, and capped. Every free-text field goes through here, so one place decides how long
 *  anything is allowed to be rather than each action trimming some fields and not others. */
function str(fd: FormData, k: string, max = 8000): string {
  return String(fd.get(k) ?? "").trim().slice(0, max);
}
function num(fd: FormData, k: string): number {
  const n = parseFloat(String(fd.get(k) ?? "0").replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/** A date input that was left blank means "none", not today. Anything not YYYY-MM-DD is refused. */
function isoDate(fd: FormData, k: string): string | null {
  const v = str(fd, k);
  if (!v) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

/** "18:30", or null. Guards the stored value because it is printed to guests as-is. */
function clock(fd: FormData, k: string): string | null {
  const v = str(fd, k);
  const m = /^(\d{1,2}):(\d{2})$/.exec(v);
  if (!m) return null;
  const h = Number(m[1]);
  return h >= 0 && h <= 23 ? `${String(h).padStart(2, "0")}:${m[2]}` : null;
}
/**
 * The role a form is talking about, checked against this event's own seats rather than against
 * Jollimo's ten, so a role the committee made up is as usable as one of ours.
 *
 * A key that is not on the event falls back to the chair, which is what the old check did: a form
 * that arrives with nothing useful in it must not take a step or a money line down with it.
 */
async function seatOn(eventId: string, fd: FormData, k = "seat"): Promise<SeatKey> {
  const wanted = str(fd, k);
  const store = await getStore();
  const seats = await store.list("seats", { eventId });
  if (seats.some((s) => s.key === wanted)) return wanted;
  return seats.some((s) => s.key === "chair") ? "chair" : (seats[0]?.key ?? "chair");
}

// Steps are found by a stable key, never by their wording. The old code matched exact titles out
// of the knowledge base, so renaming "Approve the budget" silently stopped the automation that
// ticks it, with no error and nothing to notice. Rows stamped before keys existed are still
// matched on the title, so nothing stops working in the meantime. See migration 0017.
function openStepByKey(steps: Step[], key: string, fallbackTitle: string): Step | undefined {
  const byKey = steps.find((s) => s.stepKey === key);
  if (byKey) return byKey.done ? undefined : byKey;
  return steps.find((s) => !s.stepKey && s.title.startsWith(fallbackTitle) && !s.done);
}

// Steps

export async function toggleStep(eventId: string, stepId: string) {
  const { store, session } = await open(eventId);
  const s = await store.get("steps", stepId);
  if (!s || s.eventId !== eventId) return;
  // Unticking clears the actor too, so a step never keeps credit for work that was taken back.
  await store.update("steps", stepId, {
    done: !s.done,
    doneAt: s.done ? null : now(),
    doneByUserId: s.done ? null : session.account.id,
  });
  done(eventId, "", s.done ? "Undone" : "Done");
}

// Put a step in this week's three, or say plainly that it is not this week.
// Either way it is remembered, so the list stays edited rather than snapping back to
// whatever the due-date sort would have said.
export async function chooseThisWeek(eventId: string, stepId: string, fd: FormData) {
  const { store, session } = await open(eventId);
  const s = await store.get("steps", stepId);
  if (!s || s.eventId !== eventId) return;
  const picked = str(fd, "picked") === "yes";

  const existing = await store.findOne("weekly_choices", { eventId, stepId, userId: session.account.id });
  if (picked) {
    // Next free slot, so the order they put them in is the order they see.
    const mine = await store.list("weekly_choices", { eventId, userId: session.account.id });
    const position = existing ? existing.position : mine.filter((c) => c.picked).length;
    if (existing) await store.update("weekly_choices", existing.id, { picked: true, position });
    else await store.insert("weekly_choices", { id: newId(), eventId, stepId, userId: session.account.id, picked: true, position, createdAt: now() });
  } else if (existing) {
    await store.update("weekly_choices", existing.id, { picked: false });
  }
  done(eventId);
}

// Clear my say entirely and go back to Jollimo guessing. An escape hatch, because a
// "no" that is remembered forever can quietly hide something you actually need.
export async function resetMyWeek(eventId: string) {
  const { store, session } = await open(eventId);
  for (const c of await store.list("weekly_choices", { eventId, userId: session.account.id })) {
    await store.remove("weekly_choices", c.id);
  }
  done(eventId);
}

// Wording, and the three things a committee argues with Jollimo about: who the job belongs to, when
// it is due, and which part of the path it sits on.
//
// Only the fields the form actually sent are touched, so the small title-and-note form on the event
// home keeps working exactly as it did.
export async function saveStepText(eventId: string, stepId: string, fd: FormData) {
  const { store } = await open(eventId);
  const s = await store.get("steps", stepId);
  if (!s || s.eventId !== eventId) return;
  const patch: Partial<Step> = {};
  if (fd.has("title")) {
    const title = str(fd, "title");
    if (!title) return; // an empty step is a deleted step, and that is a different button
    patch.title = title;
  }
  if (fd.has("note")) patch.note = str(fd, "note");
  if (fd.has("seat")) patch.seatKey = await seatOn(eventId, fd);
  if (fd.has("stage")) {
    const wanted = str(fd, "stage") as Stage;
    if (STAGES.includes(wanted)) patch.stage = wanted;
  }
  const due = str(fd, "dueDay");
  if (due) patch.dueDay = Math.round(num(fd, "dueDay"));
  if (!Object.keys(patch).length) return;
  await store.update("steps", stepId, patch);
  done(eventId);
}

export async function addStep(eventId: string, fd: FormData) {
  const { store, event } = await open(eventId);
  const title = str(fd, "title");
  if (!title) return;
  const stage = (str(fd, "stage") || "plan") as Stage;
  const step: Step = {
    id: newId(),
    eventId,
    seatKey: await seatOn(eventId, fd),
    stage: STAGES.includes(stage) ? stage : "plan",
    title,
    note: str(fd, "note"),
    dueDay: Math.round(num(fd, "dueDay")) || Math.max(1, Math.min(7, Math.floor((Date.parse(event.date) - Date.now()) / 86400000))),
    done: false,
    doneAt: null,
    doneByUserId: null,
    source: "hand",
    link: null,
    stepKey: null,
    decision: "",
    createdAt: now(),
  };
  await store.insert("steps", step);
  done(eventId);
}

export async function saveStepDecision(eventId: string, stepId: string, fd: FormData) {
  const { store } = await open(eventId);
  const s = await store.get("steps", stepId);
  if (!s || s.eventId !== eventId) return;
  await store.update("steps", stepId, { decision: str(fd, "decision").slice(0, 500) });
  done(eventId);
}

// Not doing this after all. The row stays, out of the way, with the reason if one was given, and it
// can be put back from the same list.
//
// This is what a job Jollimo suggested gets instead of a delete button: Jollimo raised it, so
// Jollimo keeps it rather than pretending it never did. That is also what makes it possible to
// notice, later, that a committee always drops the same three things.
async function leaveOut(eventId: string, stepId: string, reason: string) {
  const { store } = await open(eventId);
  const s = await store.get("steps", stepId);
  if (!s || s.eventId !== eventId) return false;
  try {
    await store.update("steps", stepId, { droppedAt: now(), ...(reason ? { decision: reason.slice(0, 500) } : {}) });
  } catch {
    // The column arrives with migration 0021. Until somebody runs it, say so plainly rather than
    // throwing a 500 at the person who pressed the button.
    return false;
  }
  return true;
}

// These three read the event and the step out of the form rather than having them bound into the
// action. A bound action reaches the browser as an opaque reference that only the client bundle can
// resolve, so the form stops working the moment JavaScript does not: with the ids in the form, this
// is an ordinary action and the browser posts it by itself. That also makes it testable without a
// browser, which is how it was checked.
export async function dropStep(fd: FormData) {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return;
  const ok = await leaveOut(eventId, str(fd, "step"), str(fd, "reason", 500));
  if (!ok) return done(eventId, "", "Leaving a job out needs a database change that has not been run yet.");
  done(eventId);
}

export async function restoreStep(fd: FormData) {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return;
  const { store } = await open(eventId);
  const s = await store.get("steps", str(fd, "step"));
  if (!s || s.eventId !== eventId) return;
  await store.update("steps", s.id, { droppedAt: null });
  done(eventId);
}

export async function removeStep(eventId: string, stepId: string) {
  const { store } = await open(eventId);
  const s = await store.get("steps", stepId);
  if (!s || s.eventId !== eventId) return;
  // A job Jollimo wrote — stamped for this event, or taken from the catalogue by somebody — is never
  // deleted, only dropped: the row is what lets it come back, and what lets Jollimo notice that a
  // committee always drops the same three things. A job you wrote yourself is deleted outright,
  // because there is nothing of Jollimo's to keep.
  if (s.source !== "hand" && s.source !== "meeting") {
    // Dropped rather than deleted, with no reason given: the button for that is on the page.
    await leaveOut(eventId, stepId, "");
    return done(eventId);
  }
  await store.remove("steps", stepId);
  done(eventId);
}

// Special allocation, from the roles sheet. One dropdown, and two things it can do:
//
//   move|<stepId>   a job this event already has, handed to a different role
//   add|<title>     a job Jollimo knows about that this event does not have, taken on by this role
//
// A moved job keeps its stepKey, so it still knows what it is and which role it usually belongs to,
// and it can be handed back from that role's own dropdown. A job taken from the catalogue is marked
// as one: it is Jollimo's wording, so it gets left out rather than deleted, the same as a stamped one.
//
// The role comes from the form rather than the url, because the same action serves the dropdown on a
// role's row and the search results under the sheet.
export async function allocateStep(fd: FormData) {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return;
  const { store, event } = await openAsOwner(eventId);
  const seatKey = await seatOn(eventId, fd);
  const choice = str(fd, "step", 300);
  if (!choice) return;
  const cut = choice.indexOf("|");
  const how = cut < 0 ? choice : choice.slice(0, cut);
  const what = cut < 0 ? "" : choice.slice(cut + 1);

  if (how === "move") {
    const s = await store.get("steps", what);
    if (!s || s.eventId !== eventId) return;
    await store.update("steps", s.id, { seatKey });
    return done(eventId);
  }

  if (how === "add") {
    const t = catalogue(event.type, { ticketingOff: Boolean(event.ticketingOff) }).others.find((x) => x.title === what);
    if (!t) return;
    const step: Step = {
      id: newId(),
      eventId,
      seatKey,
      stage: t.stage,
      title: t.title,
      note: t.note,
      dueDay: Math.round(t.dueDay),
      done: false,
      doneAt: null,
      doneByUserId: null,
      source: "catalogue",
      stepKey: t.key ?? null,
      link: t.link ?? null,
      decision: "",
      createdAt: now(),
    };
    await store.insert("steps", step);
    return done(eventId);
  }

  done(eventId);
}

// Seats and people

export async function fillSeat(eventId: string, fd: FormData) {
  const { store, event, session } = await openAsOwner(eventId);
  const key = await seatOn(eventId, fd);
  const name = str(fd, "name");
  const email = str(fd, "email").toLowerCase();
  const phone = str(fd, "phone");
  if (!name) return;
  const s = await store.findOne("seats", { eventId, key });
  if (!s) return;
  let person = email ? await store.findOne("people", { eventId, email }) : null;
  if (!person) {
    person = await store.insert("people", { id: newId(), eventId, name, email, phone, role: "seat", userId: null, token: newToken(), createdAt: now() });
  } else {
    const upd: Record<string, string> = {};
    if (person.role !== "seat") upd.role = "seat";
    if (phone && phone !== person.phone) upd.phone = phone;
    if (Object.keys(upd).length) await store.update("people", person.id, upd);
  }
  if (!s.personIds.includes(person.id)) await store.update("seats", s.id, { personIds: [...s.personIds, person.id] });
  if (email) {
    // An invitation to help is also an invitation to join. One press signs them in, makes
    // their account if they have never been here, and lands them on this event. See lib/join.ts.
    // Without Supabase (on your own machine) there is nothing to sign in to, so the old
    // welcome page stays as the fallback.
    const join = await joinLink(email, `/e/${eventId}`);
    const link = join?.url ?? `${appUrl()}/welcome?next=${encodeURIComponent(`/e/${eventId}`)}`;
    // The seat row we already have is enough to resolve a renamed role, so the invitation uses the
    // name the organiser chose rather than Jollimo's name for the seat.
    const role = seatLabelLower([s], key);
    await sendMessage({
      eventId,
      kind: "seat",
      toName: name,
      toEmail: email,
      subject: `${event.name}. You are ${role}.`,
      body: `Hello ${name.split(" ")[0]},\n\n${session.account.name || "The organiser"} has put you in the ${role} seat for ${event.name} on ${longDate(event.date)}.\n\nHere is the job in plain words. ${seatJob(await store.list("seats", { eventId }), key)}\n\nPress the link below and you are in. No password, and no account to set up: it signs you in with this same email address and takes you straight to ${event.name}, where your first three things are waiting.\n\nJollimo`,
      link,
    });
  }
  done(eventId, "", "Added");
}

export async function leaveSeat(eventId: string, seatKey: SeatKey, personId: string) {
  const { store } = await openAsOwner(eventId);
  const s = await store.findOne("seats", { eventId, key: seatKey });
  if (!s) return;
  await store.update("seats", s.id, { personIds: s.personIds.filter((p) => p !== personId) });
  done(eventId, "", "Removed");
}

// A join link for one seat holder, to send yourself: WeChat, WhatsApp, a text message, or an
// email of your own. Same link Jollimo puts in the invitation, made on demand.
//
// On demand matters. An invite link creates an auth user, so making one for every name when
// the page draws would leave accounts behind for people nobody has asked yet.
export async function makeJoinLink(eventId: string, personId: string): Promise<{ ok: boolean; url?: string; reason?: string }> {
  const { store } = await open(eventId);
  const person = await store.get("people", personId);
  if (!person || person.eventId !== eventId) return { ok: false, reason: "That person is not on this event" };
  if (!person.email) return { ok: false, reason: "Add their email address first, then I can make a link" };
  const join = await joinLink(person.email, `/e/${eventId}`);
  if (!join) return { ok: false, reason: "I could not make a link just now" };
  return { ok: true, url: join.url };
}

// The roles sheet saves as a sheet. Every row's name and mode arrive together, and only the rows
// that actually changed are written, so pressing Save with nothing changed does nothing at all.
//
// The name and the mode travel in the same form on purpose. A mode change must never arrive without
// the name box beside it, because a missing name would wipe a rename.
export async function saveSeats(eventId: string, fd: FormData) {
  const { store } = await openAsOwner(eventId);
  const seats = await store.list("seats", { eventId });
  for (const s of seats) {
    const wanted = str(fd, `mode-${s.key}`);
    if (!wanted) continue; // not part of this form; leave the row alone
    const mode = SEAT_MODES.includes(wanted as SeatMode) ? (wanted as SeatMode) : s.mode;
    // An empty name box means "go back to Jollimo's name for it". A role the committee made up has
    // no name of Jollimo's to go back to, so for that one an empty box leaves the name as it was:
    // a role with no name at all cannot be talked about on any page or in any email.
    const typed = str(fd, `name-${s.key}`, 40);
    const name = isCoreSeat(s.key) ? typed || null : typed || s.name || null;
    const short = str(fd, `short-${s.key}`, 60) || null; // and the one line under it
    if (mode === s.mode && name === (s.name ?? null) && short === (s.short ?? null)) continue;
    await store.update("seats", s.id, { mode, name, short });
  }
  // What a role of the committee's own stands in for. Written on its own, after the rest, and only
  // when it has actually changed: the column arrives with migration 0028, so an ordinary save of the
  // sheet never mentions it, and a committee whose migration has not been run can still rename roles.
  for (const s of seats) {
    const field = `based-${s.key}`;
    if (!fd.has(field)) continue; // not part of this form; leave the row alone
    const wanted = str(fd, field, 40) as CoreSeatKey;
    const next = isCoreSeat(wanted) ? wanted : null;
    if ((s.basedOn ?? null) === next) continue;
    try {
      await store.update("seats", s.id, { basedOn: next });
    } catch {
      return done(eventId, "seats", "Saying what a role is really for needs a database change that has not been run yet. The rest of the sheet was saved.");
    }
  }
  done(eventId);
}

// Money

export async function saveMoneyLine(eventId: string, fd: FormData) {
  const { store, event } = await open(eventId);
  const id = str(fd, "id");
  const patch = {
    title: str(fd, "title", 200),
    seatKey: await seatOn(eventId, fd),
    budget: num(fd, "budget"),
    promised: num(fd, "promised"),
    spent: num(fd, "spent"),
    received: num(fd, "received"),
  };
  // The currency travels with the amount. A line in the event's own currency stores nothing, which is
  // what every line does today; one in another says so. It is only ever mentioned when it has actually
  // changed, so an ordinary save never touches a column that may not have been migrated. See 0029.
  const hasCurrency = fd.has("currency");
  const asked = str(fd, "currency", 3).toUpperCase();
  const wanted = CURRENCIES.includes(asked as Currency) ? (asked as Currency) : null;
  const currency = wanted && wanted !== event.currency ? wanted : null;
  if (id) {
    const line = await store.get("money_lines", id);
    if (!line || line.eventId !== eventId) return;
    if (line.isFee) return; // the fee line is Jollimo's
    await store.update("money_lines", id, !hasCurrency || (line.currency ?? null) === currency ? patch : { ...patch, currency });
  } else {
    if (!patch.title) return;
    const direction = (str(fd, "direction") === "in" ? "in" : "out") as MoneyDirection;
    await store.insert("money_lines", { id: newId(), eventId, direction, isFee: false, isSpare: false, createdAt: now(), ...patch, ...(currency ? { currency } : {}) });
  }
  done(eventId);
}

export async function removeMoneyLine(eventId: string, id: string) {
  const { store } = await open(eventId);
  const line = await store.get("money_lines", id);
  if (!line || line.eventId !== eventId || line.isFee) return;
  await store.remove("money_lines", id);
  done(eventId);
}

export async function approveBudget(eventId: string) {
  const { store, session } = await open(eventId);
  const steps = await store.list("steps", { eventId });
  const s = openStepByKey(steps, "budget-approved", "Approve the budget");
  if (s) await store.update("steps", s.id, { done: true, doneAt: now(), doneByUserId: session.account.id });
  done(eventId, "money");
}

// Meetings

export async function addMeeting(eventId: string, fd: FormData) {
  const { store, event } = await open(eventId);
  const title = str(fd, "title") || "Committee meeting";
  const date = str(fd, "date") || new Date().toISOString().slice(0, 10);
  const k = knowledgeFor(event.type);
  const agenda = [
    "Where we are on the path, and the three things this week",
    "Money. What is spent, what is promised, what is owed",
    "Seats. Who is holding what, and what still needs a person",
    "Suppliers. Who has replied, who needs chasing",
    "Guests. How many, who has not replied",
    `What goes wrong at a ${k.name.toLowerCase()}, and who deals with it`,
    "Anything else",
    "Who does what before the next meeting",
  ];
  await store.insert("meetings", { id: newId(), eventId, date, title, agenda, minutes: "", promises: [], createdAt: now() });
  done(eventId, "meetings");
}

export async function saveMinutes(eventId: string, fd: FormData) {
  const { store } = await open(eventId);
  const id = str(fd, "id");
  const m = await store.get("meetings", id);
  if (!m || m.eventId !== eventId) return;
  const agenda = str(fd, "agenda").split("\n").map((x) => x.trim()).filter(Boolean);
  await store.update("meetings", id, { minutes: str(fd, "minutes"), agenda, title: str(fd, "title") || m.title, date: str(fd, "date") || m.date });
  done(eventId);
}

export async function addPromise(eventId: string, fd: FormData) {
  const { store, event } = await open(eventId);
  const id = str(fd, "id");
  const m = await store.get("meetings", id);
  if (!m || m.eventId !== eventId) return;
  const who = str(fd, "who");
  const what = str(fd, "what");
  if (!who || !what) return;
  const toGo = Math.max(1, Math.floor((Date.parse(event.date) - Date.now()) / 86400000));
  const step: Step = {
    id: newId(),
    eventId,
    seatKey: await seatOn(eventId, fd),
    stage: "plan",
    title: `${who} to ${what}`,
    note: `Promised at ${m.title} on ${longDate(m.date)}.`,
    dueDay: Math.max(1, toGo - 7),
    done: false,
    doneAt: null,
    doneByUserId: null,
    source: "meeting",
    stepKey: null,
    link: null,
    decision: "",
    createdAt: now(),
  };
  await store.insert("steps", step);
  await store.update("meetings", id, { promises: [...m.promises, { who, what, stepId: step.id }] });
  done(eventId);
}

// Guests

export async function addGuests(eventId: string, fd: FormData) {
  const { store } = await open(eventId);
  const raw = str(fd, "list");
  const rows = raw.split("\n").map((l) => l.trim()).filter(Boolean);
  const existing = await store.list("guests", { eventId });
  const known = new Set(existing.map((g) => g.email).filter(Boolean));
  const t = now();
  const parsed = rows.map((line) => {
    const m = line.match(/^(.*?)[,\t;]\s*([^\s,;]+@[^\s,;]+)\s*(?:[,\t;]\s*(\d+))?$/);
    const name = m ? m[1].trim() : line.replace(/[,;].*$/, "").trim();
    const email = m ? m[2].trim().toLowerCase() : "";
    const partySize = m && m[3] ? parseInt(m[3], 10) : 1;
    return { name, email, partySize };
  });
  // Add to the set as each line is accepted, not only from what was already in the database.
  // Building the set up front let the same person in twice if they appeared twice in one paste.
  const fresh: typeof parsed = [];
  for (const g of parsed) {
    if (!g.name) continue;
    if (g.email) {
      if (known.has(g.email)) continue;
      known.add(g.email);
    }
    fresh.push(g);
  }
  const guests = fresh.map((g) => ({
    id: newId(),
    eventId,
    name: g.name,
    email: g.email,
    partySize: Math.max(1, g.partySize || 1),
    invitedAt: null,
    repliedAt: null,
    coming: null,
    note: "",
    paid: false,
    arrivedAt: null,
    token: newToken(),
    createdAt: t,
  }));
  await store.insertMany("guests", guests);
  if (fd.get("invite") === "1" && guests.length > 0) {
    const f = new FormData();
    f.set("which", "all");
    return sendInvitations(eventId, f);
  }
  done(eventId);
}

export async function removeGuest(eventId: string, id: string) {
  const { store } = await open(eventId);
  const g = await store.get("guests", id);
  if (!g || g.eventId !== eventId) return;
  await store.remove("guests", id);
  done(eventId);
}

export async function guestPatch(eventId: string, id: string, field: "paid" | "arrived" | "coming" | "notComing") {
  const { store } = await open(eventId, true);
  const g = await store.get("guests", id);
  if (!g || g.eventId !== eventId) return;
  if (field === "paid") await store.update("guests", id, { paid: !g.paid });
  if (field === "arrived") await store.update("guests", id, { arrivedAt: g.arrivedAt ? null : now() });
  if (field === "coming") await store.update("guests", id, { coming: true, repliedAt: g.repliedAt ?? now() });
  if (field === "notComing") await store.update("guests", id, { coming: false, repliedAt: g.repliedAt ?? now() });
  done(eventId);
}

// Sending the first invitations takes the event live, and going live is what charges the fee, so
// only the account that owns the event can do that part. A seat holder, or somebody handed the
// running of the event, can send invitations to a live event all day.
export async function sendInvitations(eventId: string, fd: FormData) {
  const { store, event, session } = await open(eventId);
  const which = str(fd, "which"); // "all" or "reminders" or "thankyous"
  const guests = await store.list("guests", { eventId });
  const targets =
    which === "reminders"
      ? guests.filter((g) => g.invitedAt && !g.repliedAt)
      : which === "thankyous"
        // Only the ones who said yes. This used to be `coming !== false`, which counted everyone
        // who never replied, so people who said nothing were thanked for coming.
        ? guests.filter((g) => g.coming === true)
        : guests.filter((g) => !g.invitedAt);
  if (targets.length === 0) return;

  if (which === "all" && !event.isLive) {
    // Sending the first invitations is one of the ways an event goes live, and going live charges the
    // fee, so this is the account owner's. A seat holder or an admin can send invitations all day to
    // an event that is already live.
    if (event.accountId !== session.account.id) {
      refuse(eventId, "The organiser has to take this event live before invitations go out. It is the moment the fee is charged.");
    }
    await goLiveInner(eventId, `/e/${eventId}/guests`);
  }
  const live = (await store.get("events", eventId)) ?? event;

  const page = `${appUrl()}/p/${live.publicToken}`;
  // Twenty at a time rather than one after another. A hundred guests sent sequentially overran
  // the serverless timeout part way through. This is resumable as it stands: the targets are the
  // guests with no invitedAt, so pressing it again sends only the ones still waiting.
  const BATCH = 20;
  for (let i = 0; i < targets.length; i += BATCH) {
    await Promise.all(
      targets.slice(i, i + BATCH).map(async (g) => {
        const first = g.name.split(" ")[0];
        const link = `${page}?g=${g.token}`;
        if (which === "reminders") {
          await sendMessage({
            eventId,
            kind: "reminder",
            toName: g.name,
            toEmail: g.email,
            subject: `${event.name}. Are you coming?`,
            body: `Hello ${first},\n\nA quick nudge about ${event.name} on ${longDate(event.date)}. We have not heard back from you yet and the caterer wants a number. One click on the link below and you are done.\n\nJollimo`,
            link,
          });
        } else if (which === "thankyous") {
          await sendMessage({
            eventId,
            kind: "thankyou",
            toName: g.name,
            toEmail: g.email,
            subject: `Thank you for coming to ${event.name}`,
            body: `Hello ${first},\n\nThank you for being part of ${event.name}. It would not have been the same without you.\n\nPhotos and anything else will be on the event page.\n\nJollimo`,
            link: page,
          });
        } else {
          const when = event.startTime ? ` on ${longDate(event.date)} at ${clockTime(event.startTime)}` : ` on ${longDate(event.date)}`;
          const replyBy = event.rsvpBy ? ` Please answer by ${longDate(event.rsvpBy)}. After that we have to give numbers to the caterer.` : "";
          await sendMessage({
            eventId,
            kind: "invite",
            toName: g.name,
            toEmail: g.email,
            subject: `You are invited. ${event.name}`,
            body: `Hello ${first},\n\nYou are invited to ${event.name}${when}${event.place ? ` at ${event.place}` : ""}.${replyBy}\n\nEverything you need to know is on the event page, and you can say yes or no there in one click.\n\nJollimo`,
            link,
          });
          await store.update("guests", g.id, { invitedAt: now() });
        }
      }),
    );
  }
  const steps = await store.list("steps", { eventId });
  const step =
    which === "reminders"
      ? openStepByKey(steps, "reminder-sent", "Send a reminder")
      : which === "thankyous"
        ? openStepByKey(steps, "thank-yous-sent", "Send the thank-yous")
        : openStepByKey(steps, "invitations-sent", "Send the invitations");
  if (step) await store.update("steps", step.id, { done: true, doneAt: now(), doneByUserId: session.account.id });
  done(eventId, "guests");
}

// The milestone. Going live publishes the public page, ends the trial, and charges the fee.
async function goLiveInner(eventId: string, backTo: string) {
  const { store, event, session, isOwner } = await open(eventId);
  // The last door before the card on file, and it opens for the account that owns the event and
  // nobody else. This is here as well as on the callers so that a caller added later cannot charge
  // somebody else's card by forgetting to ask.
  if (event.accountId !== session.account.id) {
    refuse(eventId, "Only the account that owns this event can take it live: it is the moment the fee is charged.");
  }
  if (event.isLive) return;
  if (event.trialState === "trial") {
    if (stripeConfigured() && isOwner && !hasCard(session.account)) {
      const url = await cardSetupUrl(session.account, backTo);
      redirect(url);
    }
    const result = await chargeFee(event);
    if (!result.ok) {
      revalidatePath(`/e/${eventId}`, "layout");
      redirect(`${backTo}?fee=failed`);
    }
  }
  await store.update("events", eventId, { isLive: true });
  const steps = await store.list("steps", { eventId });
  const s = openStepByKey(steps, "gone-live", "Say when it goes live");
  if (s) await store.update("steps", s.id, { done: true, doneAt: now(), doneByUserId: session.account.id });
}

export async function goLive(fd: FormData) {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return;
  // Taking an event live is the moment the fee is charged, so it is the account owner's to do. An
  // admin can run the event; they cannot spend the owner's money doing it.
  //
  // The event comes out of the form rather than being bound into the action, like dropStep and
  // saveSeatBrief: a bound action reaches the browser as a reference only the client bundle can
  // resolve, so the button would die without JavaScript, and the guard below could not be tested
  // without a browser either.
  await openAsAccountOwner(eventId);
  await goLiveInner(eventId, `/e/${eventId}`);
  done(eventId, "");
}

export async function retryFeeAction(fd: FormData) {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return;
  const { store, event, session } = await openAsAccountOwner(eventId, true);
  if (stripeConfigured() && !hasCard(session.account)) {
    const url = await cardSetupUrl(session.account, `/e/${eventId}`);
    redirect(url);
  }
  const result = await retryFee(event);
  if (result.ok) await store.update("events", eventId, { isLive: true });
  done(eventId, "");
}

// Suppliers

export async function addSupplier(eventId: string, fd: FormData) {
  const { store, event } = await open(eventId);
  const name = str(fd, "name");
  if (!name) return;
  const forWhat = str(fd, "forWhat");
  const kind = str(fd, "kind") === "sponsor" ? "sponsor" : "supplier";
  const seatKey = kind === "sponsor" ? "sponsorship" : await seatOn(eventId, fd);
  const brief =
    str(fd, "brief") ||
    (kind === "sponsor"
      ? sponsorBrief(event.name, longDate(event.date), event.place, event.headcount, event.purpose, forWhat)
      : defaultBrief(event.name, longDate(event.date), event.place, event.headcount, forWhat));
  const s: Supplier = {
    id: newId(),
    eventId,
    seatKey,
    kind,
    name,
    email: str(fd, "email").toLowerCase(),
    forWhat,
    briefText: brief,
    briefSentAt: null,
    replyText: "",
    repliedAt: null,
    quote: null,
    chosen: false,
    token: newToken(),
    createdAt: now(),
  };
  await store.insert("suppliers", s);
  done(eventId);
}

export async function sendBrief(eventId: string, supplierId: string) {
  const { store, event } = await open(eventId);
  const s = await store.get("suppliers", supplierId);
  if (!s || s.eventId !== eventId) return;
  const link = `${appUrl()}/r/${s.token}`;
  const msg = await sendMessage({
    eventId,
    kind: "brief",
    toName: s.name,
    toEmail: s.email,
    subject: s.kind === "sponsor" ? `${event.name}. Would you help?` : `${event.name}. A quote, please.`,
    body: `Hello ${s.name},\n\n${s.briefText}\n\nReply on the link below. It takes a minute and it lands straight with the organiser.\n\nJollimo, for ${committeeName(event)}`,
    link,
  });
  // Only say "sent" when it was. Resend accepting the request is not the same as the
  // mail arriving, and stamping briefSentAt on a failure left the page claiming a brief
  // was sent that never left the building, with the wording locked and no way to retry.
  if (msg.status === "sent") {
    await store.update("suppliers", supplierId, { briefSentAt: now() });
    done(eventId);
    redirect(`/e/${eventId}/suppliers`);
  }
  // Only a failure earns the error flag. Falling through here on success would tell
  // the organiser the brief had not gone out, seconds after it had.
  redirect(`/e/${eventId}/suppliers?err=${msg.status === "logged" ? "nomail" : "send"}`);
}

export async function saveSupplier(eventId: string, fd: FormData) {
  const { store } = await open(eventId);
  const id = str(fd, "id");
  const s = await store.get("suppliers", id);
  if (!s || s.eventId !== eventId) return;
  const quoteRaw = str(fd, "quote");
  await store.update("suppliers", id, {
    name: str(fd, "name", 200) || s.name,
    email: str(fd, "email", 200).toLowerCase(),
    forWhat: str(fd, "forWhat", 300),
    briefText: str(fd, "brief", 4000) || s.briefText,
    quote: quoteRaw ? num(fd, "quote") : s.quote,
    chosen: fd.get("chosen") === "on",
    seatKey: await seatOn(eventId, fd),
  });
  done(eventId);
}

export async function removeSupplier(eventId: string, id: string) {
  const { store } = await open(eventId);
  const s = await store.get("suppliers", id);
  if (!s || s.eventId !== eventId) return;
  await store.remove("suppliers", id);
  done(eventId);
}

// Shopping

export async function redoQuantities(eventId: string, fd: FormData) {
  const { store, event } = await open(eventId);
  const useReplies = fd.get("useReplies") === "on";
  let headcount = event.headcount;
  if (useReplies) {
    const guests = await store.list("guests", { eventId });
    const coming = guests.filter((g) => g.coming).reduce((a, g) => a + g.partySize, 0);
    if (coming > 0) headcount = coming;
  }
  const k = knowledgeFor(event.type);
  const seats = await store.list("seats", { eventId });
  const on = new Set(seats.filter((s) => s.mode === "in_house").map((s) => s.key));
  const existing = await store.list("shopping_lines", { eventId });
  for (const line of existing) if (line.source === "rule") await store.remove("shopping_lines", line.id);
  await store.insertMany("shopping_lines", shoppingFromRules(event, k.quantities.filter((q) => on.has(q.seat)), headcount));
  done(eventId);
}

export async function addShoppingLine(eventId: string, fd: FormData) {
  const { store } = await open(eventId);
  const item = str(fd, "item");
  if (!item) return;
  await store.insert("shopping_lines", {
    id: newId(),
    eventId,
    seatKey: await seatOn(eventId, fd),
    item,
    quantity: num(fd, "quantity") || 1,
    unit: str(fd, "unit"),
    source: "hand",
    bought: false,
    isSpare: fd.get("spare") === "on",
    createdAt: now(),
  });
  done(eventId);
}

export async function toggleBought(eventId: string, id: string) {
  const { store } = await open(eventId, true);
  const l = await store.get("shopping_lines", id);
  if (!l || l.eventId !== eventId) return;
  await store.update("shopping_lines", id, { bought: !l.bought });
  done(eventId);
}

export async function removeShoppingLine(eventId: string, id: string) {
  const { store } = await open(eventId);
  const l = await store.get("shopping_lines", id);
  if (!l || l.eventId !== eventId) return;
  await store.remove("shopping_lines", id);
  done(eventId);
}

// What goes wrong

export async function togglePlanB(eventId: string, id: string) {
  const { store } = await open(eventId, true);
  const p = await store.get("plan_b", id);
  if (!p || p.eventId !== eventId) return;
  await store.update("plan_b", id, { ready: !p.ready });
  done(eventId);
}

export async function addPlanB(eventId: string, fd: FormData) {
  const { store } = await open(eventId);
  const problem = str(fd, "problem");
  if (!problem) return;
  await store.insert("plan_b", { id: newId(), eventId, seatKey: await seatOn(eventId, fd), problem, spare: str(fd, "spare"), planB: str(fd, "planB"), ready: false, createdAt: now() });
  done(eventId);
}

export async function removePlanB(eventId: string, id: string) {
  const { store } = await open(eventId);
  const p = await store.get("plan_b", id);
  if (!p || p.eventId !== eventId) return;
  await store.remove("plan_b", id);
  done(eventId);
}

// Running order

export async function saveRunningOrder(eventId: string, fd: FormData) {
  const { store, event } = await open(eventId);
  const id = str(fd, "id");
  // Which part of the day this line is in. The sections belong to the event, so the form's answer is
  // checked against them rather than against Jollimo's three: a committee can rename those and add
  // more. An answer that is not a section of this event leaves the line where it was.
  const sections = sectionsFor(event);
  const asked = str(fd, "phase");
  const phase = sections.some((x) => x.key === asked) ? asked : undefined;
  const time = str(fd, "time") || "12:00";
  const what = str(fd, "what");
  const who = str(fd, "who");
  if (!what) return;
  // The day travels in the same form as the time and the what, so moving a line to another night
  // saves as you go, like everything else on this page. The same action serves the line you are
  // editing and a new one, so one place decides.
  //
  // Only an event that runs over more than one day writes a day: a one-day event never mentions the
  // column, so this cannot fail over a migration that has not been run.
  const dayCount = daySpan(event.date, event.endDate);
  const askedDay = Math.round(num(fd, "day"));
  const onDay = dayCount > 1 && askedDay >= 1 && askedDay <= dayCount ? askedDay : null;
  const patch = { time, what, who, ...(phase ? { phase } : {}), ...(onDay ? { day: onDay } : {}) };
  try {
    if (id) {
      const r = await store.get("running_order", id);
      if (!r || r.eventId !== eventId) return;
      await store.update("running_order", id, patch);
    } else {
      await store.insert("running_order", { id: newId(), eventId, phase: phase ?? sections[0].key, sortKey: 999, createdAt: now(), ...patch });
    }
  } catch {
    // The column arrives with migration 0027, so this is a multi-day event whose migration has not
    // been run yet. Say so rather than throwing a 500 at the person who moved the line.
    return done(eventId, "running-order", "Putting a line on its own day needs a database change that has not been run yet.");
  }
  done(eventId);
}

// ─── What the running order is called, and how many parts it has ─
//
// Jollimo's three are Setup, The event and Pack down, which is right for a wedding and wrong for a
// braai with no pack down, or a show whose middle part is a different show each night. The name of the
// thing, the names of its parts and the number of them are the committee's.
//
// A part's KEY is not theirs: a line points at a key, so renaming a part leaves its lines where they
// are. The columns arrive with migration 0030, so each of these is written only when something has
// actually changed, and says so politely if the migration has not been run.

export async function saveOrderHeadings(fd: FormData) {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return;
  const { store, event } = await openAsOwner(eventId);
  const sections = sectionsFor(event);
  const next = sections.map((s) => ({
    ...s,
    name: str(fd, `name-${s.key}`, 40) || s.name,
    guests: fd.get(`guests-${s.key}`) === "on",
  }));
  const title = str(fd, "title", 40) || null;
  const sectionsChanged =
    next.length !== sections.length ||
    next.some((s, i) => s.key !== sections[i].key || s.name !== sections[i].name || s.guests !== sections[i].guests);
  const titleChanged = title !== (event.runningOrderName ?? null);
  if (!sectionsChanged && !titleChanged) return done(eventId, "running-order", "Nothing was changed.");
  try {
    if (titleChanged) await store.update("events", eventId, { runningOrderName: title });
    if (sectionsChanged) await store.update("events", eventId, { runningOrderSections: next });
  } catch {
    return done(eventId, "running-order", "Renaming the running order needs a database change that has not been run yet.");
  }
  done(eventId, "running-order", "Saved");
}

export async function addOrderSection(fd: FormData) {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return;
  const { store, event } = await openAsOwner(eventId);
  const sections = sectionsFor(event);
  // A day with more than this many parts is not a running order anybody reads on a phone.
  if (sections.length >= 8) return done(eventId, "running-order", "That is as many parts of the day as one running order carries.");
  const name = str(fd, "name", 40) || "Another part of the day";
  // A key of its own, so renaming it later leaves its lines alone. Nought of Jollimo's keys start
  // with "sec-".
  const next = [...sections, { key: `sec-${newId().slice(0, 8)}`, name, guests: fd.get("guests") === "on" }];
  try {
    await store.update("events", eventId, { runningOrderSections: next });
  } catch {
    return done(eventId, "running-order", "Adding a part of the day needs a database change that has not been run yet.");
  }
  done(eventId, "running-order", `${name} is at the end. Move it up if it belongs earlier.`);
}

export async function moveOrderSection(fd: FormData) {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return;
  const { store, event } = await openAsOwner(eventId);
  const sections = sectionsFor(event);
  const i = sections.findIndex((s) => s.key === str(fd, "key"));
  const j = str(fd, "dir") === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= sections.length) return done(eventId, "running-order");
  const next = [...sections];
  [next[i], next[j]] = [next[j], next[i]];
  try {
    await store.update("events", eventId, { runningOrderSections: next });
  } catch {
    return done(eventId, "running-order", "Reordering the day needs a database change that has not been run yet.");
  }
  done(eventId, "running-order", "Moved.");
}

export async function removeOrderSection(fd: FormData) {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return;
  const { store, event } = await openAsOwner(eventId);
  const sections = sectionsFor(event);
  if (sections.length <= 1) return done(eventId, "running-order", "A running order needs at least one part of the day.");
  const key = str(fd, "key");
  const going = sections.find((s) => s.key === key);
  if (!going) return;
  const keeping = sections.filter((s) => s.key !== key);
  // The lines are not thrown away with the heading. They move to the first part that is left, which is
  // where somebody would look for them, and the message says how many moved.
  const items = await store.list("running_order", { eventId });
  const moving = items.filter((r) => sectionOf(r, sections) === key);
  try {
    for (const r of moving) await store.update("running_order", r.id, { phase: keeping[0].key });
    await store.update("events", eventId, { runningOrderSections: keeping });
  } catch {
    return done(eventId, "running-order", "Changing the parts of the day needs a database change that has not been run yet.");
  }
  done(eventId, "running-order", moving.length
    ? `${going.name} is gone, and its ${moving.length} line${moving.length === 1 ? "" : "s"} moved to ${keeping[0].name}.`
    : `${going.name} is gone.`);
}

export async function removeRunningOrder(eventId: string, id: string) {
  const { store } = await open(eventId);
  const r = await store.get("running_order", id);
  if (!r || r.eventId !== eventId) return;
  await store.remove("running_order", id);
  done(eventId);
}

// ─── An activity's own details, and who is doing it ─────────────
//
// A weekend away is a set of activities rather than a day everybody does all of: the coach is
// everybody's and the wine tasting is not. So an activity is a thing in its own right - what it
// involves, where it is, whether travellers choose it, what it costs, and who said yes.
//
// The cost is a MONEY LINE tied to the activity rather than a number living here, so it counts in the
// totals, appears in the report and needs no second figure kept in step. The per-head share is a
// division, not a stored number: see perHead in lib/order.ts.
//
// The columns arrive with migration 0031, so each is written with something in it, and a save that
// needs the migration says so rather than throwing.
export async function saveActivity(fd: FormData) {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return;
  const { store } = await open(eventId);
  const item = await store.get("running_order", str(fd, "activity"));
  if (!item || item.eventId !== eventId) return;
  const note = str(fd, "note", 300);
  const place = str(fd, "place", 80);
  const signup = fd.get("signup") === "on";
  const cost = Math.max(0, num(fd, "cost"));
  // Which day the panel was showing, so saving an activity leaves you on it. Without this the redirect
  // lands on the event's first day, which is a nasty little jump when you are working on Sunday.
  const shownDay = Math.round(num(fd, "day"));
  // Who is in, from the ticks in this same form. Only an optional activity keeps a list: for the
  // whole-group ones everybody coming is in, and a stale list would only be a way to be wrong.
  const goingIds = signup
    ? (await store.list("guests", { eventId })).filter((g) => fd.get(`going-${g.id}`) === "on").map((g) => g.id)
    : [];
  try {
    await store.update("running_order", item.id, {
      note: note || null,
      place: place || null,
      signup,
      // Written when it is a list, and cleared only if there was one: a whole-group activity must not
      // grow an empty list just because somebody saved something else about it.
      ...(signup ? { goingIds } : item.goingIds && item.goingIds.length > 0 ? { goingIds: [] } : {}),
    });
    const mine = (await store.list("money_lines", { eventId })).find((l) => l.activityId === item.id);
    if (cost > 0 && mine) {
      await store.update("money_lines", mine.id, { budget: cost, title: item.what });
    } else if (cost > 0) {
      await store.insert("money_lines", {
        id: newId(), eventId, seatKey: item.who as SeatKey, title: item.what, direction: "out",
        budget: cost, promised: 0, spent: 0, received: 0, isFee: false, isSpare: false,
        activityId: item.id, createdAt: now(),
      });
    } else if (mine) {
      // The cost was cleared, so the budget line goes with it rather than sitting at zero for ever.
      await store.remove("money_lines", mine.id);
    }
  } catch {
    return done(eventId, "running-order", "An activity's own details need a database change that has not been run yet.");
  }
  done(eventId, shownDay > 1 ? `running-order?day=${shownDay}` : "running-order", "Saved");
}

// Moving an activity on the board: another day, another hour.
//
// The minutes are kept, so dragging the 10:30 tasting to the afternoon makes it 15:30 rather than
// 15:00: the slot is where the block was let go of, and the minutes are the organiser's.
//
// Returns a word rather than nothing, because the board has to be able to say when a gesture did not
// work: a drag that silently does nothing is indistinguishable from a broken page, which is exactly
// what it looked like.
export async function moveActivity(fd: FormData): Promise<"ok" | "needs-migration" | "no"> {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return "no";
  const { store, event } = await open(eventId);
  const item = await store.get("running_order", str(fd, "activity"));
  if (!item || item.eventId !== eventId) return "no";
  const dayCount = daySpan(event.date, event.endDate);
  const day = Math.round(num(fd, "day"));
  const hour = Math.round(num(fd, "hour"));
  if (!Number.isFinite(day) || !Number.isFinite(hour) || day < 1 || day > dayCount || hour < 0 || hour > 23) return "no";
  const time = `${String(hour).padStart(2, "0")}:${(item.time || "12:00").slice(3, 5)}`;
  try {
    await store.update("running_order", item.id, { time, ...(dayCount > 1 ? { day } : {}) });
  } catch {
    return "needs-migration";
  }
  // No path, so no redirect: a drop must not move the page out from under the person doing it.
  done(eventId);
  return "ok";
}

// One tick: the organiser putting somebody into an optional activity from the board, without opening
// the whole form. The traveller does the same from their own link, and both end up in the same list.
export async function setActivityGoing(fd: FormData): Promise<"ok" | "needs-migration" | "no"> {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return "no";
  const { store } = await open(eventId);
  const item = await store.get("running_order", str(fd, "activity"));
  if (!item || item.eventId !== eventId) return "no";
  // Only an optional activity keeps a list of who is in. For the whole-group ones everybody coming
  // counts as in, and a list would only be a way to be wrong.
  if (!item.signup) return "no";
  const traveller = await store.get("guests", str(fd, "traveller"));
  if (!traveller || traveller.eventId !== eventId) return "no";
  const ids = new Set(item.goingIds ?? []);
  if (str(fd, "on") === "1") ids.add(traveller.id);
  else ids.delete(traveller.id);
  try {
    await store.update("running_order", item.id, { goingIds: [...ids] });
  } catch {
    // The list of who is in needs migration 0031. Saying so is the whole point of returning a word.
    return "needs-migration";
  }
  done(eventId);
  return "ok";
}

// The event itself

// Send me this week's email now. For seeing what Monday looks like.
export async function sendWeeklyNow(eventId: string) {
  const { session } = await open(eventId, true);
  const { weeklyForEvent } = await import("@/lib/weekly");
  await weeklyForEvent(eventId, session.email);
  done(eventId, "messages");
}

// The look. One emoji, one header. A photo is shrunk and stored, then its address goes on the event.
export async function saveLook(eventId: string, fd: FormData) {
  const { store } = await open(eventId);
  const patch: Partial<Event> = {};
  const icon = str(fd, "icon");
  if (icon) patch.icon = icon.slice(0, 8);
  const preset = str(fd, "preset");
  if (preset) patch.header = `preset:${preset.replace(/[^a-z]/g, "")}`;
  const focusRaw = str(fd, "focus");
  const focusParsed = parseInt(focusRaw, 10);
  if (!Number.isNaN(focusParsed)) patch.headerFocus = Math.min(100, Math.max(0, focusParsed));
  const photo = fd.get("photo");
  if (photo instanceof File && photo.size > 0) {
    if (photo.size > 25 * 1024 * 1024) redirect(`/e/${eventId}/look?err=big`);
    const { putFile, shrinkToHeader } = await import("@/lib/files");
    const small = await shrinkToHeader(Buffer.from(await photo.arrayBuffer()));
    patch.header = await putFile(`${eventId}-${Date.now()}.jpg`, small, "image/jpeg");
    patch.headerFocus = 50; // reset focus to center on new photo
  }
  if (Object.keys(patch).length) await store.update("events", eventId, patch);
  revalidatePath(`/e/${eventId}`, "layout");
  // After uploading a photo, stay on the look page so Joe can adjust the focus
  if (photo instanceof File && photo.size > 0) {
    redirect(`/e/${eventId}/look`);
  }
  redirect(`/e/${eventId}`);
}

export async function adjustHeaderFocus(eventId: string, fd: FormData) {
  const { store, event } = await open(eventId);
  const dir = str(fd, "dir");
  const current = event.headerFocus ?? 50;
  const step = 10;
  const next = dir === "up" ? Math.min(100, current + step) : dir === "down" ? Math.max(0, current - step) : current;
  if (next !== current) {
    await store.update("events", eventId, { headerFocus: next });
  }
  done(eventId, "", `${next}%`);
}

/** Set an absolute focus value (0–100). Called by the draggable banner. */
export async function setHeaderFocus(eventId: string, fd: FormData) {
  const { store } = await open(eventId);
  const raw = parseInt(str(fd, "focus"), 10);
  if (!Number.isNaN(raw)) {
    await store.update("events", eventId, { headerFocus: Math.min(100, Math.max(0, raw)) });
  }
  done(eventId);
}

// Gone for good. Owner only. The database drops everything that belongs to it.
export async function deleteEvent(eventId: string, fd: FormData) {
  const { store } = await openAsOwner(eventId, true);
  if (str(fd, "sure") !== "yes") redirect(`/e/${eventId}/settings?sure=1`);
  const tables = ["seats", "people", "steps", "money_lines", "meetings", "guests", "suppliers", "running_order", "shopping_lines", "plan_b", "messages", "chat_messages", "chat_reads", "fees", "ticket_tiers", "ticket_orders", "tickets"] as const;
  for (const t of tables) {
    const rows = await store.list(t, { eventId });
    for (const r of rows) await store.remove(t, r.id);
  }
  await store.remove("events", eventId);
  revalidatePath("/", "layout");
  redirect("/");
}

export async function saveEvent(eventId: string, fd: FormData) {
  const { store, event, session } = await openAsOwner(eventId);
  // The kind of event used to be fixed at creation, which quietly left a wedding
  // reception running on the birthday template forever. Changing it now re-labels the
  // event and changes which rules a rebuild uses. It does not rewrite steps or money,
  // because those were generated once and may have been worked on since.
  const wantedType = str(fd, "type") as Event["type"];
  const date = str(fd, "date") || event.date;
  const wantedEnd = isoDate(fd, "endDate");
  const endDate = wantedEnd && wantedEnd > date ? wantedEnd : null;
  const patch: Partial<Event> = {
    name: str(fd, "name", 200) || event.name,
    type: EVENT_TYPE_KEYS.includes(wantedType) ? wantedType : event.type,
    date,
    place: str(fd, "place", 200),
    headcount: Math.max(1, Math.round(num(fd, "headcount")) || event.headcount),
    hotWeather: fd.get("hot") === "on",
    purpose: str(fd, "purpose", 300),
    target: str(fd, "target") ? num(fd, "target") : null,
    rsvpBy: isoDate(fd, "rsvpBy"),
    startTime: clock(fd, "startTime"),
    currency: CURRENCIES.includes(str(fd, "currency") as Currency) ? (str(fd, "currency") as Currency) : event.currency,
  };
  // The end date is only written when there is one, or when one has been cleared. A one-day event
  // therefore never mentions the column, and saving the basics cannot fail over a migration that
  // has not been run.
  if (endDate || event.endDate) patch.endDate = endDate;
  // Same for what the committee calls itself: written when a name is given, or when one is cleared.
  const committee = str(fd, "committeeName", 60);
  if (committee || event.committeeName) patch.committeeName = committee || null;
  try {
    await store.update("events", eventId, patch);
  } catch {
    refuse(eventId, "I could not save that just now. Have another go in a minute.");
  }
  const steps = await store.list("steps", { eventId });
  const ps = openStepByKey(steps, "purpose-written", "Write down what the money is for");
  if (ps && str(fd, "purpose")) await store.update("steps", ps.id, { done: true, doneAt: now(), doneByUserId: session.account.id });
  done(eventId, "", "Saved");
}

// Let somebody run the whole event, not only their own role.
//
// A seat holder works the event: the money, the guests, the steps. This is the owner's own power —
// the roles, the event's own details, who is on it — handed to one person, for this event only. The
// two things that spend the owner's money stay the owner's: going live charges their card, and the
// ticket money lands in their Stripe account.
export async function setPersonAdmin(fd: FormData) {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return;
  const { store } = await openAsOwner(eventId);
  const person = await store.get("people", str(fd, "person"));
  if (!person || person.eventId !== eventId) return;
  const admin = fd.get("admin") === "on";
  try {
    await store.update("people", person.id, { isAdmin: admin });
  } catch {
    // The column arrives with migration 0025. Until somebody runs it, say so rather than throwing.
    return done(eventId, "", "Handing over the running of an event needs a database change that has not been run yet.");
  }
  done(eventId, "", `${person.name} ${admin ? "can run this event now." : "is back to their own role."}`);
}

// What this role is for, in the committee's own words.
//
// Anybody who can open the event can write it, which is deliberately not the same as renaming the
// role: a name is a label every list and every email uses, and this is the guidance the person doing
// the job reads. Empty goes back to Jollimo's brief for one of the ten, and to nothing at all for a
// role the committee made up, because there is nothing of Jollimo's behind it.
export async function saveSeatBrief(fd: FormData) {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return;
  const { store } = await open(eventId);
  const key = str(fd, "key");
  // The seat row is the permission slip: it has to be a role on this event, whichever kind it is.
  const seat = await store.findOne("seats", { eventId, key });
  if (!seat) return;
  const brief = str(fd, "brief", 2000) || null;
  try {
    await store.update("seats", seat.id, { brief });
  } catch {
    // The column arrives with migration 0023. Until somebody runs it, say so rather than throwing.
    return done(eventId, "", "Writing a brief needs a database change that has not been run yet.");
  }
  done(eventId, "", brief ? "Saved" : isCoreSeat(key) ? "Jollimo's brief is back." : "That brief is cleared.");
}

// Clear the what-goes-wrong list, in one press, so a committee can write its own.
//
// The list is written for a venue with a crowd in it. On a trip it reads wrong, and the committee's
// own risks are worth more than Jollimo's guesses. Unlike a job, this is a delete rather than a "not
// doing": the point is an empty list, so there is nothing to bring back on this event. The words are
// still in the knowledge for every other trip, and any entry can be added back by hand in a minute.
export async function clearPlanB(fd: FormData) {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return;
  const { store } = await openAsOwner(eventId);
  const rows = await store.list("plan_b", { eventId });
  for (const r of rows) await store.remove("plan_b", r.id);
  done(eventId, "", rows.length ? `Cleared ${rows.length} what-goes-wrong entries. The list is yours to write.` : "That list was already empty.");
}

// Leave out everything Jollimo put on this role, in one press.
//
// A committee that has turned a role into a person — the treasurer's seat is really Daniel — does not
// want Jollimo's questions about floats and financial reports sitting underneath his name. Dropping
// them rather than deleting them means every one waits under "not doing" on the to-do list and comes
// back with a press, so this is a decision rather than a loss.
export async function clearSeatJobs(fd: FormData) {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return;
  const { store } = await openAsOwner(eventId);
  const key = str(fd, "key");
  const seats = await store.list("seats", { eventId });
  if (!seats.some((s) => s.key === key)) return;
  const role = seatLabel(seats, key);
  const steps = await store.list("steps", { eventId });
  const mine = steps.filter((s) => s.seatKey === key && !s.done && !s.droppedAt);
  if (!mine.length) return done(eventId, "", `There was nothing left on ${role}.`);
  for (const s of mine) {
    try {
      await store.update("steps", s.id, { droppedAt: now() });
    } catch {
      return done(eventId, "", "Leaving jobs out needs a database change that has not been run yet.");
    }
  }
  done(eventId, "", `Left out ${mine.length} job${mine.length === 1 ? "" : "s"} on ${role}. Bring any of them back from the to-do list.`);
}

// Delete a role from this event for good.
//
// Three things can be in the way, and each is dealt with plainly rather than silently:
//
//   - People. Refused, because their login would be pointing at a role that no longer exists. The
//     message names them, so the way through is obvious.
//   - Open jobs, and jobs already left out. Deleted with the role. They are Jollimo's suggestions
//     rather than the committee's own work, and the catalogue still carries every one of them.
//   - Jobs already ticked off. Kept. They happened, they are in the report, and the role still reads
//     correctly on them through Jollimo's own name for it.
//
// One of Jollimo's ten that has been deleted can be put back from the same page: the ten are
// Jollimo's, so bringing one back needs nothing but its key. A role the committee made up is only
// ever theirs, so deleting it is the end of it, and the page says which of the two this is.
export async function removeSeat(fd: FormData) {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return;
  const { store } = await openAsOwner(eventId);
  const key = str(fd, "key");
  const seats = await store.list("seats", { eventId });
  const seat = seats.find((s) => s.key === key);
  if (!seat) return;
  const role = seatLabel(seats, key);
  const people = await store.list("people", { eventId });
  const holders = seat.personIds.map((id) => personName(people, id)).filter(Boolean);
  if (holders.length) {
    return done(eventId, "", `${holders.join(" and ")} ${holders.length === 1 ? "is" : "are"} still in ${role}. Take them out first, or set the role to Not needed instead.`);
  }
  const steps = await store.list("steps", { eventId });
  for (const s of steps.filter((x) => x.seatKey === key && !x.done)) await store.remove("steps", s.id);
  await store.remove("seats", seat.id);
  done(eventId, "", `Deleted ${role} from this event.`);
}

export async function restoreSeat(fd: FormData) {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return;
  const { store } = await openAsOwner(eventId);
  // Only Jollimo's ten can be brought back: a key that is not one of them is a role somebody made,
  // and there is nothing to restore it from.
  const key = str(fd, "key") as CoreSeatKey;
  if (!SEAT_KEYS.includes(key)) return;
  if (await store.findOne("seats", { eventId, key })) return done(eventId);
  await store.insert("seats", { id: newId(), eventId, key, personIds: [], mode: "in_house", name: null, createdAt: now() });
  done(eventId, "", `${SEATS[key].name} is back.`);
}

// A role of their own: a person, not a function.
//
// Jollimo's ten are jobs — treasurer, safety, programme. A committee often means a person instead:
// Daniel does the money and the tickets. Renaming one of the ten nearly works, and it is what people
// do today, but it still carries Jollimo's jobs underneath the new name and the committee then has
// to clear them out one by one. A seat made here is blank on purpose: a name, a line under it, a
// brief they write, and no jobs of Jollimo's at all. Jobs can still be given to it from its row.
//
// The key is made up rather than typed, so a name with an apostrophe or a space in it cannot produce
// a key that a url or a form field has to carry. Nought of Jollimo's own keys start with "own-".
export async function addSeat(fd: FormData) {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return;
  const { store } = await openAsOwner(eventId);
  const name = str(fd, "name", 40);
  if (!name) return done(eventId, "seats", "Give the role a name and I will make it.");
  const seats = await store.list("seats", { eventId });
  // A cap so one event cannot grow a list nobody can read, and so a runaway form cannot fill the
  // database with rows. Thirty roles is more than a committee of twenty needs.
  if (seats.length >= 30) return done(eventId, "seats", "That is as many roles as one event can carry.");
  const key = `own-${newId().slice(0, 8)}`;
  // Which of Jollimo's ten this role is standing in for, if any. "Daniel does the money and the
  // tickets" is the treasurer's job with somebody's name on it, so the money seat can be called
  // Daniel and still offer the treasurer's jobs and carry the treasurer's brief.
  const based = str(fd, "based", 40) as CoreSeatKey;
  try {
    await store.insert("seats", {
      id: newId(),
      eventId,
      key,
      personIds: [],
      mode: "in_house",
      name,
      short: str(fd, "short", 60) || null,
      brief: str(fd, "brief", 2000) || null,
      ...(isCoreSeat(based) ? { basedOn: based } : {}),
      createdAt: now(),
    });
  } catch {
    // short, brief and based_on arrive with migrations 0023, 0024 and 0028. Say so rather than
    // throwing: a role of their own needs a place to keep its words.
    return done(eventId, "seats", "A role of your own needs a database change that has not been run yet.");
  }
  done(eventId, "seats", `${name} is on the sheet. Give it jobs from its row, or leave it empty.`);
}

export async function closeEvent(eventId: string) {
  const { store, session } = await openAsOwner(eventId);
  await store.update("events", eventId, { closedAt: now() });
  const steps = await store.list("steps", { eventId });
  const s = openStepByKey(steps, "closed", "Close the event");
  if (s) await store.update("steps", s.id, { done: true, doneAt: now(), doneByUserId: session.account.id });
  done(eventId, "report");
}

export async function reopenEvent(eventId: string) {
  const { store } = await openAsOwner(eventId, true);
  await store.update("events", eventId, { closedAt: null });
  done(eventId, "");
}

// ─── Ticketing ──────────────────────────────────────────────────
// One copy of each rule, in lib/ticketing.ts, next to the ordering and the lookups. These
// do the two things an action is for: check who is asking and whether the event is
// read-only, then revalidate and say what happened.

export async function saveTier(eventId: string, fd: FormData) {
  await open(eventId);
  const result = await saveTierRow(eventId, fd);
  if (result === "invalid") return;
  if (result === "needs-migration") return done(eventId, "ticketing", "Selling a ticket in another currency needs a database change that has not been run yet.");
  done(eventId, "ticketing", "Saved");
}

export async function removeTier(eventId: string, tierId: string) {
  await open(eventId);
  if (!(await removeTierRow(eventId, tierId))) return;
  done(eventId, "ticketing", "Removed");
}

export async function checkInTicket(eventId: string, ticketId: string) {
  // Read-only or closed is fine on this one: the door has to work on the day.
  await open(eventId, true);
  const checkedIn = await toggleTicketCheckedIn(eventId, ticketId);
  if (checkedIn === null) return;
  done(eventId, "day", checkedIn ? "Checked in" : "Undone");
}

// Selling tickets means the organiser's own Stripe account, because the money is theirs. Opening
// it is their decision and their identity, so it is theirs to do, and it is a trip to Stripe
// rather than a form: they prove who they are and give Stripe the bank details there.
export async function startStripeConnect(fd: FormData) {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return;
  // Where the ticket money lands is the account holder's decision and their identity, so it is theirs
  // rather than the event's: an admin cannot sign somebody else up to Stripe.
  const { session } = await openAsAccountOwner(eventId, true);
  if (!connectConfigured()) {
    refuse(eventId, "Stripe is not set up yet, so tickets cannot be sold. The secret key goes in the environment first.");
  }
  const url = await connectOnboardingUrl(session.account, `/e/${eventId}/ticketing`);
  if (!url) refuse(eventId, "Stripe would not open the sign-up page. Try again in a moment.");
  redirect(url);
}

// Tickets on, or off and hidden.
//
// A committee that is not selling tickets should not have a ticket page in the navigation, a shop on
// its public page, or links to one, and a guest with an old link should be told rather than shown a
// form. Off therefore means off in four places — the nav, the page, the public shop and beginOrder —
// and beginOrder is the one that counts, because a form can be posted without the page.
//
// Turning ticketing off, and on again.
//
// Off means out of the plan, not just out of the navbar: the jobs that only exist to sell tickets
// leave with the page and the shop, because "set up the ticket types" is not a job for a trip. They are
// left out rather than deleted - the row is kept, with the reason, which is what lets turning tickets
// back on bring them back, and what lets Jollimo notice later that committees drop the same things.
//
// The column arrives with migration 0026, so this is the only action that writes it, and it says so
// politely if the migration has not been run. Tickets already sold are untouched: the door, the
// check-in list and the orders on the ticket page all keep working.
const TICKETS_OFF_REASON = "Tickets are off for this event";

export async function setTicketing(fd: FormData) {
  const eventId = str(fd, "event");
  if (!isEventId(eventId)) return;
  const { store, event } = await openAsOwner(eventId);
  const wanted = str(fd, "on") === "1";
  if (Boolean(event.ticketingOff) === !wanted) {
    return done(eventId, "settings", wanted ? "Tickets are already on." : "Tickets are already off.");
  }
  try {
    await store.update("events", eventId, { ticketingOff: !wanted });
  } catch {
    return done(eventId, "settings", "Turning tickets off needs a database change that has not been run yet.");
  }
  // The jobs about selling tickets. A finished one stays where it is: that is history, not a plan.
  const steps = await store.list("steps", { eventId });
  const ticketJobs = steps.filter((s) => s.link === "ticketing" && !s.done);
  let moved = 0;
  for (const s of ticketJobs) {
    if (!wanted && !s.droppedAt) {
      if (await leaveOut(eventId, s.id, TICKETS_OFF_REASON)) moved++;
    } else if (wanted && s.droppedAt && s.decision === TICKETS_OFF_REASON) {
      await store.update("steps", s.id, { droppedAt: null });
      moved++;
    }
  }
  const jobs = `${moved} ticket job${moved === 1 ? "" : "s"}`;
  done(eventId, "settings", wanted
    ? `Tickets are on. The ticket page is back in More${moved ? `, and ${jobs} came back into the plan.` : "."}`
    : `Tickets are off. The page, the shop and the links to them are gone${moved ? `, and ${jobs} left your plan.` : "."}`);
}

export async function refundTicketOrder(eventId: string, orderId: string) {
  // A refund is running the event's money rather than spending the owner's: the guest asked for their
  // ticket money back out of the event's own Stripe balance, and whoever is on the ticket desk should
  // be able to do that. openAsOwner, not openAsAccountOwner, on purpose.
  await openAsOwner(eventId, true);
  const result = await refundOrderRow(eventId, orderId);
  if (!result.ok) refuse(eventId, result.error ?? "Stripe refused the refund");
  done(eventId, "ticketing", "Refunded");
}

// The calendar address the committee subscribes to.
//
// Made by pressing, not by looking: a page that writes on the way past is how a read turns into a
// change. Pressing again makes a new address and the old one stops working, which is what a link
// that gets forwarded further than it should needs.
export async function makeCalendarLink(eventId: string) {
  const { store } = await openAsOwner(eventId, true);
  try {
    await store.update("events", eventId, { calendarToken: newToken() });
  } catch {
    // Almost always the column is not there yet, because the calendar migration has not been run.
    // A refusal with the reason beats a 500 with a stack trace.
    refuse(eventId, "I could not make the calendar address just now. Have another go in a minute.");
  }
  done(eventId, "calendar", "New calendar address made. The old one has stopped working.");
}

// ─── Chat ───────────────────────────────────────────────────────
// The data work is in lib/chat.ts. These check who is asking, then send the page back.

export async function sendChat(eventId: string, fd: FormData) {
  const { session, event } = await open(eventId);
  const body = str(fd, "body").slice(0, 4000).trim();
  if (!body) return;
  if (!(await postChat(eventId, session.account.id, body))) return;
  // The person sending decides whether the others hear about it, and the box starts ticked: a
  // committee that is not told will not read it. Untick for the back and forth.
  if (fd.get("email") === "on") {
    const recipients = await chatRecipients(event, session.account.id, session.email);
    await notifyChat(event, session.account.name || "The organiser", body, recipients);
  }
  revalidatePath(`/e/${eventId}/chat`);
}

// Looking at the room is not a change to the event, so this works on a closed one too.
export async function markChatRead(eventId: string) {
  const { session } = await open(eventId, true);
  await markChatReadRow(eventId, session.account.id);
}
