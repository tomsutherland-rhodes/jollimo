// WEB PUSH — out-of-band alerts for signed-in readers on their own device.
// Off unless VAPID keys are configured in settings. No email, no phone, no new
// identity data. A generic payload is deliberate: lock screens are shared.
import { setVapidDetails, sendNotification } from "web-push";
import * as store from "./store.mjs";

const enc = encodeURIComponent;
let cached = null;

async function loadConfig() {
  try {
    const rows = await store.restCall("/settings?key=in.(web_push_public_key,web_push_private_key,web_push_subject)&select=key,value&limit=10");
    const values = new Map((rows || []).map((row) => [row.key, row.value]));
    const publicKey = String(values.get("web_push_public_key") || "").trim();
    const privateKey = String(values.get("web_push_private_key") || "").trim();
    if (!publicKey || !privateKey) return null;
    const subject = String(values.get("web_push_subject") || "").trim() || "mailto:operator@jollimo.com";
    return { publicKey, privateKey, subject };
  } catch {
    return null;
  }
}

export async function pushConfig() {
  if (cached) return cached;
  const cfg = await loadConfig();
  if (cfg) cached = cfg;
  return cfg;
}

export async function subscribePush(account, { endpoint, p256dh, auth, userAgent }) {
  if (!account) return { ok: false, error: "Sign in first." };
  const cleanEndpoint = String(endpoint || "").trim();
  if (!/^https:\/\//.test(cleanEndpoint) || cleanEndpoint.length > 800) {
    return { ok: false, error: "That notification endpoint is not valid." };
  }
  const keyP256 = String(p256dh || "").trim();
  const keyAuth = String(auth || "").trim();
  if (!keyP256 || keyP256.length > 200 || !keyAuth || keyAuth.length > 100) {
    return { ok: false, error: "That subscription is missing its keys." };
  }
  // An endpoint belongs to the account that enrolled it until that account
  // unsubscribes. Another signed-in user cannot delete or take it over.
  const existing = await store.restCall(`/push_subscriptions?endpoint=eq.${enc(cleanEndpoint)}&select=account_id&limit=1`).catch(() => []);
  if (existing[0] && existing[0].account_id !== account.id) {
    return { ok: false, error: "That browser subscription is already linked to another account." };
  }
  await store.restCall(`/push_subscriptions?endpoint=eq.${enc(cleanEndpoint)}&account_id=eq.${enc(account.id)}`, { method: "DELETE", prefer: "return=minimal" }).catch(() => {});
  await store.restCall("/push_subscriptions", {
    method: "POST",
    body: {
      endpoint: cleanEndpoint,
      account_id: account.id,
      p256dh: keyP256,
      auth: keyAuth,
      user_agent: String(userAgent || "").slice(0, 200),
      updated_at: new Date().toISOString(),
    },
    prefer: "return=minimal",
  });
  return { ok: true };
}

export async function unsubscribePush(account, endpoint) {
  if (!account) return { ok: false };
  const cleanEndpoint = String(endpoint || "").trim();
  if (!cleanEndpoint) return { ok: false };
  await store.restCall(`/push_subscriptions?endpoint=eq.${enc(cleanEndpoint)}&account_id=eq.${enc(account.id)}`, {
    method: "DELETE",
    prefer: "return=minimal",
  }).catch(() => {});
  return { ok: true };
}

export async function pushToAccount(accountId, { title = "Jollimo", body = "", url = "/" } = {}) {
  if (!accountId) return { sent: 0 };
  const cfg = await pushConfig();
  if (!cfg) return { sent: 0 };
  const rows = await store.restCall(`/push_subscriptions?account_id=eq.${enc(accountId)}&select=endpoint,p256dh,auth&limit=20`).catch(() => []);
  if (!rows.length) return { sent: 0 };
  const message = JSON.stringify({
    title: String(title).slice(0, 60),
    body: String(body || "").slice(0, 160),
    url: String(url || "/").slice(0, 300),
  });
  setVapidDetails(cfg.subject, cfg.publicKey, cfg.privateKey);
  const errors = [];
  const results = await Promise.allSettled(rows.map(async (row) => {
    try {
      await sendNotification({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, message, {
        TTL: 3600,
        urgency: "normal",
        timeout: 4000,
      });
      return true;
    } catch (error) {
      errors.push({ status: error?.statusCode || 0, message: String(error?.body || error?.message || "").slice(0, 200) });
      if (error?.statusCode === 404 || error?.statusCode === 410) {
        await store.restCall(`/push_subscriptions?endpoint=eq.${enc(row.endpoint)}`, { method: "DELETE", prefer: "return=minimal" }).catch(() => {});
      }
      return false;
    }
  }));
  return { sent: results.filter((result) => result.status === "fulfilled" && result.value).length, errors };
}
