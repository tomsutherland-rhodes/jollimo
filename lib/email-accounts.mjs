// THE EMAIL DOOR — open reader accounts, email confirmation, and Google account linking.
//
// A reader account is still a row in door.accounts with role "pupil". The email address is the identifier
// (HMAC, exactly like club leads), stored alongside it so the address can be shown back, confirmed once, and
// used for password recovery. Email signup creates the account in an unconfirmed state; only a click on the
// single-use link sent to that address marks it verified and lets the reader past the door.

import { createHash, randomBytes } from "node:crypto";
import * as store from "./store.mjs";
import { identifierFor, sealCode, hashPassword } from "./auth.mjs";
import { isBanned } from "./bans.mjs";
import { sendMail, verifyEmail, existingAccountEmail, mailerConfigured } from "./mailer.mjs";

const sha = (value) => createHash("sha256").update(String(value)).digest("hex");
const enc = encodeURIComponent;
export const VERIFY_TOKEN_HOURS = 24;

export const cleanEmail = (value) => String(value ?? "").trim().toLowerCase();
export const emailLooksValid = (value) => {
  const email = cleanEmail(value);
  return email.length > 2 && email.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
};
export const needsEmailVerification = (account) => Boolean(account?.email) && !account?.email_verified_at;

const trimBase = (baseUrl) => String(baseUrl || "https://jollimo.com").replace(/\/+$/, "");

/** Give a clubless reader a public pen name, unique across the shelf. */
export async function generatePenName() {
  const usedNames = await store.globalPenNames().catch(() => []);
  const adjectives = ["Quiet", "Pale", "Winter", "Grey", "Salt", "Feral", "Amber", "Low", "Bright", "Still"];
  const nouns = ["Heron", "Lamp", "Harbour", "Ink", "Fog", "Fen", "Bell", "Compass", "Margin", "Watchman"];
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const candidate = `${adjectives[Math.floor(Math.random() * adjectives.length)]} ${nouns[Math.floor(Math.random() * nouns.length)]}`;
    const withNumber = attempt > 20 ? `${candidate} ${2 + (attempt % 8)}` : candidate;
    if (!usedNames.includes(withNumber.toLowerCase())) return withNumber;
  }
  return `Reader ${Math.floor(100 + Math.random() * 900)}`;
}

async function issueVerification(account, email, baseUrl) {
  if (!mailerConfigured()) return { emailed: false, emailError: "Email is not configured." };
  // Only the newest confirmation link should work; deleting earlier unused ones also keeps the table small.
  await store.restCall(`/seat_tokens?account_id=eq.${enc(account.id)}&kind=eq.email-verify&used_at=is.null`, { method: "DELETE" }).catch(() => {});
  const token = randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + VERIFY_TOKEN_HOURS * 3600000).toISOString();
  await store.restCall("/seat_tokens", {
    method: "POST",
    body: { account_id: account.id, token_hash: sha(token), expires_at: expiresAt, kind: "email-verify" },
    prefer: "return=minimal",
  });
  const verifyUrl = `${trimBase(baseUrl)}/verify-email?token=${token}`;
  const sent = await sendMail({ to: email, ...verifyEmail({ verifyUrl, expiresInHours: VERIFY_TOKEN_HOURS }) });
  return { emailed: sent.ok, emailError: sent.ok ? undefined : sent.error };
}

/**
 * Create (or recognise) a reader account by email and send the confirmation letter.
 * The caller gives one uniform answer for every outcome; `kind` is for logs, never for the visitor.
 */
export async function signUpReader({ email, password, baseUrl } = {}) {
  const clean = cleanEmail(email);
  if (!emailLooksValid(clean)) return { ok: false, error: "That email address does not look complete. Check there is no space and that it has an @ and a dot." };
  if (!password || String(password).length < 8) return { ok: false, error: "Use a password of at least eight characters." };
  if (String(password).length > 200) return { ok: false, error: "Use a shorter password." };
  if (!mailerConfigured()) return { ok: false, error: "Email signup is not set up on this site yet." };
  if (await isBanned(identifierFor(clean)).catch(() => false)) return { ok: true, kind: "blocked", emailed: false };

  const base = trimBase(baseUrl);
  const existing = await store.findAccountByEmail(clean);
  if (existing) {
    if (existing.active === false || existing.banned_at) return { ok: true, kind: "blocked", emailed: false };
    if (needsEmailVerification(existing)) {
      const sent = await issueVerification(existing, clean, base);
      return { ok: true, kind: "unverified", emailed: sent.emailed, emailError: sent.emailError, accountId: existing.id };
    }
    // Already verified: do not make a second account and do not change the password. Nudge them to the door.
    const sent = await sendMail({ to: clean, ...existingAccountEmail({ signInUrl: `${base}/login`, resetUrl: `${base}/forgot` }) });
    return { ok: true, kind: "existing", emailed: sent.ok, emailError: sent.ok ? undefined : sent.error, accountId: existing.id };
  }

  let account;
  try {
    account = await store.createAccount({
      identifier: identifierFor(clean),
      codeSealed: sealCode(""),
      passwordHash: await hashPassword(String(password)),
      role: "pupil",
      penName: await generatePenName(),
      provenance: "open",
      consentBy: "self",
      email: clean,
    });
  } catch (error) {
    // A simultaneous signup can win the unique-email race. Treat it as the existing-account story.
    const raced = await store.findAccountByEmail(clean).catch(() => null);
    if (!raced) return { ok: false, error: "We could not create the account just now. Please try again." };
    if (raced.active === false || raced.banned_at) return { ok: true, kind: "blocked", emailed: false };
    if (needsEmailVerification(raced)) {
      const sent = await issueVerification(raced, clean, base);
      return { ok: true, kind: "unverified", emailed: sent.emailed, emailError: sent.emailError, accountId: raced.id };
    }
    return { ok: true, kind: "existing", emailed: false, accountId: raced.id };
  }
  const sent = await issueVerification(account, clean, base);
  return { ok: true, kind: "new", emailed: sent.emailed, emailError: sent.emailError, accountId: account.id };
}

/** Consume a confirmation link. Only an email-verify token for an active account can be spent here. */
export async function verifyEmailToken(token) {
  if (!token || typeof token !== "string") return { ok: false };
  const rows = await store.restCall(`/seat_tokens?token_hash=eq.${enc(sha(token))}&used_at=is.null&select=*&limit=1`).catch(() => []);
  const row = rows[0];
  if (!row || row.kind !== "email-verify") return { ok: false };
  if (new Date(row.expires_at).getTime() < Date.now()) return { ok: false };
  const account = await store.findAccountById(row.account_id);
  if (!account || account.active === false || !account.email) return { ok: false };
  const now = new Date().toISOString();
  await store.restCall(`/accounts?id=eq.${enc(account.id)}`, { method: "PATCH", body: { email_verified_at: now } });
  await store.restCall(`/seat_tokens?id=eq.${enc(row.id)}`, { method: "PATCH", body: { used_at: now } });
  await store.restCall(`/seat_tokens?account_id=eq.${enc(account.id)}&kind=eq.email-verify&used_at=is.null`, { method: "DELETE" }).catch(() => {});
  return { ok: true, account: { ...account, email_verified_at: now } };
}

/** Send a fresh confirmation link. Always safe to call: the caller answers the same way regardless. */
export async function resendVerification({ email, baseUrl } = {}) {
  const clean = cleanEmail(email);
  if (!emailLooksValid(clean) || !mailerConfigured()) return { ok: true, emailed: false, accountFound: false };
  const account = await store.findAccountByEmail(clean);
  if (!account || account.active === false || account.banned_at || !needsEmailVerification(account)) {
    return { ok: true, emailed: false, accountFound: false };
  }
  const sent = await issueVerification(account, clean, baseUrl);
  return { ok: true, emailed: sent.emailed, emailError: sent.emailError, accountFound: true, accountId: account.id };
}

/**
 * Find the account a Google sign-in belongs to, or make a verified reader account for it.
 * Google has already asserted the address is verified; the account is still subject to bans and inactive flags.
 */
export async function findOrCreateGoogleAccount({ email, name } = {}) {
  const clean = cleanEmail(email);
  if (!emailLooksValid(clean)) return { ok: false, error: "Google did not return a verified email address." };
  if (await isBanned(identifierFor(clean)).catch(() => false)) return { ok: false, error: "That account cannot sign in." };
  const now = new Date().toISOString();
  const existing = await store.findAccountByEmail(clean);
  if (existing) {
    if (existing.active === false || existing.banned_at) return { ok: false, error: "That account cannot sign in." };
    const patch = {};
    if (!existing.email) patch.email = clean;
    if (!existing.email_verified_at) patch.email_verified_at = now;
    if (Object.keys(patch).length) await store.restCall(`/accounts?id=eq.${enc(existing.id)}`, { method: "PATCH", body: patch }).catch(() => {});
    return { ok: true, account: { ...existing, ...patch }, created: false };
  }
  const passwordHash = await hashPassword(randomBytes(24).toString("hex"));
  let account;
  try {
    account = await store.createAccount({
      identifier: identifierFor(clean),
      codeSealed: sealCode(""),
      passwordHash,
      role: "pupil",
      penName: await generatePenName(),
      provenance: "open",
      consentBy: "self",
      email: clean,
      emailVerifiedAt: now,
    });
  } catch {
    const raced = await store.findAccountByEmail(clean).catch(() => null);
    if (raced && raced.active !== false && !raced.banned_at) return { ok: true, account: raced, created: false };
    return { ok: false, error: "We could not create the account just now. Please try again." };
  }
  return { ok: true, account, created: true };
}
