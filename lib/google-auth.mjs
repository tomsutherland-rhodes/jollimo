// GOOGLE SIGN-IN — the standard OAuth 2.0 Authorization Code flow with PKCE.
//
// It is optional: when GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are missing the button is hidden and the
// email + password door carries on alone. Google is only ever a second way to prove control of an email
// address; it creates the same reader account the email door does.

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ENV_FILE = process.env.DOOR_ENV_FILE || "C:\\Users\\south\\.dsh\\secrets\\jollimo-retired.env";
const LOCAL_ENV_FILE = process.env.DOOR_LOCAL_ENV_FILE || join(dirname(fileURLToPath(import.meta.url)), "..", ".env.local");
const readEnv = (path) => {
  try {
    return readFileSync(path, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/);
  } catch {
    return [];
  }
};
const env = readEnv(ENV_FILE);
const localEnv = readEnv(LOCAL_ENV_FILE);
const fromLines = (lines, name) => (lines.find((line) => line.startsWith(`${name}=`)) || "").split("=").slice(1).join("=").trim();
const value = (name) => process.env[name] || fromLines(env, name) || fromLines(localEnv, name);

export const googleClientId = () => value("GOOGLE_CLIENT_ID");
export const googleConfigured = () => Boolean(googleClientId() && value("GOOGLE_CLIENT_SECRET"));
export const googleRedirectUri = (baseUrl) =>
  value("GOOGLE_REDIRECT_URI") || `${String(baseUrl || "https://jollimo.com").replace(/\/+$/, "")}/auth/google/callback`;

/** Build the redirect to Google plus the two secrets that must survive the round trip in a cookie. */
export function createGoogleAuth({ baseUrl } = {}) {
  const state = randomBytes(24).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const params = new URLSearchParams({
    client_id: googleClientId(),
    redirect_uri: googleRedirectUri(baseUrl),
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return { state, verifier, url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` };
}

export const googleStateValue = (state, verifier) => `${state}.${verifier}`;

const sameString = (a, b) => {
  const left = Buffer.from(String(a || ""));
  const right = Buffer.from(String(b || ""));
  return left.length === right.length && left.length > 0 && timingSafeEqual(left, right);
};

/** Return the PKCE verifier when the cookie's state matches the callback's state, else null. */
export function readGoogleState(cookieValue, state) {
  const raw = String(cookieValue || "");
  const split = raw.indexOf(".");
  if (split < 1) return null;
  const storedState = raw.slice(0, split);
  const verifier = raw.slice(split + 1);
  if (!verifier || !sameString(storedState, state)) return null;
  return verifier;
}

/** Trade the one-time code for a token, then ask Google who the verified account belongs to. */
export async function exchangeGoogleCode({ code, codeVerifier, baseUrl } = {}) {
  if (!googleConfigured()) return { ok: false, error: "Google sign-in is not configured." };
  if (!code || !codeVerifier) return { ok: false, error: "Google sign-in did not complete." };
  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: String(code),
        client_id: googleClientId(),
        client_secret: value("GOOGLE_CLIENT_SECRET"),
        redirect_uri: googleRedirectUri(baseUrl),
        grant_type: "authorization_code",
        code_verifier: String(codeVerifier),
      }).toString(),
      signal: AbortSignal.timeout(15000),
    });
    const tokenBody = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok || !tokenBody.access_token) {
      return { ok: false, error: tokenBody.error_description || "Google did not complete the sign-in." };
    }
    const userResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenBody.access_token}` },
      signal: AbortSignal.timeout(10000),
    });
    const user = await userResponse.json().catch(() => ({}));
    if (!userResponse.ok || !user.email || user.email_verified !== true) {
      return { ok: false, error: "Google did not return a verified email address." };
    }
    return {
      ok: true,
      profile: {
        email: String(user.email).trim().toLowerCase(),
        name: String(user.name || "").trim(),
        sub: String(user.sub || ""),
      },
    };
  } catch (error) {
    return { ok: false, error: error?.name === "TimeoutError" ? "Google timed out." : "Could not reach Google." };
  }
}
