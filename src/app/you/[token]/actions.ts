"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStore } from "@/lib/store";
import { toPlannerEvent } from "@/lib/events";
import { savePlan } from "@/lib/planner/edit";
import { storedPlan } from "@/lib/planner/fromEvent";
import { readPressToken } from "@/lib/planner/press";
import { rosterFor } from "@/lib/planner/sets";
import { withAnswer, type AnswerRef } from "@/lib/planner/blocks";

// Answering, from a press link.
//
// This is the ONLY place in the app that writes to a plan without a session, and it is worth being
// explicit about why that is not a hole. The token is the authorisation: it verifies as this app's
// signature over one event and one participant, so the worst a forged-or-stolen link can do is answer
// for the person it names — and answering is all these actions can do. They cannot move a block, spend
// money, add a person, or read anything back; they write one boolean and redirect. Every other write in
// this app goes through openForEdit() and a session, and that is still every other write.
//
// Nothing here trusts the form for identity: the participant id comes out of the token, never out of a
// field somebody could edit.

const you = (token: string, as?: string) => `/you/${token}${as === "proxy" ? "?as=proxy" : ""}`;

/** The event a token names, or null when the token is not ours or the event has gone. */
async function open(token: string) {
  const identity = readPressToken(token);
  if (!identity) return null;

  const store = await getStore();
  const row = await store.findOne("events", { id: identity.eventId });
  if (!row) return null;

  const event = toPlannerEvent(row);
  const pack = storedPlan(event);
  // THE ROSTER, NOT THE STORED ARRAY. A plan written before participants existed has its people derived
  // from friends/you — and the People page mints links for exactly that list, so reading the stored
  // array here meant every link on an older event named somebody this action could not find: the answer
  // was refused as "not on the trip" and the page said the same.
  const person = rosterFor(pack).find((p) => p.id === identity.participantId);
  // A roster that changed under a link somebody kept: the token is still ours, but it now names
  // nobody, and answering as nobody would record a fact about a person who is not on the trip.
  if (!person) return null;

  return { event, pack, person };
}

/** Back where they were, with the answer they just gave visible on the page. */
function backTo(token: string, as: string, at?: string): never {
  revalidatePath(`/you/${token}`);
  redirect(`${you(token, as)}${at ? `#${at}` : ""}`);
}

/**
 * One person's answer about one thing on the plan.
 *
 * The block is addressed by position AND by the id the form was drawn with, because a press link is
 * answered on a phone days after the page was rendered: if the plan has been rearranged since, the id
 * will not match and this refuses rather than recording somebody's answer against whatever is at that
 * position now. See withAnswer().
 */
export async function answerBlock(formData: FormData): Promise<void> {
  const token = String(formData.get("token") ?? "");
  const as = String(formData.get("by") ?? "self") === "proxy" ? "proxy" : "self";
  const opened = await open(token);
  if (!opened) redirect("/login?err=link");

  const { event, pack, person } = opened;
  const day = Number(formData.get("day") ?? -1);
  const where = String(formData.get("where") ?? "item");
  const index = Number(formData.get("index") ?? -1);
  const inIt = String(formData.get("answer") ?? "") === "in";
  const expectId = String(formData.get("block") ?? "");

  const ref: AnswerRef = where === "lodging" ? { day, lodging: true } : { day, index };
  // The time is stamped here, not inside the model: withAnswer() is pure and a stored answer has no clock
  // of its own — the action is the only place that knows when the press happened.
  const done = withAnswer(pack, ref, person.id, { in: inIt, by: as, at: new Date().toISOString() }, expectId);
  if (!done.ok) redirect(`${you(token, as)}?err=${done.why}`);

  await savePlan(event.id, done.pack);
  backTo(token, as, `day-${day + 1}`);
}
