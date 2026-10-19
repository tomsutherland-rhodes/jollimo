"use server";

import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { isDate } from "@/lib/dates";
import { createEvent } from "@/lib/events";
import { feeStateFor } from "@/lib/fee";
import { moduleFor } from "@/lib/modules";
import { sellsTickets } from "@/lib/tickets";
import { createCheckout, paymentsReady } from "@/lib/payments";
import { appUrl } from "@/lib/url";

// Starting an event.
//
// FIVE things now: who it is for, then a name, a date, how many people, and which event type. The
// first is a tap rather than a field, because it is not information to type — it is a choice about the
// kind of thing this is, and it changes what the event means: who may press, whose money the figures
// are, and which page the event opens on. See isForOthers() in lib/events.ts.
//
// Refusals come back as a query string rather than a thrown error, so the form can be re-rendered
// with what was typed still in it. A 500 is not a thing to show somebody who mistyped a date.

export async function startEvent(formData: FormData) {
  const session = await getSession();
  if (!session) redirect("/login?next=/start");

  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const date = String(formData.get("date") ?? "").trim();
  // The last day, when the form asked for one. Whether it is honoured is createEvent's decision, not
  // this action's: a type that does not span drops it there, so there is one rule rather than a check
  // at every door.
  const endDate = String(formData.get("endDate") ?? "").trim();

  // BLANK BY DEFAULT. The box on the form says "start with an example plan"; unticked — which is how
  // it arrives — means the event opens on its own dates with nothing invented in them.
  const blank = formData.get("example") !== "on";
  const asked = String(formData.get("module") ?? "");
  const headcount = Math.round(Number(formData.get("headcount") ?? 0));
  // Anything that is not "them" is "us", including a form that never asked: the column's own default
  // and every event that existed before the question did.
  const audience = String(formData.get("audience") ?? "") === "them" ? "them" : "us";

  // DOES THIS EVENT SELL TICKETS? A rule, and the rule is the server's. A visit or a BBQ among friends is
  // costs being split, so the form does not offer ticketing and these fields arrive absent or stale — a
  // hidden section whose checkboxes still submit is exactly why this is decided here and not by `display`.
  const mod = moduleFor(asked);
  const ticketed = sellsTickets({
    audience,
    sellable: mod?.sellable === true,
    askedToSell: formData.get("tickets") === "on",
  });

  // The two ticket switches are only facts when there are tickets: storing them regardless would leave an
  // event with a seating model and no tickets, which is a state nothing knows how to read.
  const seated = ticketed && formData.get("seated") === "on";
  const passFeeOn = ticketed && formData.get("passFeeOn") === "on";

  // An event cannot name an event type that is not registered. The column cannot be null, so the
  // alternative is a row that renders nothing and can never be opened — which is the state the old
  // product's events are in, and not one to make more of.
  if (!moduleFor(asked)) redirect("/start?err=type");

  if (!name) redirect("/start?err=name");
  if (!isDate(date)) redirect("/start?err=date");

  // WHERE THE MONEY IS ASKED FOR. Read before the event exists, because the count is what decides whether
  // this one is the free one — creating the row first would make every event the second event.
  const fee = await feeStateFor(session.account.id, undefined, session.email);

  const event = await createEvent({
    accountId: session.account.id,
    name,
    date,
    endDate: isDate(endDate) ? endDate : undefined,
    blank,
    module: asked,
    audience,
    ticketed,
    seated,
    passFeeOn,
    headcount: Number.isFinite(headcount) ? Math.max(0, Math.min(100_000, headcount)) : 0,
  });

  // The fee, if this is not the free one and this deployment can charge. The event is created first and the
  // person is sent to pay for it by its id: an event that exists unpaid is recoverable (the webhook can
  // arrive later, a human can see it), whereas a payment taken for an event that failed to create is not.
  if (!fee.free && paymentsReady()) {
    const checkout = await createCheckout({
      eventId: event.id,
      fee: fee.fee,
      email: session.email,
      successUrl: `${appUrl()}/e/${event.id}?paid=1`,
      cancelUrl: `${appUrl()}/events?unpaid=${event.id}`,
    });

    // If checkout could not be started, the event is still there and the page says it is unbilled. Sending
    // somebody to an error page after their event was created would be the worse outcome.
    if (checkout.ok) redirect(checkout.url);
  }

  redirect(`/e/${event.id}`);
}
