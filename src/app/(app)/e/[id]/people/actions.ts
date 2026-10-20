"use server";

import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { committeeOf, withCoopted, withOffice, withoutCoopted } from "@/lib/committee";
import { openEvent } from "@/lib/events";
import { invitationLetter } from "@/lib/invitation";
import { sendMail } from "@/lib/mail";
import { MEMBER_ROLE, inviteMember, looksLikeEmail, normaliseEmail, removeMember } from "@/lib/members";
import { openForEdit, rosterFromForm, savePlan } from "@/lib/planner/edit";
import { areasFromForm, areasOf, rolesFromForm, rolesOf, savedRoles } from "@/lib/planner/roles";
import { newPerson, rosterFor, withGroup, withRoster, withoutGroup } from "@/lib/planner/sets";
import { getStore, newId } from "@/lib/store";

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
 * One step now: the address goes on the event. It used to also make a link here, which was a Supabase
 * sign-in credential minted for any address and printed on the page — the worst bug this app has had.
 * The link is gone; the letter below is what reaches them, and it carries no credential at all.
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

/**
 * A seat on the committee, filled, moved, or emptied.
 *
 * The office is an ENGINE fact rather than a work area: `roles` says who to ask about the fire, this says who
 * chairs the meeting. Both are true of a fundraiser at once, which is why they are separate lists.
 *
 * One person, one office — taking a seat empties that person's other one, the rule a small committee needs
 * rather than the one it asks for (see withOffice()).
 */
export async function setOffice(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const key = String(formData.get("office") ?? "");
  const personId = String(formData.get("personId") ?? "");
  const { pack } = await openForEdit(eventId);

  await savePlan(eventId, { ...pack, committee: withOffice(committeeOf(pack), key, personId || null) });
  redirect(`${people(eventId)}?committee=1#committee`);
}

/** Somebody coopted for a skill. No office, no area of the plan, and a name is required. */
export async function coopt(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const name = String(formData.get("name") ?? "");
  const skill = String(formData.get("skill") ?? "");
  const { pack } = await openForEdit(eventId);

  await savePlan(eventId, {
    ...pack,
    committee: withCoopted(committeeOf(pack), { id: newId(), name, skill }),
  });
  redirect(`${people(eventId)}?committee=1#committee`);
}

/** Taking a coopted member off. By id, because two people can share a name. */
export async function uncoopt(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const id = String(formData.get("id") ?? "");
  const { pack } = await openForEdit(eventId);

  await savePlan(eventId, { ...pack, committee: withoutCoopted(committeeOf(pack), id) });
  redirect(`${people(eventId)}?committee=1#committee`);
}

/**
 * Send somebody the invitation.
 *
 * ITS OWN ACTION, rather than part of invite(), because the two fail differently: an address can be on
 * the event with the letter unsent, and that is a state a person has to be able to see and fix. Pressing
 * it twice is harmless by design — the letter holds no credential and no expiry (see lib/invitation.ts),
 * which matters because the first one landing in a spam folder is not rare.
 *
 * A row that is not this event's, or one with no address, sends nothing and says so: the lookup is by id
 * AND event AND role, so an id from somewhere else cannot be used to mail a stranger on somebody else's
 * list.
 */
export async function sendInvitation(formData: FormData) {
  const eventId = String(formData.get("eventId") ?? "");
  const personId = String(formData.get("personId") ?? "");

  const { event } = await openEvent(eventId);

  const store = await getStore();
  const person = await store.findOne("people", { id: personId, eventId, role: MEMBER_ROLE });
  // Two different nothings, said differently: a row that is not on this event at all (an id from
  // somewhere else), and a row that is but has no address to write to.
  if (!person) redirect(`${people(eventId)}?sent=nobody`);
  if (!person.email) redirect(`${people(eventId)}?sent=no-address`);

  // Named in the letter by the person who pressed the button, not by the owner: an invitation from a
  // name the reader knows is the whole reason it gets opened.
  const session = await getSession();
  const sender = session?.account?.name?.trim() || session?.email || "Somebody";

  const result = await sendMail(
    invitationLetter({ eventId, eventName: event.name, organiser: sender, to: person.email }),
  );

  const details = result.ok
    ? `&providerStatus=${result.providerStatus}${result.id ? `&providerMessage=${encodeURIComponent(result.id)}` : ""}`
    : `${result.providerStatus ? `&providerStatus=${result.providerStatus}` : ""}${result.detail ? `&providerDetail=${encodeURIComponent(result.detail)}` : ""}`;
  redirect(`${people(eventId)}?sent=${result.ok ? "yes" : result.why}${details}`);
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
  // The areas come from the pack and the claims from the form: the record that gets written is the
  // event's whole list, so a gap stays a gap rather than disappearing from the page on the next load.
  const areas = areasOf(pack);
  const next = {
    ...rostered,
    roles: savedRoles(areas, rolesFromForm(formData, rosterFor(rostered), rolesOf(rostered))),
  };
  await savePlan(eventId, next, { headcount });
  redirect(`${people(eventId)}#who`);
}

/**
 * The areas this event has: renamed, taken off, or one more of its own.
 *
 * THE VOCABULARY IS A STARTING POINT RATHER THAN A RULE. A reception has no fire and no kids, and a
 * family that calls the cooking "the braai" should not have to read "The fire" all evening. Nothing in
 * the plan refers to an area by name except the record itself, so this moves no figure and takes nothing
 * off anybody — and a renamed area keeps whoever was on it, because a rename is the same area with
 * different words rather than a new one.
 *
 * The record it writes is the whole list, gaps and all; see savedRoles() for why a record of holders
 * rather than of areas would lose every gap.
 */
export async function saveAreas(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const { pack } = await openForEdit(eventId);

  // The marker is what turns the record from "the areas somebody is on" into "the areas this event
  // has". Without it a removed area would come back the next time the page loaded, because a record of
  // holders cannot tell a deliberate absence from a gap the app should draw.
  await savePlan(eventId, { ...pack, roles: areasFromForm(formData, pack), rolesModel: "areas-v1" }, {});
  // `areas=1` because the card the editor lives in is a disclosure now: a hash on its own scrolls to a
  // closed box, and the person who just saved comes back to what looks like nothing having happened.
  // The page opens it when asked, which is the only way a closed <details> can be opened from a server.
  redirect(`${people(eventId)}?areas=1#roles`);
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
  const saved = {
    ...rostered,
    roles: savedRoles(areasOf(pack), rolesFromForm(formData, list, rolesOf(rostered))),
  };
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
