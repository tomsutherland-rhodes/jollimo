"use server";

import { redirect } from "next/navigation";
import {
  blankDay,
  endDateFor,
  eventFields,
  fitDays,
  itemsFromForm,
  lodgingFromForm,
  openForEdit,
  rosterFromForm,
  savePlan,
} from "@/lib/planner/edit";
import { newPerson, rosterFor, withRoster } from "@/lib/planner/sets";
import type { TripDay, TripItem, TripPack } from "@/lib/planner/types";

// The editor's actions.
//
// Every one of them starts with openForEdit(), which checks the session, the ownership and the event
// type, and redirects rather than throwing when any of it is wrong. Nothing here reads the account
// itself, so nothing here can get it wrong.
//
// A button inside a day's form carries its own name and value, which is how "remove this row" is a
// submit rather than a script: the row's index arrives in the form data and the day is rebuilt
// without it. No client-side state anywhere.

const edit = (id: string) => `/e/${id}/edit`;

/** A day, as the form has it — with an optional row appended for "add". */
function dayFromForm(formData: FormData, current: TripDay, extra?: TripItem): TripDay {
  const lodgingPlace = String(formData.get("lodgingPlace") ?? "").trim();
  const items = itemsFromForm(formData);
  if (extra) items.push(extra);

  return {
    ...current,
    city: String(formData.get("city") ?? "").trim().slice(0, 80) || current.city,
    title: String(formData.get("title") ?? "").trim().slice(0, 120) || current.title,
    note: String(formData.get("note") ?? "").trim().slice(0, 600) || undefined,
    lodging: lodgingFromForm(formData, lodgingPlace),
    items,
  };
}

function dayAt(pack: TripPack, index: number): TripDay | null {
  const days = pack.days ?? [];
  return index >= 0 && index < days.length ? days[index] : null;
}

/** Save one day: its words, where you sleep, and everything on it. */
export async function saveDay(formData: FormData) {
  const eventId = String(formData.get("eventId") ?? "");
  const index = Number(formData.get("day") ?? -1);
  const { pack } = await openForEdit(eventId);

  const current = dayAt(pack, index);
  if (!current) redirect(edit(eventId));

  const days = [...(pack.days ?? [])];
  days[index] = dayFromForm(formData, current);

  await savePlan(eventId, { ...pack, days });
  redirect(`${edit(eventId)}#day-${index + 1}`);
}

/**
 * Add an empty row to a day.
 *
 * It saves the day first, so a half-typed row is not thrown away by asking for another one. The new
 * row has no label and will be dropped if it is left that way — an empty row is a question, not an
 * item.
 */
export async function addItem(formData: FormData) {
  const eventId = String(formData.get("eventId") ?? "");
  const index = Number(formData.get("day") ?? -1);
  const { pack } = await openForEdit(eventId);

  const current = dayAt(pack, index);
  if (!current) redirect(edit(eventId));

  const days = [...(pack.days ?? [])];
  days[index] = dayFromForm(formData, current, { time: "", label: "", detail: "", cost: 0, basis: "each", kind: "activity" });

  await savePlan(eventId, { ...pack, days });
  redirect(`${edit(eventId)}#day-${index + 1}`);
}

/** Another day at the end, and the event's last day moved out to meet it. */
export async function addDay(formData: FormData) {
  const eventId = String(formData.get("eventId") ?? "");
  const { event, pack } = await openForEdit(eventId);

  const days = [...(pack.days ?? [])];
  const city = days.length ? days[days.length - 1].city : "First base";
  days.push(blankDay(city, days.length + 1));

  await savePlan(eventId, { ...pack, days }, { endDate: endDateFor(event.date, days.length) });
  redirect(`${edit(eventId)}#day-${days.length}`);
}

/** A day fewer, and the last day pulled back in. Never fewer than one. */
export async function deleteDay(formData: FormData) {
  const eventId = String(formData.get("eventId") ?? "");
  const index = Number(formData.get("day") ?? -1);
  const { event, pack } = await openForEdit(eventId);

  if (!dayAt(pack, index)) redirect(edit(eventId));

  const days = (pack.days ?? []).filter((_, i) => i !== index);
  const count = Math.max(1, days.length);

  await savePlan(
    eventId,
    { ...pack, days: days.length ? days : [blankDay("First base", 1)] },
    { endDate: endDateFor(event.date, count) },
  );
  redirect(edit(eventId));
}

/**
 * The event's own fields.
 *
 * Its name, its dates and its numbers are the event's, not the plan's, so they live in columns
 * rather than in `data`. Changing the length re-fits the plan's days, because the two are the same
 * fact told twice.
 */
export async function saveDetails(formData: FormData) {
  const eventId = String(formData.get("eventId") ?? "");
  const { event, pack } = await openForEdit(eventId);

  const { patch, days } = eventFields(formData, event);
  await savePlan(eventId, { ...pack, days: fitDays(pack, days) }, patch);
  redirect(edit(eventId));
}

/* ------------------------------------------------------------- who is coming */

/**
 * The plan's roster — who the money is divided between.
 *
 * Not the People tab, which is who may work on the event: those are two different questions and the
 * app keeps two different lists, because the treasurer is on one and is not coming. The headcount on
 * the row goes with this list, since the events page shows that number and it should not disagree
 * with the list this page is editing.
 */
export async function saveRoster(formData: FormData) {
  const eventId = String(formData.get("eventId") ?? "");
  const { pack } = await openForEdit(eventId);

  const { pack: next, headcount } = rosterFromForm(formData, pack);
  await savePlan(eventId, next, { headcount });
  redirect(`${edit(eventId)}#who`);
}

/**
 * One more person, at the end of the list.
 *
 * It saves the form first, so a name typed on another row is not thrown away by asking for one more —
 * the same bargain addItem() makes on a day.
 */
export async function addPerson(formData: FormData) {
  const eventId = String(formData.get("eventId") ?? "");
  const { pack } = await openForEdit(eventId);

  const { pack: saved } = rosterFromForm(formData, pack);
  const people = rosterFor(saved);
  const next = withRoster(saved, [...people, newPerson(people.length + 1)]);

  await savePlan(eventId, next, { headcount: people.length + 1 });
  redirect(`${edit(eventId)}#who`);
}
