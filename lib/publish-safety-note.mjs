// One private safety note from the steward to every reader in his groups. Idempotent: never sends twice.
import * as store from "./store.mjs";
import { logEvent } from "./events.mjs";

const TOM = "48770a7c-c91e-4d7a-b7d6-326c5a1dc381";
const MARKER = "A private note about anonymity and safety.";

const body = `${MARKER}

Jollimo is anonymous inside the group. Use your pen name and your six digits. Never put your real name, phone number, address, social handles, or anyone else's details into a note or a message. Do not try to work out who someone else is. Anonymity protects the group; it is not secrecy from me. Your steward and the operator can see who is behind a pen name when safety requires it.

Every private message is screened by an automatic moderator before it reaches the other person. It flags:

- self-harm: thoughts of suicide or self-injury. These are not blocked. They come to me and the operator urgently, so someone can check on you. If this is about you, please also tell me directly, or a trusted adult.
- threats of violence, targeted abuse or bullying, hate, adult content, and personal details such as phone numbers or addresses. These are stopped before delivery and reviewed by the operator. A stopped message is not delivered to the other person.

The screener can be wrong. It sometimes flags something that is not harmful. The operator reviews stopped messages, and no automatic punishment follows. Private messages cannot be deleted.

The point is to protect everyone from abuse of any kind, and to keep this a place where readers can be honest without being exposed. If a message or a note makes you feel unsafe, tell me privately.

— Tom`;

const sections = await store.sectionsFor(TOM);
const seen = new Set();
const targets = [];
for (const section of sections) {
  const members = await store.membersOf(section.id);
  for (const member of members) {
    if (seen.has(member.account_id)) continue;
    const account = await store.findAccountById(member.account_id);
    if (!account || account.role !== "pupil") continue;
    seen.add(account.id);
    targets.push({ sectionId: section.id, account });
  }
}

let sent = 0;
let skipped = 0;
for (const { sectionId, account } of targets) {
  const existing = await store.restCall(
    `/messages?reader_id=eq.${encodeURIComponent(account.id)}&steward_id=eq.${encodeURIComponent(TOM)}&select=body&limit=50`,
  ).catch(() => []);
  if (existing.some((row) => String(row.body || "").startsWith(MARKER))) { skipped += 1; continue; }
  await store.restCall("/messages", {
    method: "POST",
    body: {
      section_id: sectionId,
      reader_id: account.id,
      steward_id: TOM,
      sender_id: TOM,
      body,
      categories: [],
      urgent: false,
      audit_source: "steward-announcement",
      audit: { rationale: "Safety note published by the steward; not reader-authored.", score: 0, guidance: [] },
      held: false,
    },
  });
  sent += 1;
}

await logEvent({ kind: "safety-announcement", accountId: TOM, meta: { sent, skipped } });
console.log(JSON.stringify({ targets: targets.length, sent, skipped }));
