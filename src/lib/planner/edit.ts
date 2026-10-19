import { redirect } from "next/navigation";
import { openEvent, type PlannerEvent } from "@/lib/events";
import { looksLikeEmail } from "@/lib/members";
import { moduleFor } from "@/lib/modules";
import { getStore, type Event } from "@/lib/store";
import { addDays, dayCountBetween, isDate } from "@/lib/dates";
import { isCurrency } from "@/lib/currencies";
import { isBasis } from "./money";
import { newBlockId, type BlockRef, type BlockTarget } from "./blocks";
import { storedPlan } from "./fromEvent";
import { newPerson, removeParticipant, rosterFor, withRoster } from "./sets";
import { VALID_KINDS, validatePack } from "./validate";
import type {
  CostAllocation,
  ItemBasis,
  ParticipantSet,
  Slot,
  TripBudget,
  TripDay,
  TripItem,
  TripPack,
  TripParticipant,
} from "./types";
import { isSlot } from "./types";

// Changing an event's plan.
//
// One place decides who may edit, what may be edited, and how it is written back, so no action can
// forget any of it. Every action in the editor goes through openForEdit() and save(), and both are
// here rather than in the action file.
//
// It edits `storedPlan` — the plan as stored — and never packFor, which folds the event's own name
// and dates over the top. Writing packFor back would bake today's name into the plan.

export interface OpenForEdit {
  event: PlannerEvent;
  pack: TripPack;
  /**
   * The row itself, which the app's own view of an event is not.
   *
   * The editor has one question that PlannerEvent cannot answer: whether there is anything to undo.
   * The undo point is a column about the plan rather than a part of it, so it lives here — read once,
   * in the one place that already decides what may be edited, rather than by each page that needs it.
   */
  row: Event;
}

/**
 * The page each surface is written through, as the module declares it in its own `pages`.
 *
 * This is the only place that decides whether a WRITE is allowed, and it asks the registry rather than
 * keeping a second list of which type has which page. It used to keep one — `["travel", "party",
 * "bbq"]` — which meant adding a type was four edits and a silent refusal if somebody forgot the
 * fourth. Now a type that declares the page can write to it, and a type that does not is refused, which
 * is the same rule the pages themselves follow (modulePage 404s on an undeclared segment).
 *
 * The reason a write needs its own check at all: a page cannot be reached for a type that does not
 * show it, but a form is a post to an action, and an action is addressable by anybody who can post.
 */
const SURFACE_SEGMENT = { plan: "board", guests: "guests" } as const;

/** The surface a caller is writing, for the guard below. */
export type EditSurface = keyof typeof SURFACE_SEGMENT;

/** Whether this event's type declares the page this write is aimed at. */
export function canWrite(module: string, surface: EditSurface): boolean {
  const mod = moduleFor(module);
  if (!mod) return false;

  // `guests` is the ENGINE's surface rather than a type's: an invitation is a fact about an event, so
  // every registered type may write it whether or not it shows a page for one. A trip asks nobody, and
  // still could — the model is there. `editor` is the plan's own pages, and a type that does not
  // declare them has no plan to edit.
  if (surface === "guests") return true;

  return mod.pages.some((page) => page.segment === SURFACE_SEGMENT[surface]);
}

/**
 * The event, its plan, the row, and the right to change all of it. Redirects rather than throwing.
 *
 * `surface` is which part of the plan is being written. It exists so that the check is "may THIS
 * PART of the event be changed" rather than "is this event editable at all": the engine's parts —
 * the day, the blocks on it — belong to every type, and a page a type does not declare has no form
 * to reach them from anyway.
 */
export async function openForEdit(eventId: string, surface: EditSurface = "plan"): Promise<OpenForEdit> {
  // Entitlement is openEvent's job, and it is the same rule everywhere: the account that made the
  // event, or anybody on its list of people.
  const { event } = await openEvent(eventId);

  // The module that owns this surface's pages. An event of another type goes back to its own page,
  // which is where its own pages are.
  if (!canWrite(event.module, surface)) redirect(`/e/${eventId}`);

  const store = await getStore();
  const row = await store.get("events", eventId);
  // openEvent() has just read this row to decide that this session may see it, so it is there. A row
  // that has gone in between is the one case with nothing to edit, and it is answered the same way a
  // row that was never there is.
  if (!row) redirect("/events");

  return { event, pack: storedPlan(event), row };
}

/**
 * Writes the plan back, and optionally something about the event itself.
 *
 * The row is read first, and that read is the whole of undo: what this write is about to replace —
 * the plan, the event's last day, the count — is kept in `undo_point` on the way past. Every write
 * keeps its predecessor BECAUSE every write comes through here, so moving a block, answering a press
 * link, giving somebody a job, setting a time, the budget, the roster and the dates are all one press
 * back rather than a list of the ones somebody remembered to wire up.
 */
export async function savePlan(
  eventId: string,
  pack: TripPack,
  patch: Partial<Event> = {},
  expect?: { rev: number },
): Promise<boolean> {
  // the plan IS CHECKED ON THE WAY IN, which it never was. validatePack() existed, was thorough, and
  // was called by thirty-seven tests and by nothing in the product — so every plan the app saved went
  // in unvalidated, and a bug in a form would have been written to the row and read back broken. The
  // contract now runs at the one door every write goes through.
  //
  // Errors refuse the write; warnings do not. A saved plan the app cannot read is worse than a refused
  // press, because the second one can be tried again. The throw lands on the app's error page, which
  // says the true thing: nothing was changed.
  const errors = validatePack(pack).filter((problem) => problem.level === "error");
  if (errors.length > 0) throw new PlanRejected(errors);

  const store = await getStore();
  const before = await store.get("events", eventId);

  // The version this write is making: one more than the row holds. Absent on a database that has not had
  // migration 0035, which is why it is spread in conditionally rather than written as undefined.
  const nextRev = typeof before?.rev === "number" ? before.rev + 1 : undefined;

  const body: Partial<Event> = {
    data: pack,
    ...patch,
    // A row that has gone is not this write's business: there is nothing to keep, and the update
    // below is the store's to refuse.
    ...(before ? { undoPoint: undoPointFor(before) } : {}),
    ...(nextRev === undefined ? {} : { rev: nextRev }),
  };

  // WITH A VERSION, A LOST RACE IS AN ANSWER RATHER THAN A SILENT OVERWRITE. Two guests answering one
  // invitation in the same second both read the same rev; the first lands, the second is refused and the
  // caller can read again and re-apply its one change. Without this the second write takes the first with
  // it and nobody ever knows.
  //
  // The caller that cares passes the rev it read (the guest answer does); every other call site keeps
  // last-one-wins until it is worth threading the version through, which is a signature change across
  // forty actions rather than a bug in this one.
  if (expect) {
    const written = await store.compareAndUpdate("events", eventId, body, { rev: expect.rev });
    return Boolean(written);
  }

  await store.update("events", eventId, body);
  return true;
}

/**
 * A plan that would not have read back, refused.
 *
 * Thrown rather than answered with a query string because it is not a person's mistake to correct in
 * the form: it means the code wrote something the code cannot read. The message names the first
 * problem, and the whole list is on the error for whoever reads the log.
 */
export class PlanRejected extends Error {
  readonly problems: string[];
  constructor(problems: { where: string; message: string }[]) {
    super(`That would have saved a plan the app cannot read: ${problems[0]?.message ?? "unknown"}`);
    this.name = "PlanRejected";
    this.problems = problems.map((problem) => `${problem.where}: ${problem.message}`);
  }
}

/* ---------------------------------------------------------------- the way back
 *
 * Undo is a swap rather than a copy, and that is the whole of it: the point a write left behind
 * becomes the event, and the event becomes the point. So the second press is the first press applied
 * to the row the first one left — redo costs nothing, needs no second column, no stack, and nothing
 * kept in step. undoPlan() is the one place that writes it.
 */

/**
 * The row as it was: every field a write through this door can change, and therefore every field undo
 * puts back.
 *
 * It was three — the plan, the last day, the count — while the same door ALSO wrote the event's own
 * name, date, place and currency. So undoing a rename put the days back and left the new name standing,
 * which is not "one press back". The four are optional because a point written before they were kept
 * has only the three, and saying nothing about a name is the right answer for such a point: undo puts
 * back what it kept.
 */
export interface UndoPoint {
  data: unknown;
  endDate: string | null;
  headcount: number;
  name?: string;
  date?: string;
  place?: string;
  currency?: string;
}

/** A row an undo can work on: the plan, the two figures that move with it, and the point beside them. */
export interface UndoRow extends UndoPoint {
  undoPoint?: unknown | null;
}

/**
 * The four columns an undo writes: the stored plan back onto the event, and what the event held into
 * the point, so the next press is a redo.
 */
export interface UndoWrite extends UndoPoint {
  undoPoint: UndoPoint;
}

/** What a write is about to replace, as the point that will put it back. */
export function undoPointFor(
  row: Pick<Event, "data" | "endDate" | "headcount"> &
    Partial<Pick<Event, "name" | "date" | "place" | "currency">>,
): UndoPoint {
  const point: UndoPoint = { data: row.data, endDate: row.endDate, headcount: row.headcount };
  if (row.name !== undefined) point.name = row.name;
  if (row.date !== undefined) point.date = row.date;
  if (row.place !== undefined) point.place = row.place;
  if (row.currency !== undefined) point.currency = row.currency;
  return point;
}

/**
 * The point a row carries, or null when there is nothing to undo.
 *
 * Read rather than trusted, because the column is jsonb and holds whatever is in it: a point with a
 * field missing would be written back as an event with a hole in it, and "there is nothing to undo"
 * is the better answer for a row this app cannot read. All three fields, or none.
 */
export function undoPointOf(row: Pick<Event, "undoPoint">): UndoPoint | null {
  const point = row.undoPoint;
  if (!point || typeof point !== "object" || Array.isArray(point)) return null;

  const held = point as Record<string, unknown>;
  if (!("data" in held)) return null;
  if (held.endDate !== null && typeof held.endDate !== "string") return null;
  if (typeof held.headcount !== "number") return null;

  // The event's own fields are optional and each is checked on its own: a point with three of them is
  // still a usable point, and the one it does not mention is the one undo leaves alone.
  const text = (key: string) => (typeof held[key] === "string" ? (held[key] as string) : undefined);
  const out: UndoPoint = { data: held.data, endDate: held.endDate as string | null, headcount: held.headcount };
  const name = text("name");
  const date = text("date");
  const place = text("place");
  const currency = text("currency");
  if (name !== undefined) out.name = name;
  if (date !== undefined) out.date = date;
  if (place !== undefined) out.place = place;
  if (currency !== undefined) out.currency = currency;
  return out;
}

/**
 * The write that puts a plan back, or null when there is nothing to put back.
 *
 * Both halves in one function because the two halves ARE the operation: the stored point becomes the
 * event, and what the event held becomes the stored point. Applying it twice is therefore where you
 * started, which is what makes the second press a redo.
 *
 * Written straight through the store rather than through savePlan(): this is not a plan edit, it is a
 * swap of the row's own columns, and what goes back is exactly what was stored — whatever shape that
 * is — rather than a plan the editor has parsed and would write again.
 */
export function undoSwap(row: UndoRow): UndoWrite | null {
  const point = undoPointOf(row);
  if (!point) return null;

  const back: UndoWrite = {
    data: point.data,
    endDate: point.endDate,
    headcount: point.headcount,
    undoPoint: undoPointFor(row),
  };
  // Only what the point actually holds. A point written before the event's own fields were kept has
  // the three, and the fields it does not mention are the fields undo leaves alone.
  if (point.name !== undefined) back.name = point.name;
  if (point.date !== undefined) back.date = point.date;
  if (point.place !== undefined) back.place = point.place;
  if (point.currency !== undefined) back.currency = point.currency;
  return back;
}

/* ------------------------------------------------------------------ the days */

/**
 * A day with nothing on it.
 *
 * Deliberately empty rather than filled with a suggestion: a day the organiser has not planned is a
 * real thing to see, and the itinerary says so instead of pretending.
 */
export function blankDay(city: string, n: number): TripDay {
  return { city, title: `Day ${n}`, items: [] };
}

/**
 * the plan's days, made to match a number.
 *
 * The event's dates and the plan's days are the same fact told twice — the length of the trip — so
 * they are never allowed to drift: lengthening the event appends days, shortening it trims them.
 * Without this, an event stretched to twelve days would silently show ten.
 */
export function fitDays(pack: TripPack, count: number): TripDay[] {
  const days = [...(pack.days ?? [])];
  const city = days.length ? days[days.length - 1].city : "First base";

  while (days.length > count) days.pop();
  while (days.length < count) days.push(blankDay(city, days.length + 1));
  return days;
}

/** Reads a day's worth of item fields out of a form. Arrays, so the rows line up by position. */
export function itemsFromForm(formData: FormData): TripItem[] {
  const ids = formData.getAll("itemId").map(String);
  const times = formData.getAll("itemTime").map(String);
  const slots = formData.getAll("itemSlot").map(String);
  const labels = formData.getAll("itemLabel").map(String);
  const details = formData.getAll("itemDetail").map(String);
  const costs = formData.getAll("itemCost").map(String);
  const kinds = formData.getAll("itemKind").map(String);
  const bases = formData.getAll("itemBasis").map(String);
  const allocations = formData.getAll("itemAllocation").map(String);
  // One scope control per row, addressed by the row's position rather than by its name, because a
  // form that posts twelve items posts twelve sets of the same fields in the same order.
  const modes = labels.map((_, i) => String(formData.get(`itemScopeMode-${i}`) ?? "all"));
  const removed = new Set(formData.getAll("removeItem").map(Number));

  return labels
    .map((label, i) => ({ label: label.trim(), i }))
    // A row whose label was cleared is a row somebody emptied, which means the same as removing it.
    .filter(({ label, i }) => label && !removed.has(i))
    .map(({ label, i }) => ({
      // Carried through the form so that renaming a block does not make it a different block: who is
      // in it, and everything the board knows about where it has been, hangs off this.
      id: ids[i]?.trim() || newBlockId(),
      time: times[i]?.trim() || undefined,
      // An unknown or missing slot reads as no slot, which is a block on the day at no particular
      // time — the row the board calls Anytime.
      slot: isSlot(slots[i]) ? (slots[i] as Slot) : undefined,
      label,
      detail: details[i]?.trim() || undefined,
      cost: Number(costs[i]) || 0,
      // Absent means "each", which is what every cost used to be, so a row written before this
      // existed keeps meaning what it meant.
      basis: isBasis(bases[i]) ? (bases[i] as ItemBasis) : "each",
      kind: (VALID_KINDS as readonly string[]).includes(kinds[i])
        ? (kinds[i] as TripItem["kind"])
        : "activity",
      participants: scopeFromForm(modes[i], formData.getAll(`itemScope-${i}`).map(String)),
      allocation: isAllocation(allocations[i]) ? (allocations[i] as CostAllocation) : undefined,
    }));
}

/**
 * The people a line is for, as a form gives them.
 *
 * "Everyone" clears the set rather than writing everybody into it, and that is the whole point of the
 * distinction sets.ts keeps: a line with no set is live, so somebody added to the trip tomorrow is on
 * it, while a set written down today is a snapshot and stays one. A set with nobody in it is a line
 * that costs nothing — validate.ts warns about it, and the editor says so on the row.
 */
function scopeFromForm(mode: string, ids: readonly string[]): ParticipantSet | undefined {
  if (mode !== "some") return undefined;
  return { participantIds: [...new Set(ids)] };
}

function isAllocation(value: string | undefined): value is CostAllocation {
  return value === "equal" || value === "per-person";
}

/* --------------------------------------------------------------- who is coming */

/**
 * The roster, as the editor's form gives it.
 *
 * A row carries the id of the person it is, so renaming somebody keeps their identity and every set
 * that names them — which is the reason costs refer to ids rather than to names. Removing a row goes
 * through removeParticipant(), so the person also comes out of every group, every scoped line and
 * every packing item rather than lingering as an id nothing displays. An empty roster is allowed: the
 * trip is still a plan, it just has nobody on it, and every shared cost divides by one.
 *
 * A row may carry an email. It is optional and nothing in the money reads it — it exists so the
 * People page can put the person on the event with one press, and it is kept only when it looks
 * like an address, because an email field that will not parse is a typo rather than a decision.
 */
export function rosterFromForm(formData: FormData, pack: TripPack): { pack: TripPack; headcount: number } {
  const ids = formData.getAll("participantId").map(String);
  const names = formData.getAll("participantName").map(String);
  const emails = formData.getAll("participantEmail").map(String);
  const removed = new Set(formData.getAll("removeParticipant").map(Number));
  const known = new Map(rosterFor(pack).map((person) => [person.id, person]));

  const dropped = new Set<string>();
  ids.forEach((id, i) => {
    if (removed.has(i) && id) dropped.add(id);
  });

  const people: TripParticipant[] = [];
  ids.forEach((id, i) => {
    if (removed.has(i)) return;
    const name = (names[i] ?? "").trim().slice(0, 60);
    const email = (emails[i] ?? "").trim().toLowerCase();
    const person = id ? known.get(id) : undefined;
    if (person) {
      people.push({
        ...person,
        name: name || person.name,
        email: looksLikeEmail(email) ? email : email ? person.email : undefined,
      });
      return;
    }
    // A row with no id is somebody just added. A blank name is still a person — the count is the
    // thing the money needs, and "Person 3" is what every pack that names nobody already says.
    people.push({ ...newPerson(people.length + 1), ...(name ? { name } : {}), ...(looksLikeEmail(email) ? { email } : {}) });
  });

  let next = withRoster(pack, people);
  dropped.forEach((id) => {
    if (!people.some((person) => person.id === id)) next = removeParticipant(next, id);
  });

  return { pack: next, headcount: people.length };
}

/* -------------------------------------------------------------------- the board
 *
 * Where a block is, as the board's forms and gestures describe it: by position, not by id. A plan
 * written before blocks had ids still has positions, so the board works on every event rather than
 * only on the ones somebody has moved something on. The id is minted by the move that first needs it.
 */

/**
 * A whole number out of a form, or null when the field is not there.
 *
 * The distinction is the whole point: `Number("")` is 0, so a missing position read as the number
 * zero puts a block at the TOP of a row rather than at the end of it. That is not a hypothetical —
 * it is what every Move to in the menu did until a browser was pointed at it.
 */
function fieldNumber(formData: FormData, name: string): number | null {
  const raw = formData.get(name);
  if (raw === null) return null;
  const text = String(raw).trim();
  if (!text) return null;
  const value = Number(text);
  return Number.isInteger(value) ? value : null;
}

/**
 * Which day a form names, the tray included, or null when it does not name one.
 *
 * The same distinction as fieldNumber() and for the same reason: a day that is not there is not day
 * zero, and a form that posts neither must be refused rather than quietly moving something on the
 * first day of the trip.
 */
function dayFromForm(formData: FormData, name: string): number | "pool" | null {
  const raw = formData.get(name);
  if (raw === null) return null;
  const text = String(raw).trim();
  if (text === "pool") return "pool";
  const value = Number(text);
  return Number.isInteger(value) && value >= 0 ? value : null;
}

/** Where a block is now. Two hidden fields, and the tray is the day called "pool". */
export function refFromForm(formData: FormData, prefix = "from"): BlockRef | null {
  const day = dayFromForm(formData, `${prefix}Day`);
  if (day === null) return null;

  const index = fieldNumber(formData, `${prefix}Index`);
  if (index === null || index < 0) return null;

  return { day, index };
}

/** Where a block is going: a day and a row of it, or the tray. */
export function targetFromForm(formData: FormData, prefix = "to"): BlockTarget | null {
  const day = dayFromForm(formData, `${prefix}Day`);
  if (day === null) return null;
  if (day === "pool") return { day: "pool" };

  const slot = String(formData.get(`${prefix}Slot`) ?? "");
  const at = fieldNumber(formData, `${prefix}At`);
  return {
    day,
    // "anytime" and anything else the app does not recognise both mean no slot, which is the row the
    // board draws first. A block that lands there has no position within the day's times, and says so.
    slot: isSlot(slot) ? slot : null,
    // Absent means the end of the row. Zero means the front of it, and the two are not the same thing.
    at: at !== null && at >= 0 ? at : undefined,
  };
}

/**
 * One block's own fields, as a form of its own gives them.
 *
 * The day editor posts a whole day and reads the blocks out of arrays by POSITION — the nth itemTime
 * belongs to the nth itemLabel. That is right for one form holding a day, and wrong for the plan, where
 * every block is its own form and a block's identity is its id rather than its place in a list. So this
 * reads single fields with no positions in them at all, and everything it does not recognise it leaves
 * alone: a form that does not carry a cost must not zero the cost.
 *
 * The id is never taken from the form. It is what makes a move a move, and the caller has already
 * found the block by it.
 */
export function blockFieldsFromForm(formData: FormData, current: TripItem): TripItem {
  const text = (name: string) => String(formData.get(name) ?? "").trim();
  const out: TripItem = { ...current };

  const has = (name: string) => formData.has(name);

  if (has("label")) out.label = text("label").slice(0, 120) || current.label;
  if (has("time")) out.time = text("time").slice(0, 10) || undefined;
  if (has("detail")) out.detail = text("detail").slice(0, 400) || undefined;

  if (has("slot")) {
    const slot = text("slot");
    if (isSlot(slot)) out.slot = slot;
    else delete out.slot;
  }
  if (has("kind")) {
    const kind = text("kind");
    if ((VALID_KINDS as readonly string[]).includes(kind)) out.kind = kind as TripItem["kind"];
  }
  if (has("basis")) {
    const basis = text("basis");
    if (isBasis(basis)) out.basis = basis;
  }
  if (has("cost")) {
    const cost = Number(text("cost"));
    out.cost = Number.isFinite(cost) && cost > 0 ? Math.round(cost * 100) / 100 : 0;
  }

  // Who a block is for is NOT read here. It has its own control on the same card ("Who's in"), because
  // it is a different question from what the block is — and two forms writing the same set is how a
  // plan comes to disagree with itself.
  return out;
}

/**
 * A block written down and not placed.
 *
 * Only a label is asked for, and an empty one is nothing: an idea with a name and no price yet is the
 * whole point of a tray, so the cost is optional and means "not priced" rather than zero.
 */
export function blockFromForm(formData: FormData): TripItem | null {
  const label = String(formData.get("blockLabel") ?? "").trim().slice(0, 120);
  if (!label) return null;

  const kind = String(formData.get("blockKind") ?? "");
  return {
    id: newBlockId(),
    label,
    cost: Number(formData.get("blockCost")) || 0,
    kind: (VALID_KINDS as readonly string[]).includes(kind) ? (kind as TripItem["kind"]) : "activity",
  };
}

/**
 * Who a block is for, as the card's form gives it.
 *
 * "Everyone" is null — the absence of a set rather than a list of everybody — and the mode field is
 * what tells the two apart. Without it, a form with every box unticked would be indistinguishable from
 * one where nobody was asked, and the second of those means nobody is on the block.
 */
export function scopeIdsFromForm(formData: FormData, prefix = "who"): string[] | null {
  const mode = String(formData.get(`${prefix}Mode`) ?? "all");
  if (mode !== "some") return null;
  return [...new Set(formData.getAll(`${prefix}Id`).map(String).filter(Boolean))];
}

/**
 * The three numbers the budget page is judged against, and the one comparison it can make, as a
 * form gives them.
 *
 * All three are optional, and a field the form does not mention is LEFT ALONE rather than zeroed: a
 * page that shows two of the three must not clear the third by saying nothing about it. A field that
 * is there and empty is zero, which is the same as not set — the budget page already treats a target
 * of nothing as no target and hides the verdict that would judge against it.
 *
 * The comparison against an even split is a choice rather than a number, and the form always says
 * which way it stands: a hidden "off" under a box that adds "on" when it is ticked, so an unticked
 * box is an answer rather than an absence. A form that says nothing about it at all leaves the
 * plan's own answer exactly as it was — the same leave-alone rule the numbers follow.
 *
 * The categories and the flight scope ride along untouched. They belong to the plan's shape rather
 * than to this form, and a parse that dropped them would take the donut's colours with it.
 */
export function budgetFromForm(formData: FormData, current: TripBudget = {}): TripBudget {
  const out: TripBudget = { ...current };

  const fields = [
    ["target", "targetPerPerson"],
    ["flights", "flightsPerPerson"],
    ["buffer", "bufferPerDay"],
    ["ticketPrice", "pricePerPlace"],
  ] as const;

  for (const [field, key] of fields) {
    const raw = formData.get(field);
    if (raw === null) continue;
    const value = Number(String(raw).trim());
    // A minus, a word, or nothing at all reads as zero rather than as "leave it as it was": somebody
    // typed in that box, and a figure nobody meant is worse than no figure.
    out[key] = Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : 0;
  }

  const evenSaid = formData.getAll("evenSplit").map(String);
  if (evenSaid.length) out.evenSplit = evenSaid.includes("on");

  return out;
}

/**
 * Make sure the money the budget now holds has somewhere to land.
 *
 * computeBudget() counts flights and the daily buffer ONLY into a category that claims their source.
 * Without one the figure is in the pack, absent from every total, and nothing says so — which is the
 * failure this project calls money with nowhere to land, and it is one this app can now cause from a
 * form: a plan whose budget lists no Flights line, and somebody typing a flight estimate into it.
 *
 * So the save carries the line with the number. It is the app adding a category to somebody's budget,
 * which it does not do lightly, and the page says so where the numbers are entered. An existing
 * category whose id happens to be taken is left alone: the new one gets a free id rather than a
 * duplicate, because two rows with one id is a worse state than an ugly second label.
 */
export function withMoneyCategories(budget: TripBudget): TripBudget {
  const categories = [...(budget.categories ?? [])];
  const claims = (source: "flights" | "buffer") => categories.some((c) => c.source === source);
  const free = (base: string) => {
    const taken = new Set(categories.map((c) => c.id));
    if (!taken.has(base)) return base;
    for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
  };

  if (Number(budget.flightsPerPerson) > 0 && !claims("flights")) {
    categories.push({
      id: free("flights"),
      label: "Flights and getting there",
      color: "#12212e",
      source: "flights",
    });
  }
  if (Number(budget.bufferPerDay) > 0 && !claims("buffer")) {
    categories.push({ id: free("buffer"), label: "Buffer", color: "#8ea1b1", source: "buffer" });
  }

  return { ...budget, categories };
}

/* ----------------------------------------------------------------- the event */

/**
 * The event's own fields, as a form gives them.
 *
 * Returns the patch for the row plus the day count, so the caller can keep the plan's days in step.
 * Refuses a date that is not a date and an end before the start, quietly: the fields come back as
 * they were rather than as an error, because a mistyped date should not lose the rest of the form.
 *
 * The currency is the same bargain: a code the app offers, or the one the event already had. A
 * currency nobody recognises would print figures with no symbol at all, which is worse than ignoring
 * the field.
 */
export function eventFields(formData: FormData, event: PlannerEvent): { patch: Partial<Event>; days: number } {
  const name = String(formData.get("name") ?? "").trim().slice(0, 120) || event.name;

  const asked = String(formData.get("date") ?? "").trim();
  const date = isDate(asked) ? asked : event.date;

  const askedEnd = String(formData.get("endDate") ?? "").trim();
  const endDate = isDate(askedEnd) && askedEnd >= date ? askedEnd : date;

  const askedCurrency = String(formData.get("currency") ?? "").trim().toUpperCase();
  const currency = isCurrency(askedCurrency) ? askedCurrency : event.currency;

  // A form with no headcount field leaves the count alone rather than setting it to zero. The field
  // is not rendered once the plan has a roster — the list decides who is coming — and a missing field
  // read as a number is how a saved name would silently empty the trip.
  const askedHeadcount = formData.get("headcount");

  return {
    patch: {
      name,
      date,
      endDate,
      place: String(formData.get("place") ?? "").trim().slice(0, 160),
      ...(askedHeadcount === null
        ? {}
        : { headcount: Math.max(0, Math.min(100_000, Math.round(Number(askedHeadcount)) || 0)) }),
      currency,
    },
    days: Math.max(1, dayCountBetween(date, endDate)),
  };
}

/** The last day of a trip that runs for `days` from `date`. */
export function endDateFor(date: string, days: number): string {
  return addDays(date, Math.max(0, days - 1));
}

/**
 * The room, as a form gives it.
 *
 * The basis is the point of it: a room is one price for the room, so the editor offers "once" for a
 * line that is being filled in — and "each" is there for the places that really do charge per head,
 * a hostel bed or a per-person resort fee, and for every line that was here before this existed.
 *
 * An absent basis reads as "each" here, matching lodgingBasis(), so a form that somehow omits the
 * field cannot quietly change what a price means.
 */
export function lodgingFromForm(formData: FormData, place: string): TripDay["lodging"] {
  if (!place) return undefined;
  const asked = String(formData.get("lodgingBasis") ?? "");
  const allocation = String(formData.get("lodgingAllocation") ?? "");
  return {
    place: place.slice(0, 160),
    cost: Math.max(0, Math.round(Number(formData.get("lodgingCost") ?? 0)) || 0),
    basis: isBasis(asked) ? (asked as ItemBasis) : "each",
    participants: scopeFromForm(String(formData.get("lodgingScopeMode") ?? "all"), formData.getAll("lodgingScope").map(String)),
    allocation: isAllocation(allocation) ? allocation : undefined,
  };
}
