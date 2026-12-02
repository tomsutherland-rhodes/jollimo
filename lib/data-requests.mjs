// DELETION REQUESTS — the reader asks, the steward acts. There is no reader-side delete route.
import * as store from "./store.mjs";

const enc = encodeURIComponent;

export async function requestDeletion(accountId, note = "") {
  const open = await store.restCall(`/data_requests?account_id=eq.${enc(accountId)}&status=eq.requested&select=id&limit=1`).catch(() => []);
  if (open.length) return { ok: true, duplicate: true };
  const rows = await store.restCall("/data_requests", {
    method: "POST",
    body: { account_id: accountId, note: String(note || "").slice(0, 500) },
    prefer: "return=representation",
  });
  return { ok: true, request: rows[0] };
}

export async function pendingForAccount(accountId) {
  const rows = await store.restCall(`/data_requests?account_id=eq.${enc(accountId)}&status=eq.requested&select=id,requested_at&limit=1`).catch(() => []);
  return rows[0] || null;
}

export async function pendingRequests(sectionIds = null) {
  const rows = await store.restCall("/data_requests?status=eq.requested&select=*&order=requested_at&limit=200").catch(() => []);
  if (!rows.length) return [];
  const ids = [...new Set(rows.map((row) => row.account_id))];
  const accounts = await store.restCall(`/accounts?id=in.(${ids.join(",")})&select=id,pen_name&limit=500`).catch(() => []);
  const names = new Map(accounts.map((account) => [account.id, account.pen_name || "a reader"]));
  const visible = sectionIds
    ? await store.restCall(`/section_memberships?account_id=in.(${ids.join(",")})&ended_at=is.null&select=account_id,section_id`).catch(() => [])
    : [];
  const allowed = new Set(visible.filter((row) => sectionIds.includes(row.section_id)).map((row) => row.account_id));
  return rows.filter((row) => !sectionIds || allowed.has(row.account_id)).map((row) => ({ ...row, name: names.get(row.account_id) || "a reader" }));
}

export async function markDone(accountId, by) {
  await store.restCall(`/data_requests?account_id=eq.${enc(accountId)}&status=eq.requested`, {
    method: "PATCH",
    body: { status: "done", handled_by: by, handled_at: new Date().toISOString() },
  }).catch(() => {});
}
