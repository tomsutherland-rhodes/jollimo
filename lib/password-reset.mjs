// FORGOTTEN PASSWORD — the way back in for everyone with an email account.
//
// Club leads and email readers both sign in with an email and a password, and both need a road back. This is that
// road: a single-use, short-lived link, emailed to the address on the account, that sets a new password. Legacy
// six-digit readers have no email on file and still ask their club lead for a new start code.
//
// It reuses the door's existing single-use token store (seat_tokens): a hashed, expiring, one-time token tied to an
// account is exactly what both a seat claim and a password reset need. A reset is only offered to an account that is
// already claimed (a real password), active, and either a teacher or an account with an email on file — an unclaimed
// seat uses its claim link instead. Verification links carry kind "email-verify" and are refused here.
//
// Anti-enumeration: requesting a reset always answers the same way whether or not the address has an account. The
// token is never revealed in the response; it travels only by email. Resetting invalidates every existing session.

import { createHash, randomBytes } from "node:crypto";
import * as store from "./store.mjs";
import { hashPassword } from "./auth.mjs";
import { isClaimed } from "./store.mjs";
import { sendMail, resetEmail, mailerConfigured } from "./mailer.mjs";

const sha = (value) => createHash("sha256").update(String(value)).digest("hex");
const enc = encodeURIComponent;
export const RESET_TOKEN_MINUTES = 60;

/**
 * Create a reset token for the account behind this email (if any) and email the link.
 * Always resolves { ok:true, ... } so the caller can give one uniform answer; `emailed`/`accountFound`
 * are for logging only and must never change the response the visitor sees.
 */
export async function requestPasswordReset({ email, baseUrl } = {}) {
  const clean = String(email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) return { ok: true, accountFound: false, emailed: false };
  const account = await store.findAccountByEmail(clean);
  const hasRecoveryEmail = Boolean(account) && (account.role === "teacher" || Boolean(account.email));
  if (!account || !hasRecoveryEmail || account.active === false || account.banned_at || !isClaimed(account)) {
    return { ok: true, accountFound: false, emailed: false };
  }

  const token = randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + RESET_TOKEN_MINUTES * 60000).toISOString();
  await store.restCall("/seat_tokens", {
    method: "POST",
    body: { account_id: account.id, token_hash: sha(token), expires_at: expiresAt, kind: "password-reset" },
    prefer: "return=minimal",
  });

  const resetUrl = `${String(baseUrl || "https://jollimo.com").replace(/\/$/, "")}/reset?token=${token}`;
  if (!mailerConfigured()) return { ok: true, accountFound: true, emailed: false, emailError: "Email is not configured.", resetUrl };
  const mail = resetEmail({ resetUrl, expiresInMinutes: RESET_TOKEN_MINUTES });
  const sent = await sendMail({ to: clean, ...mail });
  return { ok: true, accountFound: true, emailed: sent.ok, emailError: sent.ok ? undefined : sent.error, accountId: account.id };
}

/** A reset token is valid only for a claimed, active account that can receive email; never a verify token. */
export async function findResetToken(token) {
  if (!token) return null;
  const rows = await store.restCall(`/seat_tokens?token_hash=eq.${enc(sha(token))}&used_at=is.null&select=*&limit=1`).catch(() => []);
  const row = rows[0];
  if (!row) return null;
  if (row.kind && row.kind !== "password-reset") return null;
  if (new Date(row.expires_at).getTime() < Date.now()) return null;
  const account = await store.findAccountById(row.account_id);
  const hasRecoveryEmail = Boolean(account) && (account.role === "teacher" || Boolean(account.email));
  if (!account || !hasRecoveryEmail || account.active === false || account.banned_at || !isClaimed(account)) return null;
  return { row, account };
}

/** Set the new password, burn the token, and sign the account out everywhere. */
export async function consumeReset(token, password) {
  if (!password || String(password).length < 8) return { ok: false, error: "Use a password of at least eight characters." };
  const found = await findResetToken(token);
  if (!found) return { ok: false, error: "That reset link has expired or has already been used. Ask for a new one." };
  await store.setPassword(found.account.id, await hashPassword(String(password)));
  await store.restCall(`/seat_tokens?id=eq.${enc(found.row.id)}`, { method: "PATCH", body: { used_at: new Date().toISOString() } });
  // Holding the single-use link proves control of the address, so a reset also completes email confirmation.
  if (found.account.email && !found.account.email_verified_at) {
    await store.restCall(`/accounts?id=eq.${enc(found.account.id)}`, { method: "PATCH", body: { email_verified_at: new Date().toISOString() } }).catch(() => {});
  }
  // Resetting the password also finishes email confirmation, so no outstanding signup or reset link may
  // later replace the password that was just chosen.
  await store.restCall(`/seat_tokens?account_id=eq.${enc(found.account.id)}&kind=eq.email-verify&used_at=is.null`, { method: "DELETE" }).catch(() => {});
  await store.restCall(`/seat_tokens?account_id=eq.${enc(found.account.id)}&kind=eq.password-reset&used_at=is.null`, { method: "DELETE" }).catch(() => {});
  // A password reset must not leave old sessions alive anywhere.
  await store.restCall(`/sessions?account_id=eq.${enc(found.account.id)}`, { method: "DELETE" }).catch(() => {});
  await store.restCall(`/devices?account_id=eq.${enc(found.account.id)}`, { method: "DELETE" }).catch(() => {});
  return { ok: true, account: found.account };
}
