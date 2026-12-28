import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// A fake database and fake providers: nothing here touches the real shelf, mail or Google.
process.env.DOOR_SECRET = "ci-test-secret";
process.env.DOOR_SEAL_SECRET = "ci-test-seal-secret";
process.env.DOOR_ENV_FILE = join(dirname(fileURLToPath(import.meta.url)), "no-such-env-file.env");
process.env.DOOR_LOCAL_ENV_FILE = join(dirname(fileURLToPath(import.meta.url)), "no-such-local-env-file.env");
process.env.SUPABASE_URL = "https://test.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "ci-test-service-key";
process.env.RESEND_API_KEY = "ci-test-resend-key";
process.env.RESEND_FROM = "Jollimo <hello@jollimo.com>";
process.env.GOOGLE_CLIENT_ID = "ci-google-client-id";
process.env.GOOGLE_CLIENT_SECRET = "ci-google-client-secret";
delete process.env.GOOGLE_REDIRECT_URI;

const { verifyEmail, existingAccountEmail, resetEmail } = await import("../lib/mailer.mjs");
const {
  signUpReader, verifyEmailToken, resendVerification, findOrCreateGoogleAccount,
  cleanEmail, emailLooksValid, needsEmailVerification, VERIFY_TOKEN_HOURS,
} = await import("../lib/email-accounts.mjs");
const {
  googleConfigured, googleRedirectUri, createGoogleAuth, googleStateValue, readGoogleState, exchangeGoogleCode,
} = await import("../lib/google-auth.mjs");
const { requestPasswordReset, findResetToken, consumeReset } = await import("../lib/password-reset.mjs");
const { frontView, profileView, privacyView } = await import("../lib/views.mjs");
const { checkInboxPage, verifyLandingPage, verifiedPage, joinClubPage } = await import("../lib/auth-views.mjs");
const { identifierFor, checkPassword, hashPassword } = await import("../lib/auth.mjs");
const { createSeat, claimSeat } = await import("../lib/stewards.mjs");
const store = await import("../lib/store.mjs");

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const realFetch = global.fetch;
const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
function useFetch(fn) {
  global.fetch = fn;
  return () => { global.fetch = realFetch; };
}
const parse = (opts) => (typeof opts?.body === "string" ? JSON.parse(opts.body) : undefined);
const future = new Date(Date.now() + 3600000).toISOString();
const past = new Date(Date.now() - 3600000).toISOString();

// ---------------------------------------------------------------- templates and views
test("verification email carries the single-use link, expiry and an ignore note", () => {
  const mail = verifyEmail({ verifyUrl: "https://jollimo.com/verify-email?token=abc", expiresInHours: 24 });
  assert.match(mail.subject, /confirm your email/i);
  assert.ok(mail.text.includes("https://jollimo.com/verify-email?token=abc"));
  assert.ok(mail.html.includes("https://jollimo.com/verify-email?token=abc"));
  assert.match(mail.text, /24 hours/);
  assert.match(mail.text, /single-use/i);
  assert.match(mail.text, /ignore this email/i);
});

test("existing-account email offers sign-in and a password reset", () => {
  const mail = existingAccountEmail({ signInUrl: "https://jollimo.com/login", resetUrl: "https://jollimo.com/forgot" });
  assert.match(mail.subject, /already have/i);
  assert.ok(mail.text.includes("https://jollimo.com/login"));
  assert.ok(mail.text.includes("https://jollimo.com/forgot"));
  assert.ok(mail.html.includes("https://jollimo.com/login"));
  assert.ok(mail.html.includes("https://jollimo.com/forgot"));
});

test("reset email no longer speaks only to club leads", () => {
  const mail = resetEmail({ resetUrl: "https://jollimo.com/reset?token=x", expiresInMinutes: 60 });
  assert.match(mail.text, /your Jollimo account/i);
  assert.doesNotMatch(mail.text, /club lead account/i);
});

test("front door shows email sign-in, Google button and links to signup, reset and the legacy code door", () => {
  const html = frontView(undefined, { insecure: false, google: true });
  assert.match(html, /action="\/login"/);
  assert.match(html, /name="email"/);
  assert.match(html, /href="\/auth\/google"/);
  assert.match(html, /Continue with Google/);
  assert.match(html, /href="\/forgot"/);
  assert.match(html, /href="\/signup"/);
  assert.match(html, /href="\/login\?mode=code"/);
});

test("Google button is hidden when Google is not configured", () => {
  const html = frontView(undefined, { insecure: false, google: false });
  assert.doesNotMatch(html, /Continue with Google/);
  assert.doesNotMatch(html, /href="\/auth\/google"/);
});

test("signup view posts to /signup, collects consent and explains the confirmation email", () => {
  const html = frontView(undefined, { insecure: false, mode: "signup", google: true });
  assert.match(html, /action="\/signup"/);
  assert.match(html, /name="password2"/);
  assert.match(html, /name="consent"/);
  assert.match(html, /Continue with Google/);
  assert.match(html, /confirm your address/i);
});

test("verification and joining pages are complete and escape addresses", () => {
  const inbox = checkInboxPage({ email: "<script>alert(1)</script>@example.com" });
  assert.ok(!inbox.includes("<script>alert(1)</script>"));
  assert.match(inbox, /Send a new link/);
  assert.match(inbox, /href="\/login"/);
  const landing = verifyLandingPage({ error: "That link expired." });
  assert.match(landing, /That link expired/);
  assert.match(landing, /action="\/verify-email"/);
  assert.match(verifiedPage(), /Email confirmed/);
  const club = joinClubPage({ error: "That club code did not match a club." });
  assert.match(club, /action="\/class-join"/);
  assert.match(club, /name="classCode"/);
  assert.match(club, /That club code did not match/);
});

test("profile does not show an empty code label for an email-only reader", () => {
  const html = profileView([], "", [], "Quiet Heron", "");
  assert.doesNotMatch(html, /· code/);
});

test("privacy note discloses the reader email and no longer claims no email is stored", () => {
  const html = privacyView();
  assert.match(html, /Your email address/);
  assert.match(html, /reset a forgotten password/);
  assert.match(html, /Accounts made with an email address would show that address/);
  assert.doesNotMatch(html, /No name, no email, no number from school/);
});

// ---------------------------------------------------------------- email validation
test("email validation trims, lowercases and accepts normal addresses", () => {
  assert.equal(cleanEmail("  Reader@Example.COM "), "reader@example.com");
  assert.equal(emailLooksValid(" Reader@Example.com "), true);
  assert.equal(emailLooksValid("not-an-email"), false);
  assert.equal(emailLooksValid("missing@dot"), false);
  assert.equal(emailLooksValid("a@b.co"), true);
  assert.equal(needsEmailVerification({ email: "a@b.co", email_verified_at: null }), true);
  assert.equal(needsEmailVerification({ email: "a@b.co", email_verified_at: future }), false);
  assert.equal(needsEmailVerification({ email: null }), false);
});

// ---------------------------------------------------------------- email signup
function signupFetch({ existing = null, banned = false, mailOk = true, captured }) {
  return async (url, opts = {}) => {
    const u = String(url);
    const method = opts.method || "GET";
    captured?.push({ u, method, body: parse(opts) });
    if (u.includes("api.resend.com")) return mailOk ? json(200, { id: "email-1" }) : json(422, { message: "The mail service refused the message." });
    if (u.includes("/bans?")) return json(200, banned ? [{ id: "ban-1", identifier: identifierFor(cleanEmail("reader@example.com")) }] : []);
    if (u.includes("/accounts?identifier=")) return json(200, existing ? [existing] : []);
    if (u.includes("/accounts?select=pen_name")) return json(200, []);
    if (u.endsWith("/rest/v1/accounts") && method === "POST") return json(201, [{ id: "acct-new", ...parse(opts) }]);
    if (u.includes("/seat_tokens?") && method === "DELETE") return json(200, []);
    if (u.includes("/seat_tokens") && method === "POST") return json(201, {});
    throw new Error("unexpected " + method + " " + u);
  };
}

test("signUpReader creates an unverified reader with an email, hashed password, and emails a confirmation link", async () => {
  const captured = [];
  const restore = useFetch(signupFetch({ captured }));
  try {
    const result = await signUpReader({ email: " Reader@Example.com ", password: "a-good-password", baseUrl: "https://jollimo.com" });
    assert.equal(result.ok, true);
    assert.equal(result.kind, "new");
    assert.equal(result.emailed, true);
    const created = captured.find((call) => call.u.endsWith("/rest/v1/accounts") && call.method === "POST").body;
    assert.equal(created.role, "pupil");
    assert.equal(created.email, "reader@example.com");
    assert.equal(created.provenance, "open");
    assert.equal(created.outside_consent_by, "self");
    assert.equal(created.identifier, identifierFor("reader@example.com"));
    assert.match(created.password_hash, /^\$argon2/);
    assert.equal(created.email_verified_at, undefined);
    const tokenWrite = captured.find((call) => call.u.includes("/seat_tokens") && call.method === "POST").body;
    assert.equal(tokenWrite.kind, "email-verify");
    assert.equal(tokenWrite.token_hash.length, 64);
    assert.equal(tokenWrite.pending_password_hash, created.password_hash);
    assert.ok(!tokenWrite.token_hash.includes("verify-email"));
    const mail = captured.find((call) => call.u.includes("api.resend.com")).body;
    assert.deepEqual(mail.to, ["reader@example.com"]);
    assert.match(mail.subject, /Confirm your email/);
    assert.match(mail.text, /https:\/\/jollimo.com\/verify-email\?token=/);
  } finally {
    restore();
  }
});

test("signUpReader will not create a second account for an existing verified reader; it emails sign-in help instead", async () => {
  const existing = { id: "acct-old", role: "pupil", provenance: "open", active: true, password_hash: "$argon2id$x", email: "reader@example.com", email_verified_at: future };
  const captured = [];
  const restore = useFetch(async (url, opts = {}) => {
    const u = String(url);
    const method = opts.method || "GET";
    captured.push({ u, method, body: parse(opts) });
    if (u.includes("api.resend.com")) return json(200, { id: "email-2" });
    if (u.includes("/bans?")) return json(200, []);
    if (u.includes("/accounts?identifier=")) return json(200, [existing]);
    throw new Error("unexpected " + (opts.method || "GET") + " " + u);
  });
  try {
    const result = await signUpReader({ email: "reader@example.com", password: "a-new-password", baseUrl: "https://jollimo.com" });
    assert.equal(result.ok, true);
    assert.equal(result.kind, "existing");
    assert.equal(captured.some((call) => call.u.includes("/accounts") && call.method === "POST"), false);
    assert.equal(captured.some((call) => call.u.includes("/accounts?id=") && call.method === "PATCH"), false);
    assert.equal(captured.some((call) => call.u.includes("/seat_tokens")), false);
    const mail = captured.find((call) => call.u.includes("api.resend.com")).body;
    assert.match(mail.subject, /already have/i);
    assert.ok(mail.text.includes("https://jollimo.com/login"));
    assert.ok(mail.text.includes("https://jollimo.com/forgot"));
  } finally {
    restore();
  }
});

test("signUpReader does not PATCH an existing unverified account; it carries the new password on the new link", async () => {
  const oldHash = await hashPassword("the-old-password");
  const existing = { id: "acct-half", role: "pupil", provenance: "open", active: true, password_hash: oldHash, email: "half@example.com", email_verified_at: null };
  const captured = [];
  const restore = useFetch(async (url, opts = {}) => {
    const u = String(url);
    const method = opts.method || "GET";
    captured.push({ u, method, body: parse(opts) });
    if (u.includes("api.resend.com")) return json(200, { id: "email-3" });
    if (u.includes("/bans?")) return json(200, []);
    if (u.includes("/accounts?identifier=")) return json(200, [existing]);
    if (u.includes("/seat_tokens") && method === "POST") return json(201, {});
    throw new Error("unexpected " + method + " " + u);
  });
  try {
    const result = await signUpReader({ email: "half@example.com", password: "a-brand-new-password", baseUrl: "https://jollimo.com" });
    assert.equal(result.ok, true);
    assert.equal(result.kind, "unverified");
    assert.equal(result.emailed, true);
    assert.equal(captured.some((call) => call.u.endsWith("/rest/v1/accounts") && call.method === "POST"), false);
    assert.equal(captured.some((call) => call.u.includes("/accounts?id=") && call.method === "PATCH"), false);
    const tokenWrite = captured.find((call) => call.u.includes("/seat_tokens") && call.method === "POST");
    assert.ok(tokenWrite.body.pending_password_hash);
    assert.equal(await checkPassword("a-brand-new-password", tokenWrite.body.pending_password_hash), true);
    assert.equal(await checkPassword("the-old-password", tokenWrite.body.pending_password_hash), false);
    const mail = captured.find((call) => call.u.includes("api.resend.com")).body;
    assert.match(mail.subject, /Confirm your email/);
  } finally {
    restore();
  }
});

test("a raced signup is treated as an existing account and still sends the right email", async () => {
  const existing = { id: "acct-raced", role: "pupil", provenance: "open", active: true, password_hash: "hash", email: "raced@example.com", email_verified_at: future };
  let lookups = 0;
  const sent = [];
  const restore = useFetch(async (url, opts = {}) => {
    const u = String(url);
    const method = opts.method || "GET";
    if (u.includes("/bans?")) return json(200, []);
    if (u.includes("/accounts?select=pen_name")) return json(200, []);
    if (u.includes("/accounts?identifier=")) {
      lookups += 1;
      return json(200, lookups === 1 ? [] : [existing]);
    }
    if (u.endsWith("/rest/v1/accounts") && method === "POST") return json(409, { message: "duplicate key value violates unique constraint" });
    if (u.includes("api.resend.com")) { sent.push(JSON.parse(opts.body)); return json(200, { id: "email-raced" }); }
    throw new Error("unexpected " + method + " " + u);
  });
  try {
    const result = await signUpReader({ email: "raced@example.com", password: "a-good-password", baseUrl: "https://jollimo.com" });
    assert.equal(result.ok, true);
    assert.equal(result.kind, "existing");
    assert.equal(result.emailed, true);
    assert.equal(sent.length, 1);
    assert.match(sent[0].subject, /already have/i);
  } finally {
    restore();
  }
});

test("signUpReader refuses a banned address without creating an account or sending mail", async () => {
  const captured = [];
  const restore = useFetch(signupFetch({ banned: true, captured }));
  try {
    const result = await signUpReader({ email: "reader@example.com", password: "a-good-password", baseUrl: "https://jollimo.com" });
    assert.equal(result.ok, true);
    assert.equal(result.kind, "blocked");
    assert.equal(captured.some((call) => call.u.endsWith("/rest/v1/accounts") && call.method === "POST"), false);
    assert.equal(captured.some((call) => call.u.includes("api.resend.com")), false);
  } finally {
    restore();
  }
});

test("signUpReader validates locally without touching the database", async () => {
  let calls = 0;
  const restore = useFetch(async () => { calls += 1; return json(200, []); });
  try {
    assert.equal((await signUpReader({ email: "nope", password: "a-good-password" })).ok, false);
    assert.equal((await signUpReader({ email: "a@b.co", password: "short" })).ok, false);
    assert.equal(calls, 0);
  } finally {
    restore();
  }
});

test("a failed confirmation send still leaves the account created and reports it honestly", async () => {
  const captured = [];
  const restore = useFetch(signupFetch({ mailOk: false, captured }));
  try {
    const result = await signUpReader({ email: "reader@example.com", password: "a-good-password", baseUrl: "https://jollimo.com" });
    assert.equal(result.ok, true);
    assert.equal(result.kind, "new");
    assert.equal(result.emailed, false);
    assert.match(result.emailError, /refused/i);
    assert.ok(captured.some((call) => call.u.endsWith("/rest/v1/accounts") && call.method === "POST"));
  } finally {
    restore();
  }
});

// ---------------------------------------------------------------- email verification
function tokenFetch({ row, account, extra = () => {} }) {
  return async (url, opts = {}) => {
    const u = String(url);
    const method = opts.method || "GET";
    if (u.includes("/seat_tokens?token_hash=")) return json(200, row ? [row] : []);
    if (u.includes("/accounts?id=") && method === "GET") return json(200, account ? [account] : []);
    if (u.includes("/accounts?id=") && method === "PATCH") return json(200, {});
    if (u.includes("/seat_tokens?id=") && method === "PATCH") return json(200, {});
    if (u.includes("/seat_tokens?") && method === "DELETE") return json(200, []);
    return extra(url, opts);
  };
}

const verifyRow = { id: "tok-verify", account_id: "acct-reader", kind: "email-verify", token_hash: "h", expires_at: future, used_at: null };
const readerAccount = { id: "acct-reader", role: "pupil", provenance: "open", active: true, email: "reader@example.com", email_verified_at: null, password_hash: "$argon2id$x" };

test("verifyEmailToken verifies the address and burns the token", async () => {
  const calls = [];
  const base = tokenFetch({ row: verifyRow, account: readerAccount });
  const restore = useFetch(async (url, opts = {}) => { calls.push({ u: String(url), m: opts.method || "GET", body: parse(opts) }); return base(url, opts); });
  try {
    const result = await verifyEmailToken("plain-token");
    assert.equal(result.ok, true);
    assert.ok(result.account.email_verified_at);
    const accountPatch = calls.find((call) => call.u.includes("/accounts?id=") && call.m === "PATCH");
    assert.ok(accountPatch.body.email_verified_at);
    const tokenPatch = calls.find((call) => call.u.includes("/seat_tokens?id=") && call.m === "PATCH");
    assert.ok(tokenPatch.body.used_at);
    assert.equal(calls.some((call) => call.u.includes("/seat_tokens?account_id=") && call.m === "DELETE"), true);
  } finally {
    restore();
  }
});

test("verifyEmailToken sets the password chosen on the signup that owns the clicked link", async () => {
  const pending = await hashPassword("password-from-this-signup");
  const calls = [];
  const base = tokenFetch({ row: { ...verifyRow, pending_password_hash: pending }, account: readerAccount });
  const restore = useFetch(async (url, opts = {}) => { calls.push({ u: String(url), m: opts.method || "GET", body: parse(opts) }); return base(url, opts); });
  try {
    const result = await verifyEmailToken("plain-token");
    assert.equal(result.ok, true);
    const accountPatch = calls.find((call) => call.u.includes("/accounts?id=") && call.m === "PATCH");
    assert.equal(accountPatch.body.password_hash, pending);
    assert.equal(result.account.password_hash, pending);
    assert.equal(await checkPassword("password-from-this-signup", result.account.password_hash), true);
  } finally {
    restore();
  }
});

test("verifyEmailToken refuses foreign kinds, expiry, inactive, non-reader and already-verified accounts", async () => {
  const pending = await hashPassword("attacker-password");
  const cases = [
    { row: { ...verifyRow, kind: "password-reset" }, account: readerAccount },
    { row: { ...verifyRow, kind: "email-verify", expires_at: past }, account: readerAccount },
    { row: verifyRow, account: { ...readerAccount, active: false } },
    { row: verifyRow, account: { ...readerAccount, email: null } },
    // A promoted/unconfirmed club-lead seat is not an open reader account.
    { row: { ...verifyRow, pending_password_hash: pending }, account: { ...readerAccount, role: "teacher", provenance: "steward" } },
    // A pending password must never be applied to an account that is already verified.
    { row: { ...verifyRow, pending_password_hash: pending }, account: { ...readerAccount, email_verified_at: future } },
  ];
  for (const { row, account } of cases) {
    let writes = 0;
    const base = tokenFetch({ row, account });
    const restore = useFetch(async (url, opts = {}) => {
      if ((opts.method || "GET") !== "GET") writes += 1;
      return base(url, opts);
    });
    try {
      const result = await verifyEmailToken("some-token");
      assert.equal(result.ok, false);
      assert.equal(writes, 0);
    } finally {
      restore();
    }
  }
  assert.equal((await verifyEmailToken("")).ok, false);
});

test("resendVerification is uniform, and only sends for an unverified active email account", async () => {
  const latestPending = await hashPassword("password-from-the-latest-link");
  const calls = [];
  const restore = useFetch(async (url, opts = {}) => {
    const u = String(url);
    const method = opts.method || "GET";
    calls.push({ u, method, body: parse(opts) });
    if (u.includes("api.resend.com")) return json(200, { id: "email-4" });
    if (u.includes("/accounts?identifier=")) return json(200, [readerAccount]);
    if (u.includes("/seat_tokens?account_id=") && method === "GET") return json(200, [{ id: "latest", pending_password_hash: latestPending, created_at: future }]);
    if (u.includes("/seat_tokens") && method === "POST") return json(201, {});
    throw new Error("unexpected " + method + " " + u);
  });
  try {
    const sent = await resendVerification({ email: "reader@example.com", baseUrl: "https://jollimo.com" });
    assert.equal(sent.accountFound, true);
    assert.equal(sent.emailed, true);
    const tokenWrite = calls.find((call) => call.u.includes("/seat_tokens") && call.method === "POST");
    assert.ok(tokenWrite);
    assert.equal(tokenWrite.body.pending_password_hash, latestPending);
    calls.length = 0;
    const restoreVerified = useFetch(async (url, opts = {}) => {
      const u = String(url);
      if (u.includes("/accounts?identifier=")) return json(200, [{ ...readerAccount, email_verified_at: future }]);
      throw new Error("unexpected " + (opts.method || "GET") + " " + u);
    });
    const quiet = await resendVerification({ email: "reader@example.com", baseUrl: "https://jollimo.com" });
    restoreVerified();
    assert.equal(quiet.ok, true);
    assert.equal(quiet.emailed, false);
  } finally {
    restore();
  }
});

// ---------------------------------------------------------------- Google accounts
test("Google creates a verified reader account without ever leaving a locked password", async () => {
  const captured = [];
  const restore = useFetch(async (url, opts = {}) => {
    const u = String(url);
    const method = opts.method || "GET";
    captured.push({ u, method, body: parse(opts) });
    if (u.includes("/bans?")) return json(200, []);
    if (u.includes("/accounts?identifier=")) return json(200, []);
    if (u.includes("/accounts?select=pen_name")) return json(200, []);
    if (u.endsWith("/rest/v1/accounts") && method === "POST") return json(201, [{ id: "acct-g", ...parse(opts) }]);
    throw new Error("unexpected " + method + " " + u);
  });
  try {
    const result = await findOrCreateGoogleAccount({ email: "Reader@Example.com", name: "Reader" });
    assert.equal(result.ok, true);
    assert.equal(result.created, true);
    const created = captured.find((call) => call.u.endsWith("/rest/v1/accounts") && call.method === "POST").body;
    assert.equal(created.role, "pupil");
    assert.equal(created.email, "reader@example.com");
    assert.ok(created.email_verified_at);
    assert.equal(created.provenance, "open");
    assert.match(created.password_hash, /^\$argon2/);
    assert.ok(!String(created.password_hash).startsWith("locked:"));
  } finally {
    restore();
  }
});

test("Google link to an unconfirmed reader invalidates the old password and burns outstanding confirmation links", async () => {
  const oldHash = await hashPassword("attacker-password");
  const existing = { id: "acct-half", role: "pupil", active: true, email: "half@example.com", email_verified_at: null, password_hash: oldHash, provenance: "open" };
  const patches = [];
  const deletes = [];
  const restore = useFetch(async (url, opts = {}) => {
    const u = String(url);
    const method = opts.method || "GET";
    if (u.includes("/bans?")) return json(200, []);
    if (u.includes("/accounts?identifier=")) return json(200, [existing]);
    if (u.includes("/accounts?id=") && method === "PATCH") { patches.push(parse(opts)); return json(200, {}); }
    if (u.includes("/seat_tokens?") && method === "DELETE") { deletes.push(u); return json(200, []); }
    throw new Error("unexpected " + method + " " + u);
  });
  try {
    const result = await findOrCreateGoogleAccount({ email: "half@example.com", name: "Half" });
    assert.equal(result.ok, true);
    assert.equal(result.created, false);
    assert.equal(patches.length, 1);
    assert.ok(patches[0].email_verified_at);
    assert.ok(patches[0].password_hash);
    assert.notEqual(patches[0].password_hash, oldHash);
    assert.equal(await checkPassword("attacker-password", patches[0].password_hash), false);
    assert.equal(await checkPassword("attacker-password", result.account.password_hash), false);
    assert.equal(deletes.length, 1);
    assert.match(deletes[0], /kind=eq\.email-verify/);
  } finally {
    restore();
  }
});

test("Google link preserves a legacy unclaimed seat's locked password and leaves verified accounts untouched", async () => {
  const legacy = { id: "acct-legacy", role: "teacher", active: true, provenance: "steward", email: null, email_verified_at: null, password_hash: store.LOCKED };
  let patches = [];
  let deletes = 0;
  let restore = useFetch(async (url, opts = {}) => {
    const u = String(url);
    const method = opts.method || "GET";
    if (u.includes("/bans?")) return json(200, []);
    if (u.includes("/accounts?identifier=")) return json(200, [legacy]);
    if (u.includes("/accounts?id=") && method === "PATCH") { patches.push(parse(opts)); return json(200, {}); }
    if (u.includes("/seat_tokens?") && method === "DELETE") { deletes += 1; return json(200, []); }
    throw new Error("unexpected " + method + " " + u);
  });
  try {
    const result = await findOrCreateGoogleAccount({ email: "half@example.com", name: "Half" });
    assert.equal(result.ok, true);
    assert.equal(result.created, false);
    assert.equal(patches.length, 1);
    assert.equal(patches[0].email, "half@example.com");
    assert.ok(patches[0].email_verified_at);
    assert.equal(patches[0].password_hash, undefined);
    assert.equal(result.account.password_hash, store.LOCKED);
    assert.equal(deletes, 0);
  } finally {
    restore();
  }

  const verified = { id: "acct-verified", role: "pupil", active: true, email: "verified@example.com", email_verified_at: future, password_hash: "$argon2id$keep" };
  patches = [];
  deletes = 0;
  restore = useFetch(async (url, opts = {}) => {
    const u = String(url);
    const method = opts.method || "GET";
    if (u.includes("/bans?")) return json(200, []);
    if (u.includes("/accounts?identifier=")) return json(200, [verified]);
    if (u.includes("/accounts?id=") && method === "PATCH") { patches.push(parse(opts)); return json(200, {}); }
    if (u.includes("/seat_tokens?") && method === "DELETE") { deletes += 1; return json(200, []); }
    throw new Error("unexpected " + method + " " + u);
  });
  try {
    const result = await findOrCreateGoogleAccount({ email: "verified@example.com", name: "V" });
    assert.equal(result.ok, true);
    assert.equal(patches.length, 0);
    assert.equal(deletes, 0);
    assert.equal(result.account.password_hash, "$argon2id$keep");
  } finally {
    restore();
  }
});

test("Google refuses an inactive or banned account and an unverified Google address", async () => {
  for (const existing of [{ id: "x", role: "pupil", active: false, email: "x@example.com" }, { id: "y", role: "pupil", active: true, banned_at: past, email: "y@example.com" }]) {
    const restore = useFetch(async (url) => {
      const u = String(url);
      if (u.includes("/bans?")) return json(200, []);
      if (u.includes("/accounts?identifier=")) return json(200, [existing]);
      throw new Error("unexpected " + u);
    });
    try {
      const result = await findOrCreateGoogleAccount({ email: existing.email, name: "X" });
      assert.equal(result.ok, false);
    } finally {
      restore();
    }
  }
  assert.equal((await findOrCreateGoogleAccount({ email: "not-an-email" })).ok, false);
});

// ---------------------------------------------------------------- Google OAuth helpers
test("createGoogleAuth builds a PKCE authorization request and the state round-trips", () => {
  const auth = createGoogleAuth({ baseUrl: "https://jollimo.com" });
  const url = new URL(auth.url);
  assert.equal(url.origin + url.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(url.searchParams.get("client_id"), "ci-google-client-id");
  assert.equal(url.searchParams.get("redirect_uri"), "https://jollimo.com/auth/google/callback");
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.get("scope"), "openid email profile");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("state"), auth.state);
  assert.ok(url.searchParams.get("code_challenge"));
  const cookie = googleStateValue(auth.state, auth.verifier);
  assert.equal(readGoogleState(cookie, auth.state), auth.verifier);
  assert.equal(readGoogleState(cookie, "wrong-state"), null);
  assert.equal(readGoogleState("nonsense", auth.state), null);
  assert.equal(googleConfigured(), true);
  assert.equal(googleRedirectUri("https://jollimo.com"), "https://jollimo.com/auth/google/callback");
});

test("exchangeGoogleCode sends the PKCE verifier, asks Google who it is, and requires a verified email", async () => {
  let tokenRequest;
  const restore = useFetch(async (url, opts = {}) => {
    const u = String(url);
    if (u === "https://oauth2.googleapis.com/token") {
      tokenRequest = new URLSearchParams(opts.body);
      return json(200, { access_token: "google-access-token" });
    }
    if (u === "https://openidconnect.googleapis.com/v1/userinfo") {
      assert.equal(opts.headers.Authorization, "Bearer google-access-token");
      return json(200, { email: "Reader@Example.com", email_verified: true, name: "Quiet Reader", sub: "123" });
    }
    throw new Error("unexpected " + u);
  });
  try {
    const result = await exchangeGoogleCode({ code: "code-1", codeVerifier: "verifier-1", baseUrl: "https://jollimo.com" });
    assert.equal(result.ok, true);
    assert.equal(result.profile.email, "reader@example.com");
    assert.equal(tokenRequest.get("code"), "code-1");
    assert.equal(tokenRequest.get("code_verifier"), "verifier-1");
    assert.equal(tokenRequest.get("client_secret"), "ci-google-client-secret");
    assert.equal(tokenRequest.get("redirect_uri"), "https://jollimo.com/auth/google/callback");
    assert.equal(tokenRequest.get("grant_type"), "authorization_code");
  } finally {
    restore();
  }
  const restore2 = useFetch(async (url) => {
    const u = String(url);
    if (u === "https://oauth2.googleapis.com/token") return json(200, { access_token: "google-access-token" });
    if (u === "https://openidconnect.googleapis.com/v1/userinfo") return json(200, { email: "unverified@example.com", email_verified: false });
    throw new Error("unexpected " + u);
  });
  try {
    const result = await exchangeGoogleCode({ code: "code-2", codeVerifier: "v", baseUrl: "https://jollimo.com" });
    assert.equal(result.ok, false);
    assert.match(result.error, /verified email/i);
  } finally {
    restore2();
  }
});

test("Google is optional: without credentials it reports unconfigured and hides the redirect", async () => {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  try {
    assert.equal(googleConfigured(), false);
    const result = await exchangeGoogleCode({ code: "x", codeVerifier: "y" });
    assert.equal(result.ok, false);
    assert.match(result.error, /not configured/i);
  } finally {
    process.env.GOOGLE_CLIENT_ID = id;
    process.env.GOOGLE_CLIENT_SECRET = secret;
  }
});

// ---------------------------------------------------------------- reader password reset
test("a reader with a verified email can request and complete a password reset", async () => {
  const pupil = { id: "pupil-1", role: "pupil", active: true, email: "reader@example.com", email_verified_at: future, password_hash: "$argon2id$x" };
  const reads = [];
  const restore = useFetch(async (url, opts = {}) => {
    const u = String(url);
    const method = opts.method || "GET";
    reads.push({ u, method, body: parse(opts) });
    if (u.includes("api.resend.com")) return json(200, { id: "email-5" });
    if (u.includes("/accounts?identifier=")) return json(200, [pupil]);
    if (u.includes("/seat_tokens") && method === "POST") return json(201, {});
    if (u.includes("/seat_tokens?token_hash=")) return json(200, [{ id: "reset-1", account_id: "pupil-1", kind: "password-reset", expires_at: future, used_at: null }]);
    if (u.includes("/accounts?id=") && method === "GET") return json(200, [pupil]);
    if (u.includes("/accounts?id=") && method === "PATCH") return json(200, {});
    if (u.includes("/seat_tokens?id=") && method === "PATCH") return json(200, {});
    if ((u.includes("/sessions?") || u.includes("/devices?")) && method === "DELETE") return json(200, []);
    throw new Error("unexpected " + method + " " + u);
  });
  try {
    const requested = await requestPasswordReset({ email: "Reader@Example.com", baseUrl: "https://jollimo.com" });
    assert.equal(requested.accountFound, true);
    assert.equal(requested.emailed, true);
    const tokenWrite = reads.find((call) => call.u.includes("/seat_tokens") && call.method === "POST");
    assert.equal(tokenWrite.body.kind, "password-reset");
    const mail = reads.find((call) => call.u.includes("api.resend.com")).body;
    assert.match(mail.subject, /Reset your Jollimo password/);
    const found = await findResetToken("reset-token");
    assert.ok(found);
    assert.equal(found.account.id, "pupil-1");
    const done = await consumeReset("reset-token", "another-good-password");
    assert.equal(done.ok, true);
    assert.ok(reads.some((call) => call.u.includes("/sessions?") && call.method === "DELETE"));
    assert.ok(reads.some((call) => call.u.includes("/devices?") && call.method === "DELETE"));
  } finally {
    restore();
  }
});

test("a verification link can never be spent as a password reset link", async () => {
  const pupil = { id: "pupil-1", role: "pupil", active: true, email: "reader@example.com", email_verified_at: future, password_hash: "$argon2id$x" };
  const restore = useFetch(tokenFetch({ row: { ...verifyRow, account_id: "pupil-1" }, account: pupil }));
  try {
    assert.equal(await findResetToken("plain-token"), null);
  } finally {
    restore();
  }
});

// ---------------------------------------------------------------- club-lead promotion
test("operator can make an existing verified reader a club lead without a new account or claim link", async () => {
  const existing = { id: "reader-1", role: "pupil", active: true, email: "lead@example.com", email_verified_at: future, provenance: "open", pen_name: "Quiet Heron", password_hash: "$argon2id$keep" };
  const captured = [];
  const restore = useFetch(async (url, opts = {}) => {
    const u = String(url);
    const method = opts.method || "GET";
    captured.push({ u, method, body: parse(opts) });
    if (u.includes("/bans?")) return json(200, []);
    if (u.includes("/accounts?identifier=")) return json(200, [existing]);
    if (u.includes("/accounts?id=") && method === "PATCH") return json(200, {});
    if (u.includes("/seat_tokens?") && method === "DELETE") return json(200, []);
    throw new Error("unexpected " + method + " " + u);
  });
  try {
    const result = await createSeat({ email: "lead@example.com", name: "Thomas" });
    assert.equal(result.ok, true);
    assert.equal(result.promoted, true);
    assert.equal(result.claimUrl, null);
    assert.equal(result.emailed, false);
    const patch = captured.find((call) => call.u.includes("/accounts?id=") && call.method === "PATCH");
    assert.equal(patch.body.role, "teacher");
    assert.equal(patch.body.provenance, "steward");
    assert.equal(patch.body.pen_name, "Thomas");
    assert.equal(patch.body.password_hash, undefined);
    assert.equal(captured.some((call) => call.u.endsWith("/rest/v1/accounts") && call.method === "POST"), false);
    assert.equal(captured.some((call) => call.u.includes("/seat_tokens") && call.method === "POST"), false);
    assert.equal(captured.some((call) => call.u.includes("api.resend.com")), false);
  } finally {
    restore();
  }
});

test("promoting an existing unverified reader locks the account and sends a fresh claim link", async () => {
  const oldHash = await hashPassword("old-reader-password");
  const existing = { id: "reader-2", role: "pupil", active: true, email: "half@example.com", email_verified_at: null, provenance: "open", pen_name: "Quiet Heron", password_hash: oldHash };
  const captured = [];
  const restore = useFetch(async (url, opts = {}) => {
    const u = String(url);
    const method = opts.method || "GET";
    captured.push({ u, method, body: parse(opts) });
    if (u.includes("/bans?")) return json(200, []);
    if (u.includes("/accounts?identifier=")) return json(200, [existing]);
    if (u.includes("/accounts?id=") && method === "PATCH") return json(200, {});
    if (u.includes("/seat_tokens?") && method === "DELETE") return json(200, []);
    if (u.includes("/seat_tokens") && method === "POST") return json(201, {});
    if (u.includes("api.resend.com")) return json(200, { id: "claim-mail" });
    throw new Error("unexpected " + method + " " + u);
  });
  try {
    const result = await createSeat({ email: "half@example.com", name: "Thomas" });
    assert.equal(result.ok, true);
    assert.equal(result.promoted, true);
    assert.ok(result.claimUrl.startsWith("https://jollimo.com/claim?token="));
    assert.equal(result.emailed, true);
    assert.equal(captured.some((call) => call.u.endsWith("/rest/v1/accounts") && call.method === "POST"), false);
    const patch = captured.find((call) => call.u.includes("/accounts?id=") && call.method === "PATCH");
    assert.equal(patch.body.role, "teacher");
    assert.equal(patch.body.provenance, "steward");
    assert.equal(patch.body.password_hash, store.LOCKED);
    const verifyCleanup = captured.find((call) => call.u.includes("/seat_tokens?") && call.method === "DELETE");
    assert.match(verifyCleanup.u, /kind=eq\.email-verify/);
    const tokenWrite = captured.find((call) => call.u.includes("/seat_tokens") && call.method === "POST");
    assert.equal(tokenWrite.body.kind, "seat-claim");
    const mail = captured.find((call) => call.u.includes("api.resend.com")).body;
    assert.deepEqual(mail.to, ["half@example.com"]);
    assert.match(mail.text, /\/claim\?token=/);
  } finally {
    restore();
  }
});

test("reader signup cannot touch a promoted unconfirmed club-lead seat or kill its claim link", async () => {
  let account = { id: "reader-promo", role: "pupil", provenance: "open", active: true, email: "teacher@example.com", email_verified_at: null, pen_name: "Quiet Heron", password_hash: await hashPassword("reader-password") };
  const tokenWrites = [];
  const patchCalls = [];
  const mailCalls = [];
  const restore = useFetch(async (url, opts = {}) => {
    const u = String(url);
    const method = opts.method || "GET";
    if (u.includes("/bans?")) return json(200, []);
    if (u.includes("/accounts?identifier=")) return json(200, [account]);
    if (u.includes("/accounts?select=pen_name")) return json(200, []);
    if (u.includes("/accounts?id=") && method === "PATCH") {
      const body = parse(opts);
      patchCalls.push(body);
      account = { ...account, ...body };
      return json(200, {});
    }
    if (u.includes("/seat_tokens?") && method === "DELETE") return json(200, []);
    if (u.includes("/seat_tokens") && method === "POST") { tokenWrites.push(parse(opts)); return json(201, {}); }
    if (u.includes("api.resend.com")) { mailCalls.push(JSON.parse(opts.body)); return json(200, { id: "mail-promo" }); }
    throw new Error("unexpected " + method + " " + u);
  });
  try {
    const promoted = await createSeat({ email: "teacher@example.com", name: "Teacher Name" });
    assert.equal(promoted.ok, true);
    assert.ok(promoted.claimUrl);
    assert.equal(account.role, "teacher");
    assert.equal(account.provenance, "steward");
    assert.equal(account.password_hash, store.LOCKED);
    assert.equal(tokenWrites.length, 1);
    assert.equal(tokenWrites[0].kind, "seat-claim");
    const patchesAfterPromotion = patchCalls.length;
    const mailsAfterPromotion = mailCalls.length;

    const attempt = await signUpReader({ email: "teacher@example.com", password: "attacker-password", baseUrl: "https://jollimo.com" });
    assert.equal(attempt.ok, true);
    assert.equal(attempt.kind, "blocked");
    assert.equal(attempt.emailed, false);
    assert.equal(account.role, "teacher");
    assert.equal(account.password_hash, store.LOCKED);
    assert.equal(patchCalls.length, patchesAfterPromotion, "reader signup must not PATCH the seat");
    assert.equal(tokenWrites.length, 1, "reader signup must not issue an email-verify token");
    assert.equal(mailCalls.length, mailsAfterPromotion, "reader signup must not send mail for a seat");
    assert.equal(store.isClaimed(account), false);
  } finally {
    restore();
  }
});

test("reader signup never mutates an existing teacher account; a claimed owner gets the uniform inbox page and sign-in help", async () => {
  const teacher = { id: "acct-teacher", role: "teacher", provenance: "steward", active: true, email: "teacher2@example.com", email_verified_at: future, pen_name: "Teacher", password_hash: "$argon2id$keep" };
  const calls = [];
  const mails = [];
  const restore = useFetch(async (url, opts = {}) => {
    const u = String(url);
    const method = opts.method || "GET";
    calls.push({ u, method, body: parse(opts) });
    if (u.includes("/bans?")) return json(200, []);
    if (u.includes("/accounts?identifier=")) return json(200, [teacher]);
    if (u.includes("api.resend.com")) { mails.push(JSON.parse(opts.body)); return json(200, { id: "teacher-help-mail" }); }
    throw new Error("unexpected " + method + " " + u);
  });
  try {
    const attempt = await signUpReader({ email: "teacher2@example.com", password: "attacker-password", baseUrl: "https://jollimo.com" });
    assert.equal(attempt.ok, true);
    assert.equal(attempt.kind, "existing");
    assert.equal(attempt.emailed, true);
    assert.equal(mails.length, 1);
    assert.match(mails[0].subject, /already have/i);
    assert.equal(calls.some((call) => call.u.includes("/seat_tokens")), false);
    assert.equal(calls.some((call) => call.u.includes("/accounts?id=") && call.method === "PATCH"), false);
    assert.equal(calls.some((call) => call.u.endsWith("/rest/v1/accounts") && call.method === "POST"), false);
  } finally {
    restore();
  }
});

test("claiming a seat burns any outstanding email-verify tokens and verifies a stored email", async () => {
  const lead = { id: "acct-lead", role: "teacher", provenance: "steward", active: true, email: "teacher3@example.com", email_verified_at: null, password_hash: store.LOCKED };
  const calls = [];
  const restore = useFetch(async (url, opts = {}) => {
    const u = String(url);
    const method = opts.method || "GET";
    calls.push({ u, method, body: parse(opts) });
    if (u.includes("/seat_tokens?token_hash=")) return json(200, [{ id: "seat-1", account_id: "acct-lead", kind: "seat-claim", expires_at: future, used_at: null }]);
    if (u.includes("/accounts?id=") && method === "GET") return json(200, [lead]);
    if (u.includes("/accounts?id=") && method === "PATCH") return json(200, {});
    if (u.includes("/seat_tokens?id=") && method === "PATCH") return json(200, {});
    if (u.includes("/seat_tokens?") && method === "DELETE") return json(200, []);
    throw new Error("unexpected " + method + " " + u);
  });
  try {
    const result = await claimSeat("claim-token", "a-good-lead-password");
    assert.equal(result.ok, true);
    assert.ok(calls.some((call) => call.u.includes("/seat_tokens?account_id=") && call.method === "DELETE" && /kind=eq\.email-verify/.test(call.u)));
    assert.ok(calls.some((call) => call.u.includes("/accounts?id=") && call.method === "PATCH" && call.body?.email_verified_at));
    assert.ok(calls.some((call) => call.u.includes("/seat_tokens?id=") && call.method === "PATCH" && call.body?.used_at));
  } finally {
    restore();
  }
});

// ---------------------------------------------------------------- wiring (source checks)
test("the front-door routes are present and rewritten exactly once", () => {
  const gateway = readFileSync(join(root, "lib", "gateway.mjs"), "utf8");
  for (const route of ["/signup", "/verify-email", "/auth/google", "/auth/google/callback", "/login", "/forgot", "/reset"]) {
    assert.ok(gateway.includes(`url.pathname === "${route}"`), `missing route ${route}`);
  }
  const rewrites = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8")).rewrites || [];
  for (const source of ["/signup", "/verify-email", "/auth/google", "/auth/google/callback"]) {
    const matches = rewrites.filter((row) => row.source === source);
    assert.equal(matches.length, 1, `rewrite for ${source} must exist exactly once`);
    assert.match(matches[0].destination, /^\/api\//);
  }
});

test("the old teacher self-signup is gone and the new door is wired in", () => {
  const gateway = readFileSync(join(root, "lib", "gateway.mjs"), "utf8");
  assert.doesNotMatch(gateway, /kind: "teacher-created"/);
  assert.match(gateway, /signUpReader\(/);
  assert.match(gateway, /findOrCreateGoogleAccount\(/);
  assert.match(gateway, /verifyEmailToken\(/);
  assert.match(gateway, /resendVerification\(/);
  assert.match(gateway, /sessionEndFor\(/);
  assert.match(gateway, /google: googleConfigured\(\)/);
  const views = readFileSync(join(root, "lib", "views.mjs"), "utf8");
  assert.match(views, /Continue with Google/);
  assert.match(views, /action="\/signup"/);
  assert.match(views, /href="\/forgot"/);
});

test("the session window keeps school accounts on the old rule and lets email accounts stay in for 30 days", () => {
  const gateway = readFileSync(join(root, "lib", "gateway.mjs"), "utf8");
  assert.match(gateway, /PERSONAL_SESSION_DAYS = 30/);
  assert.match(gateway, /account\.provenance === "open"/);
  assert.match(gateway, /startSession\(account, device\.id, expiresAt\)/);
  assert.match(gateway, /sessionEndFor\(account\)/);
});

test("a signed-in reader can join a Club by class code without making a second account", () => {
  const gateway = readFileSync(join(root, "lib", "gateway.mjs"), "utf8");
  assert.match(gateway, /joinClubPage/);
  assert.match(gateway, /who && who\.account\.role === "pupil"/);
  assert.match(gateway, /addMembership\(\{ sectionId: section\.id, accountId: who\.account\.id \}\)/);
});

test("front-door constants are sane", () => {
  assert.equal(VERIFY_TOKEN_HOURS, 24);
  assert.equal(typeof identifierFor, "function");
});

test("front-door throttles are database-backed, with the local bucket as fallback", () => {
  const gateway = readFileSync(join(root, "lib", "gateway.mjs"), "utf8");
  const storeSource = readFileSync(join(root, "lib", "store.mjs"), "utf8");
  const migration = readFileSync(join(root, "scripts", "migrations", "2026-12-28-email-front-door.sql"), "utf8");
  assert.match(gateway, /async function authRateExceeded/);
  assert.match(gateway, /await authRateExceeded\(`login-id:/);
  assert.match(gateway, /await authRateExceeded\(`signup:ip:/);
  assert.match(gateway, /await authRateExceeded\(`forgot:ip:/);
  assert.match(gateway, /await authRateExceeded\(`verify:email:/);
  assert.match(gateway, /return rateExceeded\(key, max, windowSeconds \* 1000\)/);
  assert.match(storeSource, /rateHit/);
  assert.match(storeSource, /\/rpc\/rate_hit/);
  assert.match(migration, /create table if not exists door\.rate_limits/);
  assert.match(migration, /alter table door\.rate_limits enable row level security/);
  assert.match(migration, /create or replace function door\.rate_hit/);
  assert.match(migration, /grant execute on function door\.rate_hit/);
  assert.match(migration, /pending_password_hash/);
});

test("claim, reset and verify tokens carry distinct kinds, so one kind cannot open another door", () => {
  const stewards = readFileSync(join(root, "lib", "stewards.mjs"), "utf8");
  const reset = readFileSync(join(root, "lib", "password-reset.mjs"), "utf8");
  const emailAccounts = readFileSync(join(root, "lib", "email-accounts.mjs"), "utf8");
  assert.match(stewards, /kind: "seat-claim"/);
  assert.match(stewards, /row\.kind !== "seat-claim"/);
  assert.match(stewards, /store\.isClaimed\(account\)/);
  assert.match(reset, /kind: "password-reset"/);
  assert.match(reset, /row\.kind && row\.kind !== "password-reset"/);
  assert.match(emailAccounts, /kind: "email-verify"/);
  assert.match(emailAccounts, /row\.kind !== "email-verify"/);
  assert.match(emailAccounts, /prefer: "return=minimal"/);
  assert.doesNotMatch(emailAccounts, /prefer: "return:minimal"/);
});
