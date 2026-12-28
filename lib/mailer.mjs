// TRANSACTIONAL MAIL — the front door's postman.
//
// Three moments must reach a person by mail: confirming the email they signed up with, the single-use link that
// opens a club-lead seat, and the single-use link that resets a forgotten password. Before this module those links
// were copied out by hand; a seat, or a reader, that was never delivered did not exist.
//
// Provider: Resend, over its REST API with fetch (no SDK, no new dependency). The sending domain is jollimo.com,
// verified with SPF/DKIM/DMARC. Sending is best-effort: a failed send returns { ok:false, error } and never throws,
// so the caller can still hand over the link by hand. Nothing here blocks a sign-in or a seat on the postman.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ENV_FILE = process.env.DOOR_ENV_FILE || "C:\\Users\\south\\.dsh\\secrets\\jollimo-retired.env";
const LOCAL_ENV_FILE = process.env.DOOR_LOCAL_ENV_FILE || join(dirname(fileURLToPath(import.meta.url)), "..", ".env.local");
const readEnv = (path) => {
  try {
    return readFileSync(path, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/);
  } catch {
    return []; // in production the values come from the environment
  }
};
const env = readEnv(ENV_FILE);
const localEnv = readEnv(LOCAL_ENV_FILE);
const fromLines = (lines, name) => (lines.find((line) => line.startsWith(`${name}=`)) || "").split("=").slice(1).join("=").trim();
const value = (name) => process.env[name] || fromLines(env, name) || fromLines(localEnv, name);

const RESEND_ENDPOINT = "https://api.resend.com/emails";
// jollimo.com (apex) is the verified Resend sending domain; send.jollimo.com is its return-path.
const DEFAULT_FROM = "Jollimo <hello@jollimo.com>";

export const mailerConfigured = () => Boolean(value("RESEND_API_KEY"));
export const mailFrom = () => value("RESEND_FROM") || DEFAULT_FROM;

const esc = (s) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));

/**
 * Send one transactional message. Returns { ok:true, id } or { ok:false, error }.
 * Retries once on a network failure or a 5xx; a 4xx (bad key, unverified domain, bad address) is not retried.
 */
export async function sendMail({ to, subject, text, html, replyTo } = {}) {
  const key = value("RESEND_API_KEY");
  if (!key) return { ok: false, error: "Email is not configured (RESEND_API_KEY is missing)." };
  if (!to || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(to))) return { ok: false, error: "No valid recipient address." };
  if (!subject) return { ok: false, error: "No subject." };

  const payload = {
    from: mailFrom(),
    to: [String(to)],
    subject: String(subject),
    text: String(text || ""),
    html: String(html || ""),
  };
  if (replyTo) payload.reply_to = String(replyTo);

  let lastError = "The mail service did not answer.";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(RESEND_ENDPOINT, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
      });
      const body = await response.json().catch(() => ({}));
      if (response.ok && body.id) return { ok: true, id: body.id };
      lastError = body.message || body.error || `The mail service refused the message (${response.status}).`;
      if (response.status < 500) return { ok: false, error: lastError }; // 4xx: retrying will not help
    } catch (error) {
      lastError = error?.name === "TimeoutError" ? "The mail service timed out." : "Could not reach the mail service.";
    }
  }
  return { ok: false, error: lastError };
}

// ---------------------------------------------------------------- templates
// A shared, quiet frame. Paper background, one action, an expiry, and a plain "ignore this if it wasn't you" line.

function frame({ heading, intro, actionLabel, actionUrl, expiry, outro, secondaryLabel, secondaryUrl }) {
  const secondary = secondaryLabel && secondaryUrl
    ? `<p style="margin:0 0 14px"><a href="${esc(secondaryUrl)}" style="color:#4c1d95;font-family:Arial,Helvetica,sans-serif;font-size:14px">${esc(secondaryLabel)}</a></p>`
    : "";
  const html = `<div style="margin:0;padding:0;background:#f3ede1">
  <div style="max-width:560px;margin:0 auto;padding:32px 20px;font-family:Georgia,'Times New Roman',serif;color:#232019">
    <p style="margin:0 0 6px;font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#82541f">Jollimo · the reading shelf</p>
    <h1 style="margin:0 0 14px;font-size:30px;line-height:1.1;font-weight:400">${esc(heading)}</h1>
    <p style="margin:0 0 20px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#3b342b">${esc(intro)}</p>
    <p style="margin:24px 0"><a href="${esc(actionUrl)}" style="display:inline-block;background:#4c1d95;color:#f8f5ee;padding:13px 22px;border-radius:8px;text-decoration:none;font-family:Arial,Helvetica,sans-serif;font-size:15px">${esc(actionLabel)}</a></p>
    <p style="margin:0 0 8px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#6b6256">${esc(expiry)}</p>
    <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#6b6256">${esc(outro)}</p>
    ${secondary}
    <p style="margin:22px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#8f8373">If the button does not work, copy this link into your browser:<br><span style="word-break:break-all">${esc(actionUrl)}</span></p>
  </div>
</div>`;
  return html;
}

/** The single-use link that opens a newly created club-lead seat. */
export function claimEmail({ name, claimUrl, expiresInDays = 7 } = {}) {
  const greeting = name ? `${name}, your` : "Your";
  const subject = "Your Jollimo club lead seat — set your password";
  const text = `${greeting} Jollimo club lead seat is ready.\n\nOpen this single-use link to choose your password:\n${claimUrl}\n\nThe link works once and expires in ${expiresInDays} days. After that, sign in with your email and the password you chose.\n\nIf you did not ask for a seat, you can ignore this email.`;
  const html = frame({
    heading: "Your seat is ready.",
    intro: `${name ? name + ", a" : "A"} club lead seat has been made for you on Jollimo. Open the link below once to choose your own password.`,
    actionLabel: "Set my password",
    actionUrl: claimUrl,
    expiry: `This link works once and expires in ${expiresInDays} days.`,
    outro: "If you did not ask for a seat, you can ignore this email.",
  });
  return { subject, text, html };
}

/** The single-use link that confirms a newly created reader's email address. */
export function verifyEmail({ verifyUrl, expiresInHours = 24 } = {}) {
  const subject = "Confirm your email for Jollimo";
  const text = `Welcome to Jollimo.\n\nOpen this single-use link to confirm your email address and finish setting up your account:\n${verifyUrl}\n\nThe link works once and expires in ${expiresInHours} hours. If you did not create an account, ignore this email — nothing will happen.`;
  const html = frame({
    heading: "Confirm your email.",
    intro: "Welcome to Jollimo. Open the link below once to confirm this address and finish setting up your account.",
    actionLabel: "Confirm my email",
    actionUrl: verifyUrl,
    expiry: `This link works once and expires in ${expiresInHours} hours.`,
    outro: "If you did not create an account, ignore this email — nothing will happen.",
  });
  return { subject, text, html };
}

/** A gentle reminder when someone tries to sign up with an address that already has an account. */
export function existingAccountEmail({ signInUrl, resetUrl } = {}) {
  const subject = "You already have a Jollimo account";
  const text = `Someone tried to create a Jollimo account with this email address. You already have one.\n\nSign in here:\n${signInUrl}\n\nForgotten your password? Choose a new one here:\n${resetUrl}\n\nIf this was not you, ignore this email — your account has not been changed.`;
  const html = frame({
    heading: "You already have an account.",
    intro: "Someone tried to create a Jollimo account with this email address. You already have one — sign in below.",
    actionLabel: "Sign in",
    actionUrl: signInUrl,
    expiry: "Forgotten your password? Use the link below to choose a new one.",
    outro: "If this was not you, ignore this email — your account has not been changed.",
    secondaryLabel: "Choose a new password",
    secondaryUrl: resetUrl,
  });
  return { subject, text, html };
}

/** The single-use link that resets a forgotten password, for readers and club leads alike. */
export function resetEmail({ resetUrl, expiresInMinutes = 60 } = {}) {
  const subject = "Reset your Jollimo password";
  const text = `We received a request to reset the password for your Jollimo account.\n\nOpen this single-use link to choose a new password:\n${resetUrl}\n\nThe link works once and expires in ${expiresInMinutes} minutes. If you did not ask for a reset, ignore this email — your password will not change.`;
  const html = frame({
    heading: "Reset your password.",
    intro: "We received a request to reset the password for your Jollimo account. Open the link below once to choose a new one.",
    actionLabel: "Choose a new password",
    actionUrl: resetUrl,
    expiry: `This link works once and expires in ${expiresInMinutes} minutes.`,
    outro: "If you did not ask for a reset, ignore this email — your password will not change.",
  });
  return { subject, text, html };
}
