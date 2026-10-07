import type { Currency, Event, Ticket, TicketOrder, TicketOrderStatus, TicketTier } from "@/lib/types";
import { CURRENCIES } from "@/lib/types";
import { getStore, newId, newToken, now } from "@/lib/store";
import { appUrl, sendMessage } from "@/lib/mail";
import { longDate } from "@/lib/dates";
import { tierCurrency } from "@/lib/money";
import { connectForEvent, platformFeeBps, type ConnectAccount } from "@/lib/connect";
import { stripeClient } from "@/lib/stripe";

// ─── Whether tickets can be sold for an event at all ────────────
//
// Two things shut the shop before it is even a question: the committee turned tickets off, and the
// currency. Both are checked on the pages as well, and this is the one that counts, because a form
// can be posted without the page ever having been loaded.

/**
 * The currencies Jollimo cannot sell tickets in.
 *
 * Charges are created on a Singapore platform, and a Singapore Stripe account cannot take yuan:
 * there is no CNY presentment for it. Stripe also does not onboard mainland China businesses, so a
 * committee pricing an event in yuan cannot take card payments for it at all. They can price it in
 * SGD, or run the tickets off the site.
 *
 * This list is the small honest version of that. Stripe is still the final authority, and its own
 * refusal is passed on in beginOrder below.
 */
export const CURRENCIES_TICKETS_CANNOT_USE: Currency[] = ["CNY"];

/** Whether a ticket can be sold in this currency, and why not when it cannot. */
export function ticketsSellableIn(currency: Currency): { ok: boolean; reason?: string } {
  if (CURRENCIES_TICKETS_CANNOT_USE.includes(currency)) {
    return {
      ok: false,
      reason: `A ticket priced in ${currency} cannot be sold: a Singapore Stripe account cannot take ${currency}. Price it in SGD, take the money at the door, or use a different entity.`,
    };
  }
  return { ok: true };
}

// ─── Ticket tiers ───────────────────────────────────────────────
// This is the only implementation of these rules. The server actions in
// app/e/[id]/actions.ts wrap them: the action checks who is asking and whether the event is
// read-only, and the data work lives here, once, next to the ordering and the lookups.

export async function saveTier(eventId: string, fd: FormData): Promise<"saved" | "invalid" | "needs-migration"> {
  const store = await getStore();
  const id = String(fd.get("id") ?? "").trim();
  const name = String(fd.get("name") ?? "").trim();
  if (!name) return "invalid";
  const price = Math.max(0, parseFloat(String(fd.get("price") ?? "0").replace(/[^0-9.]/g, "")) || 0);
  const quantity = Math.max(0, parseInt(String(fd.get("quantity") ?? "0"), 10) || 0);
  const perPersonLimit = Math.max(0, parseInt(String(fd.get("perPersonLimit") ?? "0"), 10) || 0);
  const description = String(fd.get("description") ?? "").trim().slice(0, 500);
  const sortOrder = parseInt(String(fd.get("sortOrder") ?? "0"), 10) || 0;

  // The currency travels with the price. A tier in the event's own currency stores nothing, which is
  // what every tier does today; one in another says so, because that is the only way a yuan event can
  // sell a ticket in Singapore dollars. See migration 0029.
  const event = await store.get("events", eventId);
  const asked = String(fd.get("currency") ?? "").trim().toUpperCase();
  const wanted = CURRENCIES.includes(asked as Currency) ? (asked as Currency) : null;
  const currency = wanted && wanted !== event?.currency ? wanted : null;

  const patch = { name, description, price, quantity, perPersonLimit, sortOrder };
  try {
    if (id) {
      const existing = await store.get("ticket_tiers", id);
      if (!existing || existing.eventId !== eventId) return "invalid";
      // Only mentioned when it has actually changed, so an ordinary save never touches a column that
      // may not have been migrated yet.
      await store.update("ticket_tiers", id, (existing.currency ?? null) === currency ? patch : { ...patch, currency });
    } else {
      await store.insert("ticket_tiers", { id: newId(), eventId, ...patch, ...(currency ? { currency } : {}), createdAt: now() });
    }
  } catch {
    return "needs-migration";
  }
  return "saved";
}

export async function removeTier(eventId: string, tierId: string): Promise<boolean> {
  const store = await getStore();
  const t = await store.get("ticket_tiers", tierId);
  if (!t || t.eventId !== eventId) return false;
  // Only allow removal if no tickets have been sold for this tier
  const sold = await store.list("tickets", { tierId });
  if (sold.length > 0) return false;
  await store.remove("ticket_tiers", tierId);
  return true;
}

// ─── Ordering ───────────────────────────────────────────────────

export interface OrderInput {
  eventId: string;
  email: string;
  name: string;
  items: { tierId: string; quantity: number }[];
}

interface Line {
  tier: TicketTier;
  quantity: number;
}

/** Validate what was asked for, and check there is enough of it left. */
async function linesFor(eventId: string, items: { tierId: string; quantity: number }[]): Promise<{ lines: Line[]; error?: string }> {
  const store = await getStore();
  const lines: Line[] = [];
  for (const item of items) {
    const tier = await store.get("ticket_tiers", item.tierId);
    if (!tier || tier.eventId !== eventId) return { lines: [], error: "Ticket type not found" };
    if (item.quantity < 1) continue;
    if (tier.quantity > 0) {
      const sold = await store.list("tickets", { tierId: tier.id });
      if (item.quantity > tier.quantity - sold.length) return { lines: [], error: `Not enough ${tier.name} tickets left` };
    }
    lines.push({ tier, quantity: item.quantity });
  }
  if (lines.length === 0) return { lines: [], error: "Nothing to order" };
  return { lines };
}

/**
 * Start an order. Free tickets are issued straight away; anything with a price returns the url to
 * send the guest to, and the tickets follow once the money is known to have arrived.
 */
export async function beginOrder(input: OrderInput): Promise<{ ok: boolean; url?: string; orderId?: string; error?: string }> {
  const store = await getStore();
  const event = await store.get("events", input.eventId);
  if (!event) return { ok: false, error: "Event not found" };
  // The page checks this too. This is the one that counts, because a form can be posted without
  // ever loading the page.
  if (!event.isLive) return { ok: false, error: "Tickets for this event are not on sale yet." };
  // Tickets off is a decision this committee made about this event, so the shop is shut rather than
  // hidden, and a guest holding an old link is told plainly instead of getting a form.
  if (event.ticketingOff) return { ok: false, error: "Tickets are not on sale for this event." };
  const { lines, error } = await linesFor(input.eventId, input.items);
  if (error) return { ok: false, error };

  // Each ticket is sold in its own currency, and a currency this platform cannot take stops that
  // ticket rather than the whole event: a yuan event selling Singapore-dollar tickets is the case this
  // exists for. Stripe is still the final authority, and its own refusal is passed on below.
  for (const l of lines) {
    const sellable = ticketsSellableIn(tierCurrency(l.tier, event.currency));
    if (!sellable.ok) return { ok: false, error: sellable.reason };
  }
  // One card charge has one currency, so tickets in two currencies cannot be bought in one go. Being
  // told is better than a payment page that refuses half the basket.
  const currencies = [...new Set(lines.map((l) => tierCurrency(l.tier, event.currency)))];
  if (currencies.length > 1) {
    return { ok: false, error: `Those tickets are in ${currencies.join(" and ")}. Choose the ${currencies[0]} ones first, then come back for the rest.` };
  }
  const charged = currencies[0];

  const total = lines.reduce((s, l) => s + l.tier.price * l.quantity, 0);

  // Ask about the money before writing anything down. A priced order that cannot be paid for
  // should leave nothing behind: no guest, no order sitting pending forever.
  let connect: ConnectAccount | null = null;
  if (total > 0) {
    connect = await connectForEvent(event);
    if (!connect) return { ok: false, error: "Card payments are not set up yet." };
    if (!connect.chargesEnabled) {
      return { ok: false, error: "The organiser has not finished connecting Stripe, so tickets cannot be paid for yet." };
    }
  }

  const email = input.email.trim().toLowerCase();
  let guest = await store.findOne("guests", { eventId: input.eventId, email });
  if (!guest) {
    guest = await store.insert("guests", {
      id: newId(), eventId: input.eventId, name: input.name.trim(), email,
      partySize: 1, invitedAt: null, repliedAt: null, coming: null, note: "", paid: false,
      arrivedAt: null, token: newToken(), createdAt: now(),
    });
  }

  const order = await store.insert("ticket_orders", {
    id: newId(), eventId: input.eventId, guestId: guest.id, email, total,
    status: "pending",
    lines: lines.map((l) => ({ tierId: l.tier.id, quantity: l.quantity, price: l.tier.price })),
    // A receipt has to keep saying what it said, so the currency is written when it is not the event's
    // own and left off when it is, which is what every order did before there was a column.
    ...(charged !== event.currency ? { currency: charged } : {}),
    stripeSessionId: null, stripePaymentIntentId: null, paidAt: null, createdAt: now(),
  });

  // Nothing to pay: the tickets are the whole transaction, so it is paid the moment it is made.
  if (total <= 0) {
    await store.update("ticket_orders", order.id, { status: "paid", paidAt: now() });
    await issueTickets({ ...order, status: "paid" });
    return { ok: true, orderId: order.id };
  }
  if (!connect) return { ok: false, error: "Card payments are not set up yet." };

  const bps = platformFeeBps();
  try {
    const session = await stripeClient().checkout.sessions.create(
      {
        mode: "payment",
        customer_email: email,
        line_items: lines.map((l) => ({
          quantity: l.quantity,
          price_data: {
            currency: charged.toLowerCase(),
            unit_amount: Math.round(l.tier.price * 100),
            product_data: { name: l.tier.name, description: l.tier.description || undefined },
          },
        })),
        metadata: { orderId: order.id, eventId: event.id },
        payment_intent_data: {
          metadata: { orderId: order.id, eventId: event.id },
          ...(bps > 0 ? { application_fee_amount: Math.round(((total * bps) / 10_000) * 100) } : {}),
        },
        success_url: `${appUrl()}/p/${event.publicToken}/tickets/returned?order=${order.id}`,
        cancel_url: `${appUrl()}/p/${event.publicToken}/tickets?cancelled=1`,
      },
      { stripeAccount: connect.id },
    );
    await store.update("ticket_orders", order.id, { stripeSessionId: session.id });
    return { ok: true, url: session.url ?? undefined, orderId: order.id };
  } catch (e) {
    // The usual reason is the currency: a connected account has to be able to take the one the
    // event is priced in. Stripe's own words are passed on, because the organiser is who fixes it.
    await store.update("ticket_orders", order.id, { status: "cancelled" });
    return { ok: false, error: e instanceof Error ? e.message : "Stripe refused the payment" };
  }
}

/**
 * Check with Stripe, and if the money is there, issue the tickets.
 *
 * Called from two places: the guest coming back from Stripe, and the webhook. Safe either way —
 * a paid order is left alone, and issuing the tickets twice does nothing.
 */
export async function completeOrder(orderId: string): Promise<{ ok: boolean; status: TicketOrderStatus | "unknown"; error?: string }> {
  const store = await getStore();
  const order = await store.get("ticket_orders", orderId);
  if (!order) return { ok: false, status: "unknown", error: "No such order" };
  if (order.status === "paid") return { ok: true, status: "paid" };
  if (order.status !== "pending") return { ok: false, status: order.status };
  if (order.total <= 0) {
    await issueTickets(order);
    return { ok: true, status: "paid" };
  }

  const event = await store.get("events", order.eventId);
  if (!event || !order.stripeSessionId) return { ok: false, status: "pending", error: "Nothing to check" };
  const connect = await connectForEvent(event);
  if (!connect) return { ok: false, status: "pending", error: "The organiser has no Stripe account" };

  try {
    const session = await stripeClient().checkout.sessions.retrieve(order.stripeSessionId, {}, { stripeAccount: connect.id });
    // An order id in a url is not proof of anything. The session says which order it is for, so ask
    // the session rather than believing the browser.
    if (session.metadata?.orderId !== order.id) return { ok: false, status: "pending", error: "That payment is for a different order" };
    if (session.payment_status !== "paid") return { ok: false, status: "pending", error: "That payment has not gone through" };
    const pi = typeof session.payment_intent === "string" ? session.payment_intent : (session.payment_intent?.id ?? null);
    await store.update("ticket_orders", order.id, { status: "paid", paidAt: now(), stripePaymentIntentId: pi });
    await issueTickets({ ...order, status: "paid" });
    return { ok: true, status: "paid" };
  } catch (e) {
    return { ok: false, status: "pending", error: e instanceof Error ? e.message : "Could not check the payment" };
  }
}

/**
 * Mark an order paid and issue the tickets, when the payment is already known to be good.
 *
 * The webhook knows: Stripe told it. So it does not ask again, and it does not depend on the
 * session id having been written down — if that write had failed, a guest who paid would have
 * been left without tickets.
 */
export async function markOrderPaid(orderId: string, paymentIntentId: string | null): Promise<{ ok: boolean; status: TicketOrderStatus | "unknown" }> {
  const store = await getStore();
  const order = await store.get("ticket_orders", orderId);
  if (!order) return { ok: false, status: "unknown" };
  if (order.status === "paid") return { ok: true, status: "paid" };
  if (order.status !== "pending") return { ok: false, status: order.status };
  await store.update("ticket_orders", orderId, { status: "paid", paidAt: now(), stripePaymentIntentId: paymentIntentId });
  await issueTickets({ ...order, status: "paid", stripePaymentIntentId: paymentIntentId });
  return { ok: true, status: "paid" };
}

/** The tickets, the guest, and the email. Does nothing if the tickets are already there. */
async function issueTickets(order: TicketOrder): Promise<void> {
  const store = await getStore();
  if ((await store.list("tickets", { orderId: order.id })).length > 0) return;
  const event = await store.get("events", order.eventId);
  if (!event) return;
  const guest = order.guestId ? await store.get("guests", order.guestId) : null;
  const name = guest?.name || order.email;

  const tickets: Ticket[] = [];
  for (const line of order.lines) {
    for (let i = 0; i < line.quantity; i++) {
      tickets.push({
        id: newId(), eventId: order.eventId, orderId: order.id, tierId: line.tierId,
        guestId: order.guestId, name, email: order.email,
        qrToken: newToken(), checkedIn: false, checkedInAt: null, createdAt: now(),
      });
    }
  }
  await store.insertMany("tickets", tickets);
  if (guest) {
    await store.update("guests", guest.id, {
      invitedAt: guest.invitedAt ?? now(),
      coming: true,
      repliedAt: guest.repliedAt ?? now(),
      paid: order.total > 0 ? true : guest.paid,
    });
  }
  await sendTicketConfirmation(event, order, tickets, name);
}

/**
 * Give the money back. The organiser decides, because it is their money: a direct charge is
 * refunded from their balance, not ours, and the application fee goes back with it.
 */
export async function refundOrder(eventId: string, orderId: string): Promise<{ ok: boolean; error?: string }> {
  const store = await getStore();
  const order = await store.get("ticket_orders", orderId);
  if (!order || order.eventId !== eventId) return { ok: false, error: "No such order" };
  if (order.status !== "paid") return { ok: false, error: "That order is not paid" };
  if (order.total <= 0) {
    await store.update("ticket_orders", orderId, { status: "refunded" });
    return { ok: true };
  }
  if (!order.stripePaymentIntentId) return { ok: false, error: "There is no payment to refund" };
  const event = await store.get("events", eventId);
  if (!event) return { ok: false, error: "Event not found" };
  const connect = await connectForEvent(event);
  if (!connect) return { ok: false, error: "The organiser has no Stripe account" };
  try {
    await stripeClient().refunds.create(
      { payment_intent: order.stripePaymentIntentId, refund_application_fee: true },
      { stripeAccount: connect.id },
    );
    await store.update("ticket_orders", orderId, { status: "refunded" });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Stripe refused the refund" };
  }
}

// ─── Confirmation email ─────────────────────────────────────────

async function sendTicketConfirmation(event: Event, order: TicketOrder, tickets: Ticket[], name: string) {
  const first = name.split(" ")[0];
  const qrLinks = tickets.map((t) => `${appUrl()}/ticket/${t.qrToken}`).join("\n");
  const page = `${appUrl()}/p/${event.publicToken}`;

  await sendMessage({
    eventId: event.id,
    kind: "other",
    toName: name,
    toEmail: order.email,
    subject: `Your ticket for ${event.name}`,
    body: `Hello ${first},\n\nHere is your ticket for ${event.name} on ${longDate(event.date)}${event.place ? ` at ${event.place}` : ""}.\n\nShow the link below at the door. A volunteer will scan it.\n\n${qrLinks}\n\nSee the event page for details: ${page}\n\nJollimo`,
    link: tickets.length === 1 ? `${appUrl()}/ticket/${tickets[0].qrToken}` : page,
  });
}

// ─── Check-in ───────────────────────────────────────────────────

/**
 * Tick a ticket in, or out again if it was already in. Returns the new state, or null when
 * the ticket is not this event's.
 *
 * The guest behind the ticket follows the ticket: checking in marks them arrived, undoing
 * clears it. Otherwise the door count and the door list disagree, and the treasurer's
 * number is wrong. (The old version only ever wrote on the way in, so an undo left the
 * guest standing there counted.)
 */
export async function toggleTicketCheckedIn(eventId: string, ticketId: string): Promise<boolean | null> {
  const store = await getStore();
  const t = await store.get("tickets", ticketId);
  if (!t || t.eventId !== eventId) return null;
  const checkedIn = !t.checkedIn;
  await store.update("tickets", ticketId, { checkedIn, checkedInAt: checkedIn ? now() : null });
  if (t.guestId) {
    const guest = await store.get("guests", t.guestId);
    if (guest && checkedIn && !guest.arrivedAt) await store.update("guests", t.guestId, { arrivedAt: now() });
    if (guest && !checkedIn && guest.arrivedAt) await store.update("guests", t.guestId, { arrivedAt: null });
  }
  return checkedIn;
}

// ─── Lookup ─────────────────────────────────────────────────────

export async function ticketByQr(qrToken: string): Promise<{ ticket: Ticket; tier: TicketTier; event: Event; order: TicketOrder | null } | null> {
  const store = await getStore();
  const ticket = await store.findOne("tickets", { qrToken });
  if (!ticket) return null;
  const tier = await store.get("ticket_tiers", ticket.tierId);
  const event = await store.get("events", ticket.eventId);
  if (!tier || !event) return null;
  const order = await store.get("ticket_orders", ticket.orderId);
  return { ticket, tier, event, order };
}

export async function ticketsForEvent(eventId: string): Promise<(Ticket & { tierName: string; orderStatus: TicketOrderStatus })[]> {
  const store = await getStore();
  const [tickets, tiers, orders] = await Promise.all([
    store.list("tickets", { eventId }),
    store.list("ticket_tiers", { eventId }),
    store.list("ticket_orders", { eventId }),
  ]);
  const tierMap = new Map(tiers.map((t) => [t.id, t.name]));
  const orderMap = new Map(orders.map((o) => [o.id, o.status]));
  return tickets.map((t) => ({ ...t, tierName: tierMap.get(t.tierId) ?? "Unknown", orderStatus: orderMap.get(t.orderId) ?? "paid" }));
}

export async function ordersForEvent(eventId: string): Promise<TicketOrder[]> {
  const store = await getStore();
  return store.list("ticket_orders", { eventId });
}