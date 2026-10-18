"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { toPlannerEvent } from "@/lib/events";
import { savePlan } from "@/lib/planner/edit";
import { storedPlan } from "@/lib/planner/fromEvent";
import { readGuestToken } from "@/lib/planner/guestLink";
import { isGuestRsvp } from "@/lib/planner/types";
import { getStore } from "@/lib/store";

// A guest answering their own invitation, with no account and no session.
//
// THIS IS THE SECOND PLACE THAT WRITES WITHOUT A SESSION, and the same argument as the first one applies
// (src/app/you/[token]/actions.ts): the TOKEN is the authorisation. It verifies as a signature over one
// event and one guest, so the worst a stolen link can do is answer for the guest it names — and answering
// is all this can do. It cannot read the plan, see the money, or touch anybody else's row: the guest id
// comes out of the token and never out of the form, so a field somebody edits cannot make this write
// about a different person.
//
// savePlan() is the low-level writer rather than an action's openForEdit() door, which is exactly what
// the press link does: the guard on that door is a session, and a guest does not have one by design.

const rsvp = (token: string) => `/rsvp/${token}`;

export async function answerGuest(formData: FormData): Promise<void> {
  const token = String(formData.get("token") ?? "");
  const identity = readGuestToken(token);
  // A token that is not ours goes to the page that says so, rather than to a redirect loop.
  if (!identity) redirect("/rsvp/invalid");

  const store = await getStore();
  const row = await store.findOne("events", { id: identity.eventId });
  if (!row) redirect(rsvp(token));

  const event = toPlannerEvent(row);
  const pack = storedPlan(event);
  const guest = (pack.guests ?? []).find((one) => one.id === identity.guestId);
  // A guest list that changed under a link somebody kept: the token is still ours, it just names
  // nobody now, and recording an answer for nobody would be a fact about a person who is not invited.
  if (!guest) redirect(rsvp(token));

  const answer = String(formData.get("rsvp") ?? "");
  if (!isGuestRsvp(answer)) redirect(`${rsvp(token)}?err=answer`);

  const diet = String(formData.get("diet") ?? "").trim().slice(0, 200);

  // THE ONE WRITE IN THE APP THAT HAS MANY SIMULTANEOUS WRITERS. A party of forty gets forty people
  // opening this page in one evening, and each answer rewrites the whole plan — so two arriving at once
  // would both read the same version and the second would silently discard the first. Read, write with the
  // version, and if it lost the race read again and re-apply: this guest's answer is idempotent, so
  // retrying it can only make the truth more true.
  //
  // Without a version (a database before migration 0035) it is the plain write, which is exactly the
  // behaviour that was here before: no worse, and protected the moment the migration runs.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const fresh = await store.findOne("events", { id: identity.eventId });
    if (!fresh) redirect(rsvp(token));

    const current = storedPlan(toPlannerEvent(fresh));
    const mine = (current.guests ?? []).find((one) => one.id === identity.guestId);
    if (!mine) redirect(rsvp(token));

    // Only this guest's row is rewritten. The rest of the list is carried through untouched, because a
    // guest answering their own invitation must not be able to disturb anybody else's.
    const guests = (current.guests ?? []).map((one) =>
      one.id === mine.id ? { ...one, rsvp: answer, diet: diet || undefined } : one,
    );

    const rev = typeof fresh.rev === "number" ? fresh.rev : null;
    const written = await savePlan(
      identity.eventId,
      { ...current, guests },
      {},
      rev === null ? undefined : { rev },
    );
    if (written) break;
  }

  revalidatePath(rsvp(token));
  redirect(`${rsvp(token)}?saved=1#answer`);
}
