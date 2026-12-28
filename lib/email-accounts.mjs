// THE EMAIL DOOR — open reader accounts, email confirmation, and Google account linking.
//
// A reader account is still a row in door.accounts with role "pupil". The email address is the identifier
// (HMAC, exactly like club leads), stored alongside it so the address can be shown back, confirmed once, and
// used for password recovery. Email signup creates the account in an unconfirmed state; only a click on the
// single-use link sent to that address marks it verified and lets the reader past the door.
//
// The password chosen on a signup attempt is carried by that signup's confirmation link. Whichever link is
// confirmed sets the account password, so an earlier (possibly unwanted) registration can never leave its
// password attached to an account the real owner later confirms. A Google sign-in proves the address too:
// it invalidates any password chosen before verification and burns any outstanding confirmation links.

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
async function issueVerification(account, email, baseUrl, passwordHash = null) {
  if (!mailerConfigured()) return { emailed: false, emailError: "Email is not configured." };
  const token = randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + VERIFY_TOKEN_HOURS * 3600000).toISOString();
  const row = { account_id: account.id, token_hash: sha(token), expires_at: expiresAt, kind: "email-verify" };
  if (passwordHash) row.pending_password_hash = passwordHash;
  await store.restCall("/seat_tokens", { method: "POST", body: row, prefer: "return=minimal" });
  const verifyUrl = `${trimBase(baseUrl)}/verify-email?token=${token}`;
  const sent = await sendMail({ to: email, ...verifyEmail({ verifyUrl, expiresInHours: VERIFY_TOKEN_HOURS }) });
  return { emailed: sent.ok, emailError: sent.ok ? undefined : sent.error };
}

/** What a signup attempt should do when the address already has an account. */
async function handleExistingSignup(existing, clean, base, passwordHash) {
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
    // Unconfirmed reader: the new link carries this attempt's password. The account row is NOT patched here,
    // so a late in-flight signup can never overwrite a password set by verification, reset or Google.
    // Older links still carry their own pending hashes and remain valid until someone confirms.
    const sent = await issueVerification(existing, clean, base, passwordHash);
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
export async function signUpReader({ email, password, baseUrl } = {}) {
  const clean = cleanEmail(email);
  if (!emailLooksValid(clean)) return { ok: false, error: "That email address does not look complete. Check there is no space and that it has an @ and a dot." };
  if (!password || String(password).length < 8) return { ok: false, error: "Use a password of at least eight characters." };
  if (String(password).length > 200) return { ok: false, error: "Use a shorter password." };
  if (!mailerConfigured()) return { ok: false, error: "Email signup is not set up on this site yet." };
  if (await isBanned(identifierFor(clean)).catch(() => false)) return { ok: true, kind: "blocked", emailed: false };

  const base = trimBase(baseUrl);
  const passwordHash = await hashPassword(String(password));
  const existing = await store.findAccountByEmail(clean);
  if (existing) return handleExistingSignup(existing, clean, base, passwordHash);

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
    return handleExistingSignup(raced, clean, base, passwordHash);
  }
  const sent = await issueVerification(account, clean, base, passwordHash);
  return { ok: true, kind: "new", emailed: sent.emailed, emailError: sent.emailError, accountId: account.id };
}

/**
 * Consume a confirmation link. Only an email-verify token for an active account can be spent here.
 * The password carried by this particular signup link becomes the account password.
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
  const patch = { email_verified_at: now };
  if (row.pending_password_hash) patch.password_hash = row.pending_password_hash;
  await store.restCall(`/accounts?id=eq.${enc(account.id)}`, { method: "PATCH", body: patch });
  await store.restCall(`/seat_tokens?id=eq.${enc(row.id)}`, { method: "PATCH", body: { used_at: now, pending_password_hash: null } });
  await store.restCall(`/seat_tokens?account_id=eq.${enc(account.id)}&kind=eq.email-verify&used_at=is.null`, { method: "DELETE" }).catch(() => {});
  return { ok: true, account: { ...account, ...patch } };
}

/** Send a fresh confirmation link. Always safe to call: the caller answers the same way regardless. */
export async function resendVerification({ email, baseUrl } = {}) {
  const clean = cleanEmail(email);
  if (!emailLooksValid(clean) || !mailerConfigured()) return { ok: true, emailed: false, accountFound: false };
  const account = await store.findAccountByEmail(clean);
  if (!account || !isOpenReader(account) || account.active === false || account.banned_at || !needsEmailVerification(account)) {
    return { ok: true, emailed: false, accountFound: false };
  }
  const latest = await store.restCall(`/seat_tokens?account_id=eq.${enc(account.id)}&kind=eq.email-verify&used_at=is.null&select=*&order=created_at.desc&limit=1`).catch(() => []);
  const pending = latest[0]?.pending_password_hash || (isClaimed(account) ? account.password_hash : null);
  const sent = await issueVerification(account, clean, baseUrl, pending);
  return { ok: true, emailed: sent.emailed, emailError: sent.emailError, accountFound: true, accountId: account.id };
}

/**
 * Google has proved the address. Link to the existing account without leaving an unconfirmed, attacker-chosen
 * password valid: if the account was not yet confirmed, replace the password with a random one and burn every
 * outstanding confirmation link. Legacy club-lead seats already have a locked password and keep it.
 */
async function linkExistingToGoogle(existing, clean) {
  const now = new Date().toISOString();
  const patch = {};
  if (!existing.email) patch.email = clean;
  if (!existing.email_verified_at) {
    patch.email_verified_at = now;
    if (isClaimed(existing)) patch.password_hash = await hashPassword(randomBytes(24).toString("hex"));
  }
  if (Object.keys(patch).length) await store.restCall(`/accounts?id=eq.${enc(existing.id)}`, { method: "PATCH", body: patch }).catch(() => {});
  if (needsEmailVerification(existing)) {
    await store.restCall(`/seat_tokens?account_id=eq.${enc(existing.id)}&kind=eq.email-verify&used_at=is.null`, { method: "DELETE" }).catch(() => {});
  }
  return { ok: true, account: { ...existing, ...patch }, created: false };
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
    return linkExistingToGoogle(existing, clean);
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
    if (!raced) return { ok: false, error: "We could not create the account just now. Please try again." };
    if (raced.active === false || raced.banned_at) return { ok: false, error: "That account cannot sign in." };
    return linkExistingToGoogle(raced, clean);
  }
  return { ok: true, account, created: true };
}
