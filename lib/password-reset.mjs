// FORGOTTEN PASSWORD — the club lead's way back in.
//
// Readers never need this: a club lead reissues their six digits. Club leads sign in with an email and a password,
// and until now a forgotten password had no road back — the change-password page asks for the current one. This is
// that road: a single-use, short-lived link, emailed to the address on the account, that sets a new password.
//
// It reuses the door's existing single-use token store (seat_tokens): a hashed, expiring, one-time token tied to an
// account is exactly what both a seat claim and a password reset need. A reset is only offered to an account that is
// already claimed (a real password), active, and a teacher — an unclaimed seat uses its claim link instead.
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
  if (!account || account.role !== "teacher" || account.active === false || !isClaimed(account)) {
    return { ok: true, accountFound: false, emailed: false };
  }

  const token = randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + RESET_TOKEN_MINUTES * 60000).toISOString();
  await store.restCall("/seat_tokens", {
    method: "POST",
    body: { account_id: account.id, token_hash: sha(token), expires_at: expiresAt },
    prefer: "return=minimal",
  });

  const resetUrl = `${String(baseUrl || "https://jollimo.com").replace(/\/$/, "")}/reset?token=${token}`;
  if (!mailerConfigured()) return { ok: true, accountFound: true, emailed: false, emailError: "Email is not configured.", resetUrl };
  const mail = resetEmail({ resetUrl, expiresInMinutes: RESET_TOKEN_MINUTES });
  const sent = await sendMail({ to: clean, ...mail });
  return { ok: true, accountFound: true, emailed: sent.ok, emailError: sent.ok ? undefined : sent.error, accountId: account.id };
}

/** A reset token is valid only for a claimed, active teacher account. */
export async function findResetToken(token) {
  if (!token) return null;
  const rows = await store.restCall(`/seat_tokens?token_hash=eq.${enc(sha(token))}&used_at=is.null&select=*&limit=1`).catch(() => []);
  const row = rows[0];
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) return null;
  const account = await store.findAccountById(row.account_id);
  if (!account || account.role !== "teacher" || account.active === false || !isClaimed(account)) return null;
  return { row, account };
}

/** Set the new password, burn the token, and sign the account out everywhere. */
export async function consumeReset(token, password) {
  if (!password || String(password).length < 8) return { ok: false, error: "Use a password of at least eight characters." };
  const found = await findResetToken(token);
  if (!found) return { ok: false, error: "That reset link has expired or has already been used. Ask for a new one." };
  await store.setPassword(found.account.id, await hashPassword(String(password)));
  await store.restCall(`/seat_tokens?id=eq.${enc(found.row.id)}`, { method: "PATCH", body: { used_at: new Date().toISOString() } });
  // A password reset must not leave old sessions alive anywhere.
  await store.restCall(`/sessions?account_id=eq.${enc(found.account.id)}`, { method: "DELETE" }).catch(() => {});
  await store.restCall(`/devices?account_id=eq.${enc(found.account.id)}`, { method: "DELETE" }).catch(() => {});
  return { ok: true, account: found.account };
}
