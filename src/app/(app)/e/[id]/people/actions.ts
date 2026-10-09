"use server";

import { redirect } from "next/navigation";
import { openEvent } from "@/lib/events";
import { inviteMember, looksLikeEmail, normaliseEmail, removeMember } from "@/lib/members";
import { openForEdit, rosterFromForm, savePlan } from "@/lib/planner/edit";
import { newPerson, rosterFor, withGroup, withRoster, withoutGroup } from "@/lib/planner/sets";

// Everything about people, in one place: who is coming, how the money groups them, and who can
// get in. The page holds the three cards; these are their writes.
//
// The access actions start with openEvent(), which is the one entitlement check in the app: the
// owner or anybody already on the event. There are no tiers, so anybody on the event can add
// somebody else — a plan two people are making is not improved by one of them not being able to
// invite the third. The roster and group actions start with openForEdit(), because those are the
// travel plan's own, and an event of another type has none.

const people = (id: string) => `/e/${id}/people`;

/**
 * Ask somebody to help.
 *
 * Two steps that are really one: the address goes on the event, and a link is made for it. The link
 * is not sent from here — the app has no way to send email, and the person who wants them on the
 * event is better placed to hand it over anyway (see the page for why). It is made when the page
 * renders, so the address is on the event even if making the link fails.
 */
export async function invite(formData: FormData) {
  const eventId = String(formData.get("eventId") ?? "");
  const email = normaliseEmail(String(formData.get("email") ?? ""));
  const name = String(formData.get("name") ?? "");

  await openEvent(eventId);

  if (!looksLikeEmail(email)) redirect(`${people(eventId)}?err=email`);

  const person = await inviteMember(eventId, email, name);
  redirect(`${people(eventId)}?invited=${person.id}`);
}

/** Take somebody off. Their work on the plan stays; only their way in goes. */
export async function remove(formData: FormData) {
  const eventId = String(formData.get("eventId") ?? "");
  const personId = String(formData.get("personId") ?? "");

  await openEvent(eventId);
  await removeMember(eventId, personId);

  redirect(people(eventId));
}

/* ----------------------------------------------------------- who is coming */

/**
 * The plan's roster — who the money is divided between.
 *
 * Not who may work on the event: that is the list below, and the two are different questions — a
 * treasurer is on one and is not coming. The headcount on the event row goes with this list, since
 * the events page shows that number and it should not disagree with the list this form edits.
 */
export async function saveRoster(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const { pack } = await openForEdit(eventId);

  const { pack: next, headcount } = rosterFromForm(formData, pack);
  await savePlan(eventId, next, { headcount });
  redirect(`${people(eventId)}#who`);
}

/**
 * One more person, at the end of the list.
 *
 * It saves the form first, so a name typed on another row is not thrown away by asking for one
 * more — the same bargain the day editor makes on a block.
 */
export async function addPerson(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const { pack } = await openForEdit(eventId);

  const { pack: saved } = rosterFromForm(formData, pack);
  const list = rosterFor(saved);
  const next = withRoster(saved, [...list, newPerson(list.length + 1)]);

  await savePlan(eventId, next, { headcount: list.length + 1 });
  redirect(`${people(eventId)}#who`);
}

/**
 * A row of the roster, put on the event — the bridge between the two lists on this page.
 *
 * The roster already knows the address when it knows one, so the second list is one press away
 * rather than another form: this puts the person on the event with the name they already have,
 * and lands on their link.
 */
export async function inviteFromRoster(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  // The button's own value, not the row's hidden id: every row carries one of those, and the
  // first of them is not necessarily the person whose button was pressed.
  const participantId = String(formData.get("invite") ?? "");
  const { pack } = await openForEdit(eventId);

  const person = rosterFor(pack).find((p) => p.id === participantId);
  // No email on the row, or an address that cannot be one: nothing to put on the event, and the
  // page is where that is said rather than an error nobody can act on.
  const email = normaliseEmail(person?.email ?? "");
  if (!person || !looksLikeEmail(email)) redirect(`${people(eventId)}#who`);

  const member = await inviteMember(eventId, email, person.name);
  redirect(`${people(eventId)}?invited=${member.id}`);
}

/* ---------------------------------------------------------------- the groups */

/**
 * A group of people, written down — a couple, a room, the ones who took the train.
 *
 * A group is a way of reading the money rather than a second set of costs: every line is per
 * person underneath, and a group's budget is its members' lines added together. So there is
 * nothing to re-scope here — the name and the members are the whole of what a group is.
 */
export async function addGroup(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const name = String(formData.get("groupName") ?? "");
  const memberIds = formData.getAll("memberId").map(String);
  const { pack } = await openForEdit(eventId);

  // A group with no name or nobody in it is not a configuration; it is an empty form. Sent back
  // with a word rather than saved as a heading with nothing under it.
  if (!name.trim() || !memberIds.length) redirect(`${people(eventId)}?err=group#groups`);

  await savePlan(eventId, withGroup(pack, name, memberIds));
  redirect(`${people(eventId)}#groups`);
}

/** A group, struck off. The plan's own lines are not the group's to change. */
export async function removeGroup(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const groupId = String(formData.get("groupId") ?? "");
  const { pack } = await openForEdit(eventId);

  await savePlan(eventId, withoutGroup(pack, groupId));
  redirect(`${people(eventId)}#groups`);
}
