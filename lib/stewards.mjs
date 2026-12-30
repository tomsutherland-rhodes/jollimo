// THE STEWARD GATE — request, manual seat, one-time claim.
//
// A request is public and creates no account. Tom creates the seat from this machine; the steward receives a single-use
// claim link and sets their own password. Only an active teacher with provenance "steward" may create a section or mint
// reader codes.

import { createHash, randomBytes } from "node:crypto";
import * as store from "./store.mjs";
import { identifierFor, sealCode, hashPassword } from "./auth.mjs";
import { isBanned } from "./bans.mjs";
import { sendMail, claimEmail, mailerConfigured } from "./mailer.mjs";

const enc = encodeURIComponent;
const TOKEN_DAYS = 7;
const sha = (value) => createHash("sha256").update(String(value)).digest("hex");

export const isSteward = (account) => Boolean(account) && account.role === "teacher" && account.active !== false && account.provenance === "steward";

export async function requestSeat({ name, contact, context, message }) {
  const cleanName = String(name || "").trim().slice(0, 80);
  const cleanContact = String(contact || "").trim().toLowerCase().slice(0, 160);
  if (cleanName.length < 2) return { ok: false, error: "Tell us your name." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanContact)) return { ok: false, error: "That email address does not look complete." };
  await store.restCall("/steward_requests", {
    method: "POST",
    body: { name: cleanName, contact: cleanContact, context: String(context || "").trim().slice(0, 160), message: String(message || "").trim().slice(0, 800) },
    prefer: "return=minimal",
  });
  return { ok: true };
}

export async function listRequests() {
  return store.restCall("/steward_requests?status=eq.new&select=*&order=created_at.asc").catch(() => []);
}

async function sendSeatClaim({ account, contact, who }) {
  const token = randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + TOKEN_DAYS * 86400000).toISOString();
  await store.restCall("/seat_tokens", { method: "POST", body: { account_id: account.id, token_hash: sha(token), expires_at: expiresAt, kind: "seat-claim" }, prefer: "return=minimal" });
  const claimUrl = `https://jollimo.com/claim?token=${token}`;
  // The link is the thing; the email is only how it travels. Send it if the postman is configured, but never let a
  // failed send undo the seat — the operator can still hand the link over by hand.
  let emailed = false;
  let emailError;
  if (mailerConfigured()) {
    const mail = claimEmail({ name: who, claimUrl, expiresInDays: TOKEN_DAYS });
    const sent = await sendMail({ to: contact, ...mail });
    emailed = sent.ok;
    if (!sent.ok) emailError = sent.error;
  } else {
    emailError = "Email is not configured.";
  }
  return { token, claimUrl, expiresAt, emailed, emailError };
}

export async function createSeat({ requestId = null, email = "", name = "", isOperator = false, force = false } = {}) {
  if (isOperator && !force) {
    const existing = await store.restCall("/accounts?is_operator=eq.true&active=is.true&select=id&limit=1").catch(() => []);
    if (existing.length) return { ok: false, error: "An operator already exists. There is only one operator seat." };
  }
  let contact = String(email).trim().toLowerCase();
  let who = String(name).trim();
  let request = null;
  if (requestId) {
    const rows = await store.restCall(`/steward_requests?id=eq.${enc(requestId)}&status=eq.new&select=*&limit=1`).catch(() => []);
    request = rows[0];
    if (!request) return { ok: false, error: "No open request with that id." };
    contact = request.contact;
    who = request.name;
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact)) return { ok: false, error: "Need a valid email." };
  if (who.length < 2) return { ok: false, error: "Need a name." };
  if (await isBanned(identifierFor(contact))) return { ok: false, error: "That address is barred." };
  const existing = await store.findAccountByEmail(contact);

  // A reader who already signed up can become a club lead without losing their reading. A verified reader keeps
  // their password and simply signs in; an unverified one is locked and sent a claim link so only the email owner
  // can take the seat (this also defeats pre-registering a teacher's address as an unconfirmed reader).
  if (existing) {
    if (existing.role !== "pupil") return { ok: false, error: "An account already exists for that address." };
    if (existing.active === false || existing.banned_at) return { ok: false, error: "That account is not active." };
    const unverifiedEmail = Boolean(existing.email) && !existing.email_verified_at;
    const patch = { role: "teacher", provenance: "steward", pen_name: who };
    if (unverifiedEmail) patch.password_hash = store.LOCKED;
    if (isOperator) patch.is_operator = true;
    // Pending reader signup links must not be able to set a password after the seat is handed over.
    await store.restCall(`/seat_tokens?account_id=eq.${enc(existing.id)}&kind=eq.email-verify&used_at=is.null`, { method: "DELETE" }).catch(() => {});
    // A pending reader deletion request must not follow the account into a club lead seat.
    await store.restCall(`/data_requests?account_id=eq.${enc(existing.id)}`, { method: "DELETE" }).catch(() => {});
    await store.restCall(`/accounts?id=eq.${enc(existing.id)}`, { method: "PATCH", body: patch });
    const account = { ...existing, ...patch };
    if (request) {
      await store.restCall(`/steward_requests?id=eq.${enc(request.id)}`, { method: "PATCH", body: { status: "created", handled_at: new Date().toISOString() } });
    }
    if (!unverifiedEmail) {
      return { ok: true, account, token: null, claimUrl: null, expiresAt: null, emailed: false, promoted: true };
    }
    const claim = await sendSeatClaim({ account, contact, who });
    return { ok: true, account, ...claim, promoted: true };
  }

  await store.createAccount({
    identifier: identifierFor(contact),
    codeSealed: sealCode(contact),
    passwordHash: store.LOCKED,
    role: "teacher",
    penName: who,
    provenance: "steward",
  });
  const account = await store.findAccountByEmail(contact);
  if (!account) return { ok: false, error: "Account was not created." };
  if (isOperator) await store.restCall(`/accounts?id=eq.${enc(account.id)}`, { method: "PATCH", body: { is_operator: true } });

  const claim = await sendSeatClaim({ account, contact, who });
  if (request) {
    await store.restCall(`/steward_requests?id=eq.${enc(request.id)}`, { method: "PATCH", body: { status: "created", handled_at: new Date().toISOString() } });
  }
  return { ok: true, account, ...claim };
}

export async function declineRequest(requestId, note = "") {
  await store.restCall(`/steward_requests?id=eq.${enc(requestId)}`, { method: "PATCH", body: { status: "declined", handled_at: new Date().toISOString(), message: note || undefined } });
  return { ok: true };
}

export async function findSeatToken(token) {
  if (!token) return null;
  const rows = await store.restCall(`/seat_tokens?token_hash=eq.${enc(sha(token))}&used_at=is.null&select=*&limit=1`).catch(() => []);
  const row = rows[0];
  if (!row) return null;
  if (row.kind && row.kind !== "seat-claim") return null;
  if (new Date(row.expires_at).getTime() < Date.now()) return null;
  const account = await store.findAccountById(row.account_id);
  if (!account || !isSteward(account) || store.isClaimed(account)) return null;
  return { row, account };
}

export async function claimSeat(token, password) {
  if (!password || String(password).length < 8) return { ok: false, error: "Use a password of at least eight characters." };
  const found = await findSeatToken(token);
  if (!found) return { ok: false, error: "That seat link has expired or has already been used." };
  await store.setPassword(found.account.id, await hashPassword(String(password)));
  await store.restCall(`/seat_tokens?id=eq.${enc(found.row.id)}`, { method: "PATCH", body: { used_at: new Date().toISOString() } });
  if (found.account.email && !found.account.email_verified_at) {
    await store.restCall(`/accounts?id=eq.${enc(found.account.id)}`, { method: "PATCH", body: { email_verified_at: new Date().toISOString() } }).catch(() => {});
  }
  await store.restCall(`/seat_tokens?account_id=eq.${enc(found.account.id)}&kind=eq.email-verify&used_at=is.null`, { method: "DELETE" }).catch(() => {});
  return { ok: true, account: found.account };
}

/** Every teacher who is not a steward Tom created. */
export async function auditTeachers() {
  const rows = await store.restCall("/accounts?role=eq.teacher&select=id,identifier,provenance,active,created_at,pen_name&order=created_at.desc").catch(() => []);
  return rows.map((row) => ({ ...row, steward: row.provenance === "steward" }));
}

export async function deactivateLegacy() {
  const rows = await auditTeachers();
  const legacy = rows.filter((row) => !row.steward && row.active);
  for (const row of legacy) await store.restCall(`/accounts?id=eq.${enc(row.id)}`, { method: "PATCH", body: { active: false } });
  return legacy.map((row) => row.id);
}
