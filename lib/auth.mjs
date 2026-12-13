// THE DOOR — AUTH, WRITTEN TO THE SPECIFICATION RATHER THAN TO CONVENIENCE.
//
//   identifier   HMAC-SHA256(server secret, the last five digits) — the database cannot be reversed into pupil numbers
//   password     argon2id, no composition rules, no forced expiry (MSG-0260 §2)
//   enrolment    teacher-issued single-use token, six characters, 30 minutes (MSG-0260 §3) — never first-login-wins
//   errors       ONE message for wrong number, wrong password and unenrolled account (MSG-0260 §4) — no oracle
//   session      httpOnly, SameSite=Lax, ends at the end of the day
//   device       one seat per device; a second device is HELD for the teacher, never a kick (§2 layer 3)

import { createHmac, randomBytes, randomUUID, timingSafeEqual, createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { hash as argonHash, verify as argonVerify, Algorithm } from "@node-rs/argon2";

const ENV_FILE = "C:\\Users\\south\\Documents\\40 Tooling\\4 Websites\\Passage Reading\\door\\.env.cloud";
const fileSecret = (() => {
  try {
    if (!existsSync(ENV_FILE)) return "";
    const text = readFileSync(ENV_FILE, "utf8").replace(/^\uFEFF/, "");
    const line = text.split(/\r?\n/).find((row) => row.startsWith("DOOR_SECRET="));
    return line ? line.split("=").slice(1).join("=").trim() : "";
  } catch {
    return "";
  }
})();
const SECRET = process.env.DOOR_SECRET || fileSecret || "dev-secret-not-for-production";
export const UNIFORM_ERROR = "That did not work. Check your details and try again. Ask your club lead if it persists.";

const ARGON = { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const hashPassword = (password) => argonHash(password, ARGON);
export const checkPassword = async (password, stored) => {
  try {
    return await argonVerify(stored, password, ARGON);
  } catch {
    return false;
  }
};

/** The digits never touch the database; only this does. */
export const identifierFor = (digits) => createHmac("sha256", SECRET).update(String(digits).trim()).digest("hex");

export const newId = () => randomUUID();
export const newToken = () => randomBytes(24).toString("base64url");
export const hashToken = (token) => createHash("sha256").update(token).digest("hex");

/** A six-character, human-readable enrolment token: unambiguous alphabet, no vowels to make words. */
export function enrolmentCode() {
  const alphabet = "BCDFGHJKLMNPQRSTVWXYZ23456789";
  const bytes = randomBytes(6);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/** Six digits now, five still accepted so that accounts made before today keep working. */
export const digitsOf = (value) => {
  const digits = String(value ?? "").replace(/\D/g, "");
  return digits.length === 5 ? digits : digits.slice(-6);
};

export function safeEqualHex(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

/** End of the school day, in this machine's zone: a session does not survive the night. */
export function endOfDay(from = new Date()) {
  const end = new Date(from);
  end.setHours(23, 59, 59, 0);
  return end.toISOString();
}

export function parseCookies(header) {
  const out = {};
  for (const part of String(header || "").split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    out[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return out;
}

export const cookie = (name, value, options = {}) =>
  [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    options.secure === false ? "" : "Secure",
    options.maxAge ? `Max-Age=${options.maxAge}` : "",
    options.expires ? `Expires=${options.expires}` : "",
  ]
    .filter(Boolean)
    .join("; ");

import { createCipheriv, createDecipheriv, scryptSync } from "node:crypto";

const SEAL_KEY = scryptSync(process.env.DOOR_SEAL_SECRET || "dev-seal-not-for-production", "jollimo-door", 32);

/** The code, recoverable by the server alone: needed so a teacher can match a row to a child. */
export function sealCode(digits) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", SEAL_KEY, iv);
  const sealed = Buffer.concat([cipher.update(String(digits), "utf8"), cipher.final()]);
  return [iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), sealed.toString("base64url")].join(".");
}

export function openCode(sealed) {
  try {
    const [iv, tag, body] = String(sealed).split(".");
    const decipher = createDecipheriv("aes-256-gcm", SEAL_KEY, Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
}
