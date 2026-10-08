"use server";

import { redirect } from "next/navigation";
import { openEvent } from "@/lib/events";
import { inviteMember, looksLikeEmail, normaliseEmail, removeMember } from "@/lib/members";

// Adding somebody to an event, and taking them off it.
//
// Both start with openEvent(), which is the one entitlement check in the app: the owner or anybody
// already on the event. There are no tiers, so anybody on the event can add somebody else — a plan
// two people are making is not improved by one of them not being able to invite the third.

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
