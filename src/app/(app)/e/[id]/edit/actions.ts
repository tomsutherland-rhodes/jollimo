"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import {
  blankDay,
  blockFromForm,
  budgetFromForm,
  endDateFor,
  eventFields,
  fitDays,
  itemsFromForm,
  lodgingFromForm,
  openForEdit,
  refFromForm,
  savePlan,
  scopeIdsFromForm,
  targetFromForm,
  withMoneyCategories,
} from "@/lib/planner/edit";
import { locateBlock, moveBlockInPack, newBlockId, poolOf, withOwner, withScope, withTime } from "@/lib/planner/blocks";
import { viewerParticipant, withAgreement } from "@/lib/planner/sets";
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
const board = (id: string) => `/e/${id}/board`;
const budgetPage = (id: string) => `/e/${id}/budget`;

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

/**
 * Where a save should send the person afterwards, or null when the form did not say.
 *
 * The same day form is used by the editor and by the itinerary, so it cannot decide this for itself: a
 * save on the itinerary that landed in the editor would be the page throwing the reader out of the
 * place they were working. The form says where it came from, and only a path of this site is honoured.
 */
function cameFrom(formData: FormData): string | null {
  const asked = String(formData.get("back") ?? "").trim();
  return asked.startsWith("/") ? asked : null;
}

/**
 * Where saving a day lands: the day, on the page it was saved from.
 *
 * `?day=` as well as `#day-` because they do different jobs. The anchor scrolls to the day; the query
 * is what the itinerary reads to open that day's form again. Without it, a page re-render closes the
 * form somebody is working in — which turns "add a thing, then fill it in" into two jobs and a
 * scroll hunt — and a redirect to the page you are already on can drop an anchor entirely.
 */
function backToDay(formData: FormData, eventId: string, index: number): string {
  const day = index + 1;
  const back = cameFrom(formData);
  if (!back) return `${edit(eventId)}#day-${day}`;
  return `${back}${back.includes("?") ? "&" : "?"}day=${day}#day-${day}`;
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
  redirect(backToDay(formData, eventId, index));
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
  days[index] = dayFromForm(formData, current, {
    id: newBlockId(),
    time: "",
    label: "",
    detail: "",
    cost: 0,
    basis: "each",
    kind: "activity",
  });

  await savePlan(eventId, { ...pack, days });
  redirect(backToDay(formData, eventId, index));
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
  // No anchor: the day that was deleted is not there to scroll to, so this lands at the top of
  // wherever the person was — the editor, or the itinerary they were reading.
  redirect(cameFrom(formData) ?? edit(eventId));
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

/* ------------------------------------------------------------------- the board */

/** What a move came to. The quiet entry point hands this back; the form one is answered with a page. */
export type MoveWord = "ok" | "no-block" | "no-day";

/** The move itself, whichever entry point asked for it. */
async function applyMove(formData: FormData): Promise<MoveWord> {
  const eventId = String(formData.get("eventId") ?? "");
  const ref = refFromForm(formData);
  const target = targetFromForm(formData);
  if (!ref || !target) return "no-block";

  const { pack } = await openForEdit(eventId);
  const outcome = moveBlockInPack(pack, ref, target);
  if (!outcome.ok) return outcome.why;

  await savePlan(eventId, outcome.pack);
  revalidatePath(board(eventId));
  return "ok";
}

/**
 * One block, moved — the form's way in.
 *
 * This is the path every gesture has to be able to fall back on: a menu on a card, a phone with no
 * JavaScript, a keyboard, or a pointer that cannot drag. It answers with a page, because a browser is
 * what asked, and a failure comes back as a page that says what went wrong rather than as a block
 * sitting where it was with nothing said.
 */
export async function moveBlock(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const word = await applyMove(formData);
  redirect(word === "ok" ? board(eventId) : `${board(eventId)}?err=${word}`);
}

/**
 * The same move, for a gesture — the way in for the drag and the tap.
 *
 * It revalidates and hands back the word instead of redirecting, because a redirect in the middle of
 * a drag moves the page out from under the person doing it. Everything it does is applyMove(), so
 * there is no second implementation of a move for a second kind of caller to drift away from.
 */
export async function moveBlockQuiet(formData: FormData): Promise<MoveWord> {
  return applyMove(formData);
}

/**
 * An idea for the tray, written down before it has a day.
 *
 * Nothing is placed: a block with no day is on no page and in no total, which is what makes a tray
 * safe to fill in. Placing it is a move, and it is the same move as any other.
 */
export async function addToPool(formData: FormData) {
  const eventId = String(formData.get("eventId") ?? "");
  const block = blockFromForm(formData);
  const { pack } = await openForEdit(eventId);

  if (!block) redirect(`${board(eventId)}?err=nothing-to-add`);

  await savePlan(eventId, { ...pack, pool: [...poolOf(pack), block] });
  revalidatePath(board(eventId));
  redirect(board(eventId));
}

/* ------------------------------------------------------------------ the money */

/**
 * The three numbers the budget page is judged against: a target a person, the flights, the daily pad.
 *
 * Until now nothing in the app could set any of them. They arrived from the template as zero and no
 * page or action could change them, which meant the verdicts the budget page renders — under target,
 * over target, the target marker on every bar — could never fire on a real event. This is the write
 * side of all three, and it writes only those: the categories and the people a flight estimate is for
 * are the plan's shape, and a form about three numbers must not disturb them.
 */
export async function saveBudget(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const { pack } = await openForEdit(eventId);

  const money = withMoneyCategories(budgetFromForm(formData, pack.budget));
  await savePlan(eventId, { ...pack, budget: money });
  revalidatePath(budgetPage(eventId));
  redirect(budgetPage(eventId));
}

/* ----------------------------------------------------------------- when it is */

/**
 * The quick path: when is this block?
 *
 * The board asks one question and moves the block to the row the answer falls in — 09:30 puts it in the
 * morning, 19:00 in the evening — which is what makes the time clickable rather than a field to fill in
 * and then a drag to match. Clearing the time puts the block in Anytime, because that is what a thing
 * with no time of its own is. A time the app cannot read ("after lunch") is kept and the row is left
 * where it was: the plan is allowed to hold words, and the app is not the one to decide they mean
 * nothing.
 *
 * The block's id rides along so a page that has gone stale cannot put somebody's time on whatever has
 * been moved into that position since — the same guard the press links use.
 */
export async function setBlockTime(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const ref = refFromForm(formData);
  if (!ref) redirect(`${board(eventId)}?err=no-block`);

  const { pack } = await openForEdit(eventId);
  const outcome = withTime(pack, ref, String(formData.get("time") ?? ""), String(formData.get("block") ?? ""));
  if (!outcome.ok) redirect(`${board(eventId)}?err=${outcome.why}`);

  await savePlan(eventId, outcome.pack);
  revalidatePath(board(eventId));
  redirect(board(eventId));
}

/* ------------------------------------------------------------- who looks after it */

/**
 * Who is looking after one thing on the plan.
 *
 * The owner is a pair of hands rather than a payer, so this saves the block and nothing else: no money
 * moves, no scope changes, and the block stays where it is. A blank means nobody, which is a real
 * answer — somebody dropping out leaves their blocks needing somebody else.
 *
 * Like every other block edit, the id the form was drawn with rides along, so a stale page cannot put
 * somebody's name on whatever has been moved into that position since.
 */
export async function setBlockOwner(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const ref = refFromForm(formData);
  if (!ref) redirect(`${board(eventId)}?err=no-block`);

  const { pack } = await openForEdit(eventId);
  const outcome = withOwner(pack, ref, String(formData.get("owner") ?? ""), String(formData.get("block") ?? ""));
  if (!outcome.ok) redirect(`${board(eventId)}?err=${outcome.why}`);

  await savePlan(eventId, outcome.pack);
  revalidatePath(board(eventId));
  redirect(board(eventId));
}

/* ------------------------------------------------------------------ who is in */

/** What setting who is on a block came to. */
export type ScopeWord = "ok" | "no-block" | "everyone";

/**
 * Who a block is for, as the card's form gives it.
 *
 * This is the lego half of the idea and it is one field: not everybody does every activity, so a block
 * names the people it is for, and the money follows them — the cost was never per block, it is per
 * person divided between whoever the block names.
 */
export async function setBlockScope(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const ref = refFromForm(formData);
  const { pack } = await openForEdit(eventId);

  if (!ref) redirect(`${board(eventId)}?err=no-block`);

  const outcome = withScope(pack, ref, scopeIdsFromForm(formData));
  if (!outcome.ok) redirect(`${board(eventId)}?err=${outcome.why}`);

  await savePlan(eventId, outcome.pack);
  revalidatePath(board(eventId));
  redirect(board(eventId));
}

/**
 * Somebody put on a block by dragging their name onto it.
 *
 * A block that names nobody is EVERYBODY, and "everybody plus one" is not something this model can
 * say — so that is refused with a word rather than quietly turning a whole-group braai into a
 * two-person one. Taking somebody off is the card's form: a drag can add, and it cannot subtract.
 */
export async function addToBlockQuiet(formData: FormData): Promise<ScopeWord> {
  const eventId = String(formData.get("eventId") ?? "");
  const ref = refFromForm(formData);
  const person = String(formData.get("personId") ?? "");
  if (!ref || !person) return "no-block";

  const { pack } = await openForEdit(eventId);
  const found = locateBlock(pack, ref);
  if (!found) return "no-block";
  if (!found.block.participants) return "everyone";

  const outcome = withScope(pack, ref, [...found.block.participants.participantIds, person]);
  if (!outcome.ok) return "no-block";

  await savePlan(eventId, outcome.pack);
  revalidatePath(board(eventId));
  return "ok";
}

/** An idea nobody wants after all. Only the tray offers this: a planned block is the editor's to cut. */
export async function forgetBlock(formData: FormData) {
  const eventId = String(formData.get("eventId") ?? "");
  const ref = refFromForm(formData);
  const { pack } = await openForEdit(eventId);

  if (!ref) redirect(`${board(eventId)}?err=no-block`);

  const found = locateBlock(pack, ref);
  if (!found) redirect(`${board(eventId)}?err=no-block`);

  const next: TripPack =
    ref.day === "pool"
      ? { ...pack, pool: poolOf(pack).filter((_, i) => i !== ref.index) }
      : {
          ...pack,
          days: (pack.days ?? []).map((day, i) =>
            i === ref.day ? { ...day, items: (day.items ?? []).filter((_, j) => j !== ref.index) } : day,
          ),
        };

  await savePlan(eventId, next);
  revalidatePath(board(eventId));
  redirect(board(eventId));
}

/* ------------------------------------------------------------------- a note on people
 *
 * The roster, the groups and the bridge between them and the event's access list moved to the
 * People page — people/actions.ts — where the three cards they belong to now live. They still
 * write through rosterFromForm(), withGroup() and the same savePlan() as everything here; only
 * their home changed.
 */

/* ----------------------------------------------------------------- the agreement */

/**
 * One person's own press on The Plan: this is the plan, and I am on it.
 *
 * The press is matched by the email on a roster row, so it cannot be given for somebody else and
 * it cannot be given by somebody who is not coming. A viewer no row recognises is sent back with
 * a word rather than a button that would record nothing.
 */
export async function agreePlan(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const { pack } = await openForEdit(eventId);
  const session = await getSession();

  const person = session ? viewerParticipant(pack, session.email) : null;
  if (!person) redirect(`${board(eventId)}?err=consensus`);

  await savePlan(eventId, withAgreement(pack, person.id, true));
  revalidatePath(board(eventId));
  redirect(board(eventId));
}

/** The same press, taken back. Consensus that cannot be withdrawn is not consensus. */
export async function withdrawAgreement(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const { pack } = await openForEdit(eventId);
  const session = await getSession();

  const person = session ? viewerParticipant(pack, session.email) : null;
  if (!person) redirect(`${board(eventId)}?err=consensus`);

  await savePlan(eventId, withAgreement(pack, person.id, false));
  revalidatePath(board(eventId));
  redirect(board(eventId));
}
