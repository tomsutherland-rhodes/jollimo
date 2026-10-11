"use server";

import { redirect } from "next/navigation";
import { openEvent } from "@/lib/events";
import { inviteMember, looksLikeEmail, normaliseEmail, removeMember } from "@/lib/members";
import { openForEdit, rosterFromForm, savePlan } from "@/lib/planner/edit";
import { rolesFromForm, rolesOf } from "@/lib/planner/roles";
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
 * The plan's roster — who the money is divided between — and who is on what.
 *
 * Not who may work on the event: that is the list below, and the two are different questions — a
 * treasurer is on one and is not coming. The headcount on the event row goes with this list, since
 * the events page shows that number and it should not disagree with the list this form edits.
 *
 * THE ROLES RIDE THE SAME PRESS, because the control for one is on the row of the person who holds
 * it — a role belongs to a person, and a person can hold several — and because a role and a name
 * being written by two different presses is two chances for the page and the plan to disagree.
 * rolesFromForm() reads the two role fields of the people the same submit LEFT on the roster, which
 * is the half that matters: a row somebody pressed Remove on posts its role fields too, and a parse
 * that read all of them would put an area back onto the person that press had just taken off.
 */
export async function saveRoster(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const { pack } = await openForEdit(eventId);

  const { pack: rostered, headcount } = rosterFromForm(formData, pack);
  const next = { ...rostered, roles: rolesFromForm(formData, rosterFor(rostered), rolesOf(rostered)) };
  await savePlan(eventId, next, { headcount });
  redirect(`${people(eventId)}#who`);
}

/**
 * One more person, at the end of the list.
 *
 * It saves the form first, so a name typed on another row — and a role chosen on one — is not thrown
 * away by asking for one more: the same bargain the day editor makes on a block. The new row's role
 * boxes are drawn blank, so the person just added is on nothing until somebody says otherwise, which
 * is the honest answer about a person who has only just been written down.
 */
export async function addPerson(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const { pack } = await openForEdit(eventId);

  const { pack: rostered } = rosterFromForm(formData, pack);
  const list = rosterFor(rostered);
  const saved = { ...rostered, roles: rolesFromForm(formData, list, rolesOf(rostered)) };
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
 *
 * THE ROW IS NAMED BY A HIDDEN FIELD IN A FORM OF ITS OWN, and that shape is not a preference — it
 * is what makes the press work at all. It used to be `<button formAction={inviteFromRoster}
 * name="invite" value={person.id}>` inside the roster's list form, and that button did NOTHING: React
 * replaces the `name` of a submit button that carries a `formAction` with the id of the action it is
 * encoding, so `formData.get("invite")` was always empty and this function always answered "nobody
 * to invite". A button without its own `formAction` keeps its name, and a hidden field would arrive
 * from every row at once; a form per row is the only shape that says WHICH row, so the page gives
 * each row with an address one, and only this action reads it.
 */
export async function inviteFromRoster(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const participantId = String(formData.get("participantId") ?? "");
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
