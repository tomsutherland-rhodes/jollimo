// OPERATOR 2FA — standard TOTP (RFC 6238), no dependency.
// The secret is base32 (authenticator apps display it as a setup key).
import { createHmac, timingSafeEqual } from "node:crypto";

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
export function verifyTotp(secret, token, now = Date.now()) {
  const value = String(token || "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(value) || !secret) return false;
  const step = Math.floor(now / 30000);
  for (const drift of [-1, 0, 1]) {
    const expected = codeAt(secret, step + drift);
    if (timingSafeEqual(Buffer.from(expected), Buffer.from(value))) return true;
  }
  return false;
}

export const operatorTotpEnabled = () => Boolean(process.env.DOOR_OPERATOR_TOTP_SECRET);
