// THE BAN REGISTRY — keyed to the address hash, not the account row.
//
// Deleting an account removes it; a ban is a separate row that survives deletion and is checked at login, at join, and when
// a steward seat is minted. Revoking a ban restores the address.
import * as store from "./store.mjs";

const enc = encodeURIComponent;

export async function openBan(identifier) {
  if (!identifier) return null;
  const rows = await store.restCall(`/bans?identifier=eq.${enc(identifier)}&revoked_at=is.null&select=*&limit=1`).catch(() => []);
  return rows[0] || null;
}

export const isBanned = async (identifier) => Boolean(await openBan(identifier));

export async function addBan(identifier, reason, operatorId) {
  if (!identifier) return null;
  const existing = await openBan(identifier);
  if (existing) return existing;
  const rows = await store.restCall("/bans", {
    method: "POST",
    body: { identifier, reason: String(reason || "").slice(0, 300), banned_by: operatorId },
    prefer: "return=representation",
  });
  return rows[0] || null;
}

export async function revokeBan(banId, operatorId) {
  await store.restCall(`/bans?id=eq.${enc(banId)}`, {
    method: "PATCH",
    body: { revoked_at: new Date().toISOString(), revoked_by: operatorId },
  });
}

export async function listBans() {
  return store.restCall("/bans?revoked_at=is.null&select=*&order=created_at.desc&limit=200").catch(() => []);
}

export const maskIdentifier = (identifier) => (identifier ? String(identifier).slice(0, 8) + "…" : "");
