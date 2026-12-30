// IN-APP NOTIFICATIONS — one row per recipient, written only by the server.
import * as store from "./store.mjs";
import { pushToAccount } from "./push.mjs";

const enc = encodeURIComponent;
const clean = (value, limit = 140) => String(value || "").trim().slice(0, limit);
// Direct alerts also go out as Web Push; broadcast kinds stay in-app only so a
// busy class does not turn every phone into a feed.
const PUSH_KINDS = new Set(["message", "mention", "board-endorse", "room-endorse", "board-report", "assignment", "claim-verdict", "gloss-debate", "safeguard"]);
const PUSH_TEXT = {
  message: "You have a new private message.",
  mention: "You were mentioned in the class room.",
  "board-endorse": "Your club lead endorsed your answer.",
  "room-endorse": "A teacher endorsed your reply in the class room.",
  "board-report": "A reader reported a post on the class board.",
  assignment: "New reading has been set for your club.",
  "claim-verdict": "Your claim has been settled.",
  "gloss-debate": "Someone is debating your definition.",
  safeguard: "Urgent safeguarding flag — open Review now.",
};

export async function notify({ accountId, kind, sectionId = null, actorId = null, targetUrl, preview = "" }) {
  if (!accountId || !kind || !targetUrl || !String(targetUrl).startsWith("/")) return null;
  try {
    const rows = await store.restCall("/notifications", {
      method: "POST",
      body: {
        account_id: accountId,
        kind: clean(kind, 40),
        section_id: sectionId || null,
        actor_id: actorId || null,
        target_url: String(targetUrl).slice(0, 500),
        preview: clean(preview),
      },
      prefer: "return=minimal",
    });
    if (PUSH_KINDS.has(clean(kind, 40))) {
      await pushToAccount(accountId, {
        title: "Jollimo",
        body: PUSH_TEXT[kind] || "New activity on Jollimo.",
        url: String(targetUrl),
      }).catch(() => null);
    }
    return rows;
  } catch {
    return null; // a notification must never break the action that caused it
  }
}

export const notificationsFor = (accountId, limit = 30) =>
  store.restCall(`/notifications?account_id=eq.${enc(accountId)}&dismissed_at=is.null&select=id,kind,preview,target_url,created_at,read_at&order=created_at.desc&limit=${limit}`).catch(() => []);

export const unreadNotifications = async (accountId) => {
  const rows = await store.restCall(`/notifications?account_id=eq.${enc(accountId)}&read_at=is.null&dismissed_at=is.null&select=id&limit=100`).catch(() => []);
  return rows.length;
};

export async function markNotificationsRead(accountId, ids) {
  const list = [...new Set((Array.isArray(ids) ? ids : []).map(String).filter((id) => /^[0-9a-f-]{36}$/i.test(id)))];
  if (!list.length) return 0;
  await store.restCall(`/notifications?account_id=eq.${enc(accountId)}&id=in.(${list.map(enc).join(",")})`, {
    method: "PATCH",
    body: { read_at: new Date().toISOString() },
  });
  return list.length;
}
