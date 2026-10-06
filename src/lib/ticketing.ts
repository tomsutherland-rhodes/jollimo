import type { Event, Ticket, TicketOrder, TicketTier } from "@/lib/types";
import { getStore, newId, newToken, now } from "@/lib/store";
import { appUrl, sendMessage } from "@/lib/mail";
import { longDate } from "@/lib/dates";

// ─── Ticket tiers ───────────────────────────────────────────────
// This is the only implementation of these rules. The server actions in
// app/e/[id]/actions.ts wrap them: the action checks who is asking and whether the event is
// read-only, and the data work lives here, once, next to the ordering and the lookups.

export async function saveTier(eventId: string, fd: FormData): Promise<boolean> {
  const store = await getStore();
  const id = String(fd.get("id") ?? "").trim();
  const name = String(fd.get("name") ?? "").trim();
  if (!name) return false;
  const price = Math.max(0, parseFloat(String(fd.get("price") ?? "0").replace(/[^0-9.]/g, "")) || 0);
  const quantity = Math.max(0, parseInt(String(fd.get("quantity") ?? "0"), 10) || 0);
  const perPersonLimit = Math.max(0, parseInt(String(fd.get("perPersonLimit") ?? "0"), 10) || 0);
  const description = String(fd.get("description") ?? "").trim().slice(0, 500);
  const sortOrder = parseInt(String(fd.get("sortOrder") ?? "0"), 10) || 0;

  if (id) {
    const existing = await store.get("ticket_tiers", id);
    if (!existing || existing.eventId !== eventId) return false;
    await store.update("ticket_tiers", id, { name, description, price, quantity, perPersonLimit, sortOrder });
  } else {
    await store.insert("ticket_tiers", {
      id: newId(), eventId, name, description, price, quantity, perPersonLimit, sortOrder, createdAt: now(),
    });
  }
  return true;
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

export async function placeOrder(input: OrderInput): Promise<{ ok: boolean; orderId?: string; error?: string }> {
  const store = await getStore();
  const event = await store.get("events", input.eventId);
  if (!event) return { ok: false, error: "Event not found" };

  // Validate tiers and check availability
  const lines: { tier: TicketTier; quantity: number }[] = [];
  for (const item of input.items) {
    const tier = await store.get("ticket_tiers", item.tierId);
    if (!tier || tier.eventId !== input.eventId) return { ok: false, error: `Ticket type not found` };
    if (item.quantity < 1) continue;

    // Check quantity remaining
    if (tier.quantity > 0) {
      const sold = await store.list("tickets", { tierId: tier.id });
      const remaining = tier.quantity - sold.length;
      if (item.quantity > remaining) return { ok: false, error: `Not enough ${tier.name} tickets left` };
    }
    lines.push({ tier, quantity: item.quantity });
  }
  if (lines.length === 0) return { ok: false, error: "Nothing to order" };

  // Find or create guest
  const email = input.email.trim().toLowerCase();
  let guest = await store.findOne("guests", { eventId: input.eventId, email });
  if (!guest) {
    guest = await store.insert("guests", {
      id: newId(), eventId: input.eventId, name: input.name.trim(), email,
      partySize: 1, invitedAt: null, repliedAt: null, coming: null, note: "", paid: false,
      arrivedAt: null, token: newToken(), createdAt: now(),
    });
  }

  // Create order
  const total = lines.reduce((s, l) => s + l.tier.price * l.quantity, 0);
  const order = await store.insert("ticket_orders", {
    id: newId(), eventId: input.eventId, guestId: guest.id, email,
    total, status: total > 0 ? "pending" : "paid", stripePaymentIntentId: null,
    paidAt: total > 0 ? null : now(), createdAt: now(),
  });

  // Create individual tickets
  const tickets: Ticket[] = [];
  for (const line of lines) {
    for (let i = 0; i < line.quantity; i++) {
      const t: Ticket = {
        id: newId(), eventId: input.eventId, orderId: order.id, tierId: line.tier.id,
        guestId: guest.id, name: input.name.trim(), email,
        qrToken: newToken(), checkedIn: false, checkedInAt: null, createdAt: now(),
      };
      tickets.push(t);
    }
  }
  await store.insertMany("tickets", tickets);

  // Mark guest as invited + coming if free
  if (total === 0) {
    await store.update("guests", guest.id, { invitedAt: now(), coming: true, repliedAt: now() });
  }

  // Send confirmation email
  await sendTicketConfirmation(event, order, tickets, input.name);

  return { ok: true, orderId: order.id };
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

export async function ticketByQr(qrToken: string): Promise<{ ticket: Ticket; tier: TicketTier; event: Event } | null> {
  const store = await getStore();
  const ticket = await store.findOne("tickets", { qrToken });
  if (!ticket) return null;
  const tier = await store.get("ticket_tiers", ticket.tierId);
  const event = await store.get("events", ticket.eventId);
  if (!tier || !event) return null;
  return { ticket, tier, event };
}

export async function ticketsForEvent(eventId: string): Promise<(Ticket & { tierName: string })[]> {
  const store = await getStore();
  const tickets = await store.list("tickets", { eventId });
  const tiers = await store.list("ticket_tiers", { eventId });
  const tierMap = new Map(tiers.map((t) => [t.id, t.name]));
  return tickets.map((t) => ({ ...t, tierName: tierMap.get(t.tierId) ?? "Unknown" }));
}

export async function ordersForEvent(eventId: string): Promise<TicketOrder[]> {
  const store = await getStore();
  return store.list("ticket_orders", { eventId });
}