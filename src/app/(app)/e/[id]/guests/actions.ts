"use server";

import { redirect } from "next/navigation";
import { longDate } from "@/lib/dates";
import { guestInvitationLetter } from "@/lib/invitation";
import { sendMail } from "@/lib/mail";
import { ownerForEvent } from "@/lib/members";
import { openForEdit, savePlan } from "@/lib/planner/edit";
import { guestPath } from "@/lib/planner/guestLink";
import { guestsFromForm, guestsOf, newGuest } from "@/lib/planner/guests";
import { appUrl } from "@/lib/url";

// The guest list's writes, and the whole of them. The page is one form for the list and one form per
// guest row, so what comes back is either the list or one person — and there is no per-field endpoint
// anywhere, which is the same bargain the People page's roster makes.
//
// TWO THINGS EVERY ONE OF THESE DOES, and they are the reason they are worth writing down:
//
//   openForEdit(eventId, "guests") is the door. It is the session, the event, the right to write it,
//   and the stored plan — the same call the day editor and the board and the budget make. The surface
//   argument is what says a guest list may be written on a party AND on a trip: the pages differ, the
//   write is one write.
//
//   savePlan() is the way in, which is what makes UNDO cover the guest list without a line of code
//   here about undo. It keeps the plan it is about to replace as the row's undo point, so adding a
//   guest, answering one, or taking one off is one press back on the plan. Nothing about that is this
//   file's business, which is exactly why it should not be reimplemented here.
//
// WHY A ROW IS A FORM OF ITS OWN, since it looks like more markup than it needs to be: a hidden field
// posts with every submit its form makes, so one form with a Remove button on each row cannot say
// which row was pressed — every marker arrives at once, in DOM order — and the first version of this
// page removed the wrong guest because of it. The button cannot say it either: React replaces the
// name of a submit button that carries a `formAction`, so `<button formAction={removeGuest}
// name="removeGuest" value={guest.id}>` arrives with no `removeGuest` field at all. A form per row is
// the one shape that says which row, and says nothing else. A form per row can say it, and says nothing else.
//
// No revalidatePath: an event's pages are dynamic, and the redirect re-renders the page that was
// asked for. The People page's actions do the same.

const guestsPage = (id: string) => `/e/${id}/guests`;

/**
 * Send the invitation to every guest with an address.
 *
 * ONE PRESS FOR THE LIST rather than one per row, because that is what inviting a party is: the list is
 * the thing, and forty presses would be a worse door than one button. A guest without an address is
 * counted and skipped rather than failing the send — an address on a guest row is optional on purpose,
 * because a host knows plenty of people's names and not their inboxes.
 *
 * The letter is the guest one: it carries the invitation's own facts and a signed link that answers for
 * that guest and nobody else (lib/planner/guestLink.ts). No account, no password, and no read of the
 * plan — a guest answers, they do not join.
 *
 * It reports what happened rather than assuming: sent, failed, and how many had nowhere to go.
 */
export async function sendGuestInvitations(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const { event, pack } = await openForEdit(eventId, "guests");

  const owner = await ownerForEvent(eventId);
  const hostName = owner?.name?.trim() || "Your host";
  const when = longDate(event.date);

  let sent = 0;
  let failed = 0;
  let noAddress = 0;

  for (const guest of guestsOf(pack)) {
    if (!guest.email) {
      noAddress += 1;
      continue;
    }

    const path = guestPath(eventId, guest.id);
    if (!path) {
      failed += 1;
      continue;
    }

    const result = await sendMail(
      guestInvitationLetter({
        to: guest.email,
        guestName: guest.name,
        eventName: event.name,
        hostName,
        when,
        where: event.place,
        link: `${appUrl()}${path}`,
      }),
    );

    if (result.ok) sent += 1;
    else failed += 1;
  }

  redirect(`${guestsPage(eventId)}?sent=${sent}&failed=${failed}&noAddress=${noAddress}#invitations`);
}

/**
 * The whole answer about one row.
 *
 * A row is a form of its own, so what arrives is one guest rather than the list: the fields somebody
 * edited, and the id that says who they were. guestsFromForm() reads the rows that arrived against
 * every guest in the plan, so the ones this form did not carry are left exactly as they are.
 *
 * A row that was left entirely blank is dropped rather than stored, which is the same bargain the day
 * editor makes with an empty item: press Add a guest, do not fill it in, and there is no guest with
 * no name sitting in the waiting count.
 */
export async function saveGuests(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const { pack } = await openForEdit(eventId, "guests");

  // One row's fields, or a whole list's: guestsFromForm() reads whatever rows arrived and leaves
  // every other guest in the plan exactly as they were. The hidden remove marker the row carries is
  // ignored here — it is the Remove button's address, and only the removal action reads it.
  // One row, not the list: the whole reason a row is a form of its own is that this posts one guest,
  // so the others are left exactly as they are rather than being replaced by a form that never held
  // them. The remove marker the row also carries is ignored — it is the Remove button's address.
  const { pack: next } = guestsFromForm(formData, pack, { mode: "row", ignoreRemovals: true });
  await savePlan(eventId, next);
  redirect(`${guestsPage(eventId)}#guests`);
}

/**
 * One more row.
 *
 * It has no fields of its own to save — it is not inside a guest's form — so it appends a row and
 * lets the row save itself. The row carries an id already, so the save that eventually fills it in is
 * an edit of that guest rather than the creation of one, and the list does not churn identities while
 * somebody is typing into it.
 *
 * A row nobody fills in is dropped by the next save that reads it, which is why the counts above do
 * not move until somebody is actually on the list.
 */
export async function addGuest(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const { pack } = await openForEdit(eventId, "guests");

  const guests = guestsOf(pack);
  await savePlan(eventId, { ...pack, guests: [...guests, newGuest(guests.length + 1)] });
  redirect(`${guestsPage(eventId)}#guests`);
}

/**
 * One off the list.
 *
 * The same form as the row's Save, sent here instead, so the fields somebody has just edited are kept
 * on the way past rather than thrown away by taking the person off. The row is addressed BY ID — a
 * hidden field, because a submit button's own value does not reach a server action — so the guest who
 * comes off is the guest that row was showing.
 */
export async function removeGuest(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const { pack } = await openForEdit(eventId, "guests");

  const guestId = String(formData.get("removeGuest") ?? "");
  const doomed = guestsOf(pack).find((guest) => guest.id === guestId);

  // A form that names no guest, or a guest who is not on the list any more: nothing to do, and said
  // with the page rather than with an error nobody can act on.
  if (!doomed) redirect(`${guestsPage(eventId)}#guests`);

  // The edits somebody made on the row they are removing are kept — a row's form carries its own
  // fields to whichever of its actions it is sent to — and every other guest is left alone.
  const { pack: saved, guests } = guestsFromForm(formData, pack, { mode: "row", ignoreRemovals: true });
  await savePlan(eventId, { ...saved, guests: guests.filter((guest) => guest.id !== guestId) });
  redirect(`${guestsPage(eventId)}#guests`);
}
