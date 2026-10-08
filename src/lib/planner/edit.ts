import { redirect } from "next/navigation";
import { openEvent, type PlannerEvent } from "@/lib/events";
import { moduleFor } from "@/lib/modules";
import { getStore, type Event } from "@/lib/store";
import { addDays, dayCountBetween, isDate } from "@/lib/dates";
import { isCurrency } from "@/lib/currencies";
import { isBasis } from "./money";
import { storedPlan } from "./fromEvent";
import { VALID_KINDS } from "./validate";
import type { ItemBasis, TripDay, TripItem, TripPack } from "./types";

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
}

/** The event, its plan, and the right to change both. Redirects rather than throwing. */
export async function openForEdit(eventId: string): Promise<OpenForEdit> {
  // Entitlement is openEvent's job, and it is the same rule everywhere: the account that made the
  // event, or anybody on its list of people.
  const { event } = await openEvent(eventId);

  // The editor is travel's, so an event of another type goes back to its own page.
  if (moduleFor(event.module)?.key !== "travel") redirect(`/e/${eventId}`);

  return { event, pack: storedPlan(event) };
}

/** Writes the plan back, and optionally something about the event itself. */
export async function savePlan(eventId: string, pack: TripPack, patch: Partial<Event> = {}): Promise<void> {
  const store = await getStore();
  await store.update("events", eventId, { data: pack, ...patch });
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
 * The plan's days, made to match a number.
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
  const times = formData.getAll("itemTime").map(String);
  const labels = formData.getAll("itemLabel").map(String);
  const details = formData.getAll("itemDetail").map(String);
  const costs = formData.getAll("itemCost").map(String);
  const kinds = formData.getAll("itemKind").map(String);
  const bases = formData.getAll("itemBasis").map(String);
  const removed = new Set(formData.getAll("removeItem").map(Number));

  return labels
    .map((label, i) => ({ label: label.trim(), i }))
    // A row whose label was cleared is a row somebody emptied, which means the same as removing it.
    .filter(({ label, i }) => label && !removed.has(i))
    .map(({ label, i }) => ({
      time: times[i]?.trim() || undefined,
      label,
      detail: details[i]?.trim() || undefined,
      cost: Number(costs[i]) || 0,
      // Absent means "each", which is what every cost used to be, so a row written before this
      // existed keeps meaning what it meant.
      basis: isBasis(bases[i]) ? (bases[i] as ItemBasis) : "each",
      kind: (VALID_KINDS as readonly string[]).includes(kinds[i])
        ? (kinds[i] as TripItem["kind"])
        : "activity",
    }));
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

  return {
    patch: {
      name,
      date,
      endDate,
      place: String(formData.get("place") ?? "").trim().slice(0, 160),
      headcount: Math.max(0, Math.min(100_000, Math.round(Number(formData.get("headcount") ?? 0)) || 0)),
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
  return {
    place: place.slice(0, 160),
    cost: Math.max(0, Math.round(Number(formData.get("lodgingCost") ?? 0)) || 0),
    basis: isBasis(asked) ? (asked as ItemBasis) : "each",
  };
}
