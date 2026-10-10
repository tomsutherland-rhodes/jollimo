"use server";

import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { isDate } from "@/lib/dates";
import { createEvent } from "@/lib/events";
import { moduleFor } from "@/lib/modules";

// Starting an event.
//
// FIVE things now: who it is for, then a name, a date, how many people, and which event type. The
// first is a tap rather than a field, because it is not information to type — it is a choice about the
// kind of thing this is, and it changes what the event means: who may press, whose money the figures
// are, and what gates the printed artifact. See isForOthers() in lib/events.ts.
//
// Refusals come back as a query string rather than a thrown error, so the form can be re-rendered
// with what was typed still in it. A 500 is not a thing to show somebody who mistyped a date.

export async function startEvent(formData: FormData) {
  const session = await getSession();
  if (!session) redirect("/login?next=/start");

  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const date = String(formData.get("date") ?? "").trim();
  const asked = String(formData.get("module") ?? "");
  const headcount = Math.round(Number(formData.get("headcount") ?? 0));
  // Anything that is not "them" is "us", including a form that never asked: the column's own default
  // and every event that existed before the question did.
  const audience = String(formData.get("audience") ?? "") === "them" ? "them" : "us";

  // An event cannot name an event type that is not registered. The column cannot be null, so the
  // alternative is a row that renders nothing and can never be opened — which is the state the old
  // product's events are in, and not one to make more of.
  if (!moduleFor(asked)) redirect("/start?err=type");

  if (!name) redirect("/start?err=name");
  if (!isDate(date)) redirect("/start?err=date");

  const event = await createEvent({
    accountId: session.account.id,
    name,
    date,
    module: asked,
    audience,
    headcount: Number.isFinite(headcount) ? Math.max(0, Math.min(100_000, headcount)) : 0,
  });

  redirect(`/e/${event.id}`);
}
