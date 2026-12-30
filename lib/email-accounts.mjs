// THE EMAIL DOOR — open reader accounts and email confirmation.
//
// A reader account is still a row in door.accounts with role "pupil". The email address is the identifier
// (HMAC, exactly like club leads), stored alongside it so the address can be shown back, confirmed once, and
// used for password recovery. Email signup creates the account in an unconfirmed state; only a click on the
// single-use link sent to that address marks it verified and lets the reader past the door.
//
// Signup proves control of the address before any password can become active.
// The account starts with an unrevealed random password; confirming the email
// invalidates that random credential and hands the address owner a one-time
// link to choose their own password. An attacker who starts a signup cannot
// choose a password for the victim.

import { createHash, randomBytes } from "node:crypto";
import * as store from "./store.mjs";
import { identifierFor, sealCode, hashPassword } from "./auth.mjs";
import { isClaimed } from "./store.mjs";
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
/** Only self-serve reader accounts are managed by this door; teacher/steward seats are the operator's. */
export const isOpenReader = (account) => Boolean(account) && account.role === "pupil" && account.provenance === "open";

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

/**
 * Create a single-use confirmation link. Each link carries the password hash from its own signup attempt;
 * old links are deliberately kept alive until the account is confirmed, so a later request cannot take the
 * choice of password away from the person clicking their own email.
 */
async function issueVerification(account, email, baseUrl) {
  if (!mailerConfigured()) return { emailed: false, emailError: "Email is not configured." };
  const token = randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + VERIFY_TOKEN_HOURS * 3600000).toISOString();
  const row = { account_id: account.id, token_hash: sha(token), expires_at: expiresAt, kind: "email-verify" };
  await store.restCall("/seat_tokens", { method: "POST", body: row, prefer: "return=minimal" });
  const verifyUrl = `${trimBase(baseUrl)}/verify-email?token=${token}`;
  const sent = await sendMail({ to: email, ...verifyEmail({ verifyUrl, expiresInHours: VERIFY_TOKEN_HOURS }) });
  return { emailed: sent.ok, emailError: sent.ok ? undefined : sent.error };
}

/** What a signup attempt should do when the address already has an account. */
async function handleExistingSignup(existing, clean, base) {
  if (!isOpenReader(existing)) {
    // Never mutate a teacher/steward account from the reader door. Keep the same "check your inbox"
    // response as every other signup: a claimed account's owner gets the usual sign-in help, while an
    // unclaimed seat gets nothing (the operator's claim link is the right way in).
    if (existing.active === false || existing.banned_at || !isClaimed(existing)) {
      return { ok: true, kind: "blocked", emailed: false };
    }
    const sent = await sendMail({ to: clean, ...existingAccountEmail({ signInUrl: `${base}/login`, resetUrl: `${base}/forgot` }) });
    return { ok: true, kind: "existing", emailed: sent.ok, emailError: sent.ok ? undefined : sent.error, accountId: existing.id };
  }
  if (existing.active === false || existing.banned_at) return { ok: true, kind: "blocked", emailed: false };
  if (needsEmailVerification(existing)) {
    // Unconfirmed reader: send a fresh confirmation link. No password from
    // this attempt is stored; the address owner will choose one after confirming.
    const sent = await issueVerification(existing, clean, base);
    return { ok: true, kind: "unverified", emailed: sent.emailed, emailError: sent.emailError, accountId: existing.id };
  }
  // Already confirmed: do not make a second account and do not change the password. Nudge them to the door.
  const sent = await sendMail({ to: clean, ...existingAccountEmail({ signInUrl: `${base}/login`, resetUrl: `${base}/forgot` }) });
  return { ok: true, kind: "existing", emailed: sent.ok, emailError: sent.ok ? undefined : sent.error, accountId: existing.id };
}

/**
 * Create (or recognise) a reader account by email and send the confirmation letter.
 * The caller gives one uniform answer for every outcome; `kind` is for logs, never for the visitor.
 */
export async function signUpReader({ email, baseUrl } = {}) {
  const clean = cleanEmail(email);
  if (!emailLooksValid(clean)) return { ok: false, error: "That email address does not look complete. Check there is no space and that it has an @ and a dot." };
  if (!mailerConfigured()) return { ok: false, error: "Email signup is not set up on this site yet." };
  if (await isBanned(identifierFor(clean)).catch(() => false)) return { ok: true, kind: "blocked", emailed: false };

  const base = trimBase(baseUrl);
  // No credential chosen by the requester can be used to sign in. The address
  // owner gets a one-time set-password link after proving ownership.
  const passwordHash = await hashPassword(randomBytes(32).toString("hex"));
  const existing = await store.findAccountByEmail(clean);
  if (existing) return handleExistingSignup(existing, clean, base);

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
    });
  } catch (error) {
    // A simultaneous signup can win the unique-email race; treat it exactly like an existing account.
    const raced = await store.findAccountByEmail(clean).catch(() => null);
    if (!raced) return { ok: false, error: "We could not create the account just now. Please try again." };
    return handleExistingSignup(raced, clean, base);
  }
  const sent = await issueVerification(account, clean, base);
  return { ok: true, kind: "new", emailed: sent.emailed, emailError: sent.emailError, accountId: account.id };
}

/**
 * Consume a confirmation link. Only an email-verify token for an active account
 * can be spent here. The account gets an unrevealed random password and a fresh
 * single-use reset link so the address owner chooses their own password next.
 */
export async function verifyEmailToken(token) {
  if (!token || typeof token !== "string") return { ok: false };
  const rows = await store.restCall(`/seat_tokens?token_hash=eq.${enc(sha(token))}&used_at=is.null&select=*&limit=1`).catch(() => []);
  const row = rows[0];
  if (!row || row.kind !== "email-verify") return { ok: false };
  if (new Date(row.expires_at).getTime() < Date.now()) return { ok: false };
  const account = await store.findAccountById(row.account_id);
  if (!account || !isOpenReader(account) || account.active === false || !account.email || account.email_verified_at) return { ok: false };
  const now = new Date().toISOString();
  const resetToken = randomBytes(24).toString("hex");
  const resetExpiresAt = new Date(Date.now() + 60 * 60000).toISOString();
  const patch = { email_verified_at: now, password_hash: await hashPassword(randomBytes(32).toString("hex")) };
  await store.restCall(`/accounts?id=eq.${enc(account.id)}`, { method: "PATCH", body: patch });
  await store.restCall(`/seat_tokens?id=eq.${enc(row.id)}`, { method: "PATCH", body: { used_at: now, pending_password_hash: null } });
  await store.restCall(`/seat_tokens?account_id=eq.${enc(account.id)}&kind=eq.email-verify&used_at=is.null`, { method: "DELETE" }).catch(() => {});
  await store.restCall(`/seat_tokens?account_id=eq.${enc(account.id)}&kind=eq.password-reset&used_at=is.null`, { method: "DELETE" }).catch(() => {});
  await store.restCall("/seat_tokens", {
    method: "POST",
    body: { account_id: account.id, token_hash: sha(resetToken), expires_at: resetExpiresAt, kind: "password-reset" },
    prefer: "return=minimal",
  });
  return { ok: true, account: { ...account, ...patch }, resetToken };
}

/** Send a fresh confirmation link. Always safe to call: the caller answers the same way regardless. */
export async function resendVerification({ email, baseUrl } = {}) {
  const clean = cleanEmail(email);
  if (!emailLooksValid(clean) || !mailerConfigured()) return { ok: true, emailed: false, accountFound: false };
  const account = await store.findAccountByEmail(clean);
  if (!account || !isOpenReader(account) || account.active === false || account.banned_at || !needsEmailVerification(account)) {
    return { ok: true, emailed: false, accountFound: false };
  }
  const sent = await issueVerification(account, clean, baseUrl);
  return { ok: true, emailed: sent.emailed, emailError: sent.emailError, accountFound: true, accountId: account.id };
}
