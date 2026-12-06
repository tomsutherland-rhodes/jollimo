// THE SAFETY NOTE — the same private note for every reader, sent once per steward/reader thread.
import * as store from "./store.mjs";

export const SAFETY_MARKER = "A private note about anonymity and safety.";

const bodyFor = (signature) => `${SAFETY_MARKER}

Jollimo is anonymous inside the group. Use your pen name and your six digits. Never put your real name, phone number, address, social handles, or anyone else's details into a note or a message. Do not try to work out who someone else is. Anonymity protects the group; it is not secrecy from me. Your steward and the operator can see who is behind a pen name when safety requires it.

Every private message is screened by an automatic moderator before it reaches the other person. It flags:

- self-harm: thoughts of suicide or self-injury. These are not blocked. They come to me and the operator urgently, so someone can check on you. If this is about you, please also tell me directly, or a trusted adult.
- threats of violence, targeted abuse or bullying, hate, adult content, and personal details such as phone numbers or addresses. These are stopped before delivery and reviewed by the operator. A stopped message is not delivered to the other person.

The screener can be wrong. It sometimes flags something that is not harmful. The operator reviews stopped messages, and no automatic punishment follows. Private messages cannot be deleted.

The point is to protect everyone from abuse of any kind, and to keep this a place where readers can be honest without being exposed. If a message or a note makes you feel unsafe, tell me privately.

— ${signature}`;

/** Send the safety note once for this reader/steward pair. Safe to call on every join and every returning sign-in. */
export async function sendSafetyNote({ sectionId, readerId, stewardId }) {
  if (!sectionId || !readerId || !stewardId) return { ok: false, skipped: true };
  const steward = await store.findAccountById(stewardId).catch(() => null);
  const name = String(steward?.pen_name || "").trim();
  const signature = name ? (/^mr\./i.test(name) ? name : `Mr. ${name}`) : "your steward";
  const existing = await store.restCall(
    `/messages?reader_id=eq.${encodeURIComponent(readerId)}&steward_id=eq.${encodeURIComponent(stewardId)}&select=body&limit=50`,
  ).catch(() => []);
  if (existing.some((row) => String(row.body || "").startsWith(SAFETY_MARKER))) return { ok: true, skipped: true };
  await store.restCall("/messages", {
    method: "POST",
    body: {
      section_id: sectionId,
      reader_id: readerId,
      steward_id: stewardId,
      sender_id: stewardId,
      body: bodyFor(signature),
      categories: [],
      urgent: false,
      audit_source: "steward-announcement",
      audit: { rationale: "Safety note published by the steward; not reader-authored.", score: 0, guidance: [] },
      held: false,
    },
  });
  return { ok: true, skipped: false };
}
