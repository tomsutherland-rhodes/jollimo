"use server";

import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { ownsEvent } from "@/lib/events";
import { getStore } from "@/lib/store";

// Taking an event away.
//
// THE ONLY THING IN THIS APP THAT DOES NOT HAVE A WAY BACK, and it is here rather than nowhere because
// an event that cannot be deleted is an event that lives on somebody's list for ever — the half-built
// one, the one made on the wrong account, the rehearsal. A tool that cannot forget is as timid as one
// that cannot undo.
//
// What it is NOT is a soft delete. A deleted event leaves no row and no tombstone: the plan is gone, the
// links people were sent are gone, and nothing can bring it back. That is why the page asks twice and
// says so in as many words — the words are the safety, not a checkbox.
//
// OWNER ONLY. Somebody who was asked to help with an event can work on it; they cannot take it off the
// owner's list. ownsEvent() is the same check the page uses to decide whether to offer this at all, so
// a member never sees a control that would refuse them.

export async function deleteEvent(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const session = await getSession();
  if (!session) redirect("/login");

  if (!eventId || !(await ownsEvent(eventId, session.account.id))) {
    // The same answer for "no such event" and "not yours": a page that says "not yours" tells the
    // person asking that it is there. Back to the event, which openEvent() will refuse anyway.
    redirect(eventId ? `/e/${eventId}` : "/events");
  }

  const store = await getStore();

  // Everything that pointed at it goes with it. The people rows are the members and the invitations —
  // without this they are rows about an event that no longer exists, waiting for an id nobody uses
  // again, and a person could be shown an invitation to nothing.
  for (const person of await store.list("people", { eventId })) {
    await store.remove("people", person.id);
  }

  await store.remove("events", eventId);

  redirect("/events");
}
