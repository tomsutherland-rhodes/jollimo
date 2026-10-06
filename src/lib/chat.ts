import type { ChatMessage, ChatRead, Event } from "@/lib/types";
import { getStore, newId, now } from "@/lib/store";
import { appUrl, sendMessage } from "@/lib/mail";

// The committee chat. One room per event, for whoever holds a role on it.
//
// The data work lives here, the way the ticketing rules do: the actions in app/e/[id]/actions.ts
// check who is asking and revalidate, and this file does the reading and writing.

/** Long enough for a proper explanation, short enough to stay a chat. */
export const CHAT_MAX = 4000;

// ─── Reading, while migration 0015 is still being rolled out ────
//
// The two chat tables arrive with migration 0015, which is run by hand. Until it is on, an event
// page that reads them would fail, and it would take the whole page down over a feature nobody
// has used yet. So the missing-table error is the one caught, and only that one: a typo in a
// column name still throws, loudly, which is the whole point of catching narrowly.
//
// Both of these can go once 0015 is on everywhere.
function isMissingTable(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e);
  return /could not find the table|relation .* does not exist/i.test(msg);
}

export async function chatFor(eventId: string, userId: string): Promise<{ chat: ChatMessage[]; read: ChatRead | null }> {
  const store = await getStore();
  try {
    const [chat, read] = await Promise.all([
      store.list("chat_messages", { eventId }),
      store.findOne("chat_reads", { eventId, userId }),
    ]);
    return { chat, read };
  } catch (e) {
    if (!isMissingTable(e)) throw e;
    return { chat: [], read: null };
  }
}

export async function chatAll(eventId: string): Promise<{ chat: ChatMessage[]; reads: ChatRead[] }> {
  const store = await getStore();
  try {
    const [chat, reads] = await Promise.all([
      store.list("chat_messages", { eventId }),
      store.list("chat_reads", { eventId }),
    ]);
    return { chat, reads };
  } catch (e) {
    if (!isMissingTable(e)) throw e;
    return { chat: [], reads: [] };
  }
}

export async function postChat(eventId: string, authorUserId: string, body: string): Promise<boolean> {
  const text = body.trim().slice(0, CHAT_MAX);
  if (!text) return false;
  const store = await getStore();
  await store.insert("chat_messages", { id: newId(), eventId, authorUserId, body: text, createdAt: now() });
  return true;
}

/** Remember that this person has looked. Idempotent: one row each, updated in place. */
export async function markChatRead(eventId: string, userId: string): Promise<void> {
  const store = await getStore();
  const row = await store.findOne("chat_reads", { eventId, userId });
  if (row) await store.update("chat_reads", row.id, { lastReadAt: now() });
  else await store.insert("chat_reads", { id: newId(), eventId, userId, lastReadAt: now() });
}

/**
 * Everyone who should hear about a new message: the owner and every seat holder with an email,
 * except the person who just spoke, and except anyone whose seat is switched off. Same rule the
 * Monday email uses for who is on this event at all.
 */
export async function chatRecipients(event: Event, skipUserId: string, skipEmail: string): Promise<{ name: string; email: string }[]> {
  const store = await getStore();
  const [account, people, seats] = await Promise.all([
    store.get("accounts", event.accountId),
    store.list("people", { eventId: event.id }),
    store.list("seats", { eventId: event.id }),
  ]);
  const skipped = new Set([skipEmail.toLowerCase()]);
  if (account?.email) skipped.add(account.email.toLowerCase());

  const out: { name: string; email: string }[] = [];
  const seen = new Set<string>();

  // The owner is not necessarily in a seat, so they are added from the account row.
  if (account?.email && account.id !== skipUserId) {
    out.push({ name: account.name || "there", email: account.email.toLowerCase() });
    seen.add(account.email.toLowerCase());
  }

  const live = seats.filter((s) => s.mode !== "off");
  for (const p of people) {
    if (p.role !== "seat" || !p.email) continue;
    if (p.userId === skipUserId) continue;
    const email = p.email.toLowerCase();
    if (skipped.has(email) || seen.has(email)) continue;
    if (!live.some((s) => (s.personIds ?? []).includes(p.id))) continue;
    out.push({ name: p.name, email });
    seen.add(email);
  }
  return out;
}

/**
 * Tell the committee by email. Deliberately one plain message per person rather than a digest:
 * a committee is a handful of people, and this is the same rail as everything else Jollimo sends,
 * so it shows up on the Messages page with everything else.
 */
export async function notifyChat(event: Event, authorName: string, body: string, recipients: { name: string; email: string }[]): Promise<number> {
  const link = `${appUrl()}/e/${event.id}/chat`;
  let sent = 0;
  for (const r of recipients) {
    await sendMessage({
      eventId: event.id,
      kind: "chat",
      toName: r.name,
      toEmail: r.email,
      subject: `${event.name}. A message from ${authorName}.`,
      body: `Hello ${r.name.split(" ")[0]},\n\n${authorName} said, in the ${event.name} chat:\n\n${body}\n\nAnswer on the link below. It is a conversation between the people running this event, so nobody outside it can read it.\n\nJollimo`,
      link,
    });
    sent++;
  }
  return sent;
}
