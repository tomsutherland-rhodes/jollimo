"use server";

import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { isDate } from "@/lib/dates";
import { createEvent } from "@/lib/events";
import { DEFAULT_MODULE, moduleFor } from "@/lib/modules";

// Starting an event.
//
// Four things: a name, a date, how many people, and which module. The deck's line for this page is
// "Four things. Change any of it later." — and the "later" is the point, because this is the only
// moment anything is asked for.
//
// Refusals come back as a query string rather than a thrown error, so the form can be re-rendered
// with what was typed still in it. A 500 is not a thing to show somebody who mistyped a date.

export async function startEvent(formData: FormData) {
  const session = await getSession();
  if (!session) redirect("/login?next=/start");

  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const date = String(formData.get("date") ?? "").trim();
  const asked = String(formData.get("module") ?? DEFAULT_MODULE);
  const headcount = Math.round(Number(formData.get("headcount") ?? 0));

  if (!name) redirect("/start?err=name");
  if (!isDate(date)) redirect("/start?err=date");

  const event = await createEvent({
    accountId: session.account.id,
    name,
    date,
    // An event cannot name a module that does not exist: a row like that would render nothing and
    // be impossible to open.
    module: moduleFor(asked) ? asked : DEFAULT_MODULE,
    headcount: Number.isFinite(headcount) ? Math.max(0, Math.min(100_000, headcount)) : 0,
  });

  redirect(`/e/${event.id}`);
}
