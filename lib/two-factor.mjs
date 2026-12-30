// OPERATOR 2FA — standard TOTP (RFC 6238), no dependency.
// The secret is base32 (authenticator apps display it as a setup key).
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import * as store from "./store.mjs";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Decode(value) {
  const clean = String(value || "").toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = "";
  for (const char of clean) bits += ALPHABET.indexOf(char).toString(2).padStart(5, "0");
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(Number.parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function codeAt(secret, counter) {
  const key = base32Decode(secret);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  const digest = createHmac("sha1", key).update(buf).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = ((digest.readUInt32BE(offset) & 0x7fffffff) >>> 0) % 1000000;
  return String(binary).padStart(6, "0");
}

/** Accept the current 30-second step and one either side. */
export function verifyTotpStep(secret, token, now = Date.now()) {
  const value = String(token || "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(value) || !secret) return null;
  const step = Math.floor(now / 30000);
  for (const drift of [-1, 0, 1]) {
    const expected = codeAt(secret, step + drift);
    if (timingSafeEqual(Buffer.from(expected), Buffer.from(value))) return step + drift;
  }
  return null;
}

export function verifyTotp(secret, token, now = Date.now()) {
  return verifyTotpStep(secret, token, now) !== null;
}

function base32Encode(buffer) {
  let bits = "";
  for (const byte of buffer) bits += byte.toString(2).padStart(8, "0");
  let out = "";
  for (let i = 0; i < bits.length; i += 5) out += ALPHABET[Number.parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)];
  return out;
}

export function generateTotpSecret() {
  return base32Encode(randomBytes(20));
}

export function totpUri(secret, label = "Jollimo operator") {
  return `otpauth://totp/${encodeURIComponent(label)}?secret=${secret}&issuer=Jollimo&digits=6&period=30`;
}

/** The configured operator secret: environment first, then the enrolled secret. */
export async function operatorTotpSecret() {
  const env = String(process.env.DOOR_OPERATOR_TOTP_SECRET || "").trim();
  if (env) return env;
  const rows = await store.restCall("/settings?key=eq.operator_totp_secret&select=value&limit=1");
  return String(rows?.[0]?.value || "").trim();
}

const upsertSetting = async (key, value) => {
  await store.restCall("/settings?on_conflict=key", {
    method: "POST",
    body: { key, value, updated_at: new Date().toISOString() },
    prefer: "resolution=merge-duplicates,return=minimal",
  });
};

export async function saveOperatorTotpSecret(secret) {
  if (!secret) throw new Error("A TOTP secret is required.");
  await upsertSetting("operator_totp_secret", secret);
  await store.restCall("/settings?key=eq.operator_totp_pending", { method: "DELETE", prefer: "return=minimal" }).catch(() => {});
}

export async function createOperatorTotpPending(accountId) {
  const pending = { secret: generateTotpSecret(), accountId, expiresAt: Date.now() + 10 * 60 * 1000 };
  await upsertSetting("operator_totp_pending", JSON.stringify(pending));
  return pending;
}

export async function readOperatorTotpPending() {
  const rows = await store.restCall("/settings?key=eq.operator_totp_pending&select=value&limit=1").catch(() => []);
  try {
    const pending = JSON.parse(rows?.[0]?.value || "null");
    return pending && pending.secret && pending.accountId ? pending : null;
  } catch {
    return null;
  }
}

export async function clearOperatorTotpPending() {
  await store.restCall("/settings?key=eq.operator_totp_pending", { method: "DELETE", prefer: "return=minimal" }).catch(() => {});
}

export const operatorTotpEnabled = () => Boolean(process.env.DOOR_OPERATOR_TOTP_SECRET);
