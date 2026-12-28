import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// Point the door at a fake database and a fake mail provider so nothing real is touched.
process.env.DOOR_SECRET = "ci-test-secret";
process.env.DOOR_SEAL_SECRET = "ci-test-seal-secret";
process.env.DOOR_ENV_FILE = join(dirname(fileURLToPath(import.meta.url)), "no-such-env-file.env");
process.env.DOOR_LOCAL_ENV_FILE = join(dirname(fileURLToPath(import.meta.url)), "no-such-local-env-file.env");
process.env.SUPABASE_URL = "https://test.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "ci-test-service-key";
process.env.RESEND_API_KEY = "ci-test-resend-key";
process.env.RESEND_FROM = "Jollimo <hello@jollimo.com>";

const { sendMail, claimEmail, resetEmail, mailerConfigured, mailFrom } = await import("../lib/mailer.mjs");
const { requestPasswordReset, findResetToken, consumeReset, RESET_TOKEN_MINUTES } = await import("../lib/password-reset.mjs");
const { identifierFor, hashPassword } = await import("../lib/auth.mjs");
const store = await import("../lib/store.mjs");

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const realFetch = global.fetch;
const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
function useFetch(fn) { global.fetch = fn; return () => { global.fetch = realFetch; }; }

// ---------------------------------------------------------------- templates
test("claim email carries the link, the expiry and a plain-text fallback", () => {
  const mail = claimEmail({ name: "Ada", claimUrl: "https://jollimo.com/claim?token=abc", expiresInDays: 7 });
  assert.match(mail.subject, /club lead seat/i);
  assert.ok(mail.text.includes("https://jollimo.com/claim?token=abc"));
  assert.ok(mail.html.includes("https://jollimo.com/claim?token=abc"));
  assert.match(mail.text, /7 days/);
  assert.match(mail.html, /ignore this email/i);
});

test("reset email carries the link and a short expiry, and says ignoring it changes nothing", () => {
  const mail = resetEmail({ resetUrl: "https://jollimo.com/reset?token=xyz", expiresInMinutes: 60 });
  assert.match(mail.subject, /reset/i);
  assert.ok(mail.text.includes("https://jollimo.com/reset?token=xyz"));
  assert.ok(mail.html.includes("https://jollimo.com/reset?token=xyz"));
  assert.match(mail.text, /60 minutes/);
  assert.match(mail.text, /will not change/i);
});

test("templates escape hostile content", () => {
  const mail = claimEmail({ name: '<script>alert(1)</script>', claimUrl: "https://jollimo.com/claim?token=x" });
  assert.ok(!mail.html.includes("<script>alert(1)</script>"));
  assert.ok(mail.html.includes("&lt;script&gt;"));
});

// ---------------------------------------------------------------- sendMail
test("sendMail refuses to send when no provider key is configured", async () => {
  delete process.env.RESEND_API_KEY;
  const result = await sendMail({ to: "a@b.com", subject: "s", text: "t", html: "<p>t</p>" });
  assert.equal(result.ok, false);
  assert.match(result.error, /not configured/i);
  process.env.RESEND_API_KEY = "ci-test-resend-key";
});

test("sendMail posts to Resend with the bearer key and the from address", async () => {
  let seen;
  const restore = useFetch(async (url, opts) => { seen = { url: String(url), opts }; return json(200, { id: "email-1" }); });
  const result = await sendMail({ to: "lead@example.com", subject: "Hello", text: "t", html: "<p>t</p>" });
  restore();
  assert.equal(result.ok, true);
  assert.equal(result.id, "email-1");
  assert.equal(seen.url, "https://api.resend.com/emails");
  assert.equal(seen.opts.headers.Authorization, "Bearer ci-test-resend-key");
  const body = JSON.parse(seen.opts.body);
  assert.equal(body.from, "Jollimo <hello@jollimo.com>");
  assert.deepEqual(body.to, ["lead@example.com"]);
});

test("sendMail does not retry a 4xx (bad key / unverified domain)", async () => {
  let calls = 0;
  const restore = useFetch(async () => { calls += 1; return json(403, { message: "Domain not verified" }); });
  const result = await sendMail({ to: "lead@example.com", subject: "s", text: "t", html: "h" });
  restore();
  assert.equal(result.ok, false);
  assert.equal(calls, 1);
  assert.match(result.error, /not verified/i);
});

test("sendMail retries once on a 5xx then gives up cleanly", async () => {
  let calls = 0;
  const restore = useFetch(async () => { calls += 1; return json(500, { message: "boom" }); });
  const result = await sendMail({ to: "lead@example.com", subject: "s", text: "t", html: "h" });
  restore();
  assert.equal(result.ok, false);
  assert.equal(calls, 2);
});

test("sendMail rejects a malformed recipient without calling the provider", async () => {
  let calls = 0;
  const restore = useFetch(async () => { calls += 1; return json(200, { id: "x" }); });
  const result = await sendMail({ to: "not-an-email", subject: "s", text: "t", html: "h" });
  restore();
  assert.equal(result.ok, false);
  assert.equal(calls, 0);
});

// ---------------------------------------------------------------- password reset
const teacher = { id: "acct-1", role: "teacher", active: true, password_hash: "$argon2id$real", provenance: "steward" };

test("requestPasswordReset gives one uniform answer for an invalid address and touches nothing", async () => {
  let calls = 0;
  const restore = useFetch(async () => { calls += 1; return json(200, []); });
  const result = await requestPasswordReset({ email: "not-an-email", baseUrl: "https://jollimo.com" });
  restore();
  assert.equal(result.ok, true);
  assert.equal(result.accountFound, false);
  assert.equal(result.emailed, false);
  assert.equal(calls, 0);
});

test("requestPasswordReset gives the same answer when the address has no account (no enumeration)", async () => {
  const restore = useFetch(async (url) => {
    const u = String(url);
    if (u.includes("/accounts?identifier=")) return json(200, []);
    throw new Error("unexpected call " + u);
  });
  const result = await requestPasswordReset({ email: "nobody@example.com", baseUrl: "https://jollimo.com" });
  restore();
  assert.equal(result.ok, true);
  assert.equal(result.accountFound, false);
  assert.equal(result.emailed, false);
});

test("requestPasswordReset creates a token and emails the link for a real club lead", async () => {
  const writes = [];
  let mailed;
  const restore = useFetch(async (url, opts) => {
    const u = String(url);
    if (u.includes("api.resend.com")) { mailed = JSON.parse(opts.body); return json(200, { id: "email-2" }); }
    if (u.includes("/accounts?identifier=")) return json(200, [teacher]);
    if (u.includes("/seat_tokens") && opts?.method === "POST") { writes.push(JSON.parse(opts.body)); return json(201, {}); }
    throw new Error("unexpected call " + u);
  });
  const result = await requestPasswordReset({ email: "lead@example.com", baseUrl: "https://jollimo.com" });
  restore();
  assert.equal(result.ok, true);
  assert.equal(result.accountFound, true);
  assert.equal(result.emailed, true);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].account_id, "acct-1");
  assert.ok(writes[0].token_hash.length === 64);
  assert.ok(mailed.to.includes("lead@example.com"));
  assert.ok(mailed.text.includes("/reset?token="));
});

// A tiny PostgREST stand-in for the token lookups.
function tokenFetch({ row, account }) {
  return async (url, opts) => {
    const u = String(url);
    const method = opts?.method || "GET";
    if (u.includes("/seat_tokens?token_hash=")) return json(200, row ? [row] : []);
    if (u.includes("/accounts?id=")) return json(200, account ? [account] : []);
    if (u.includes("/seat_tokens?id=") && method === "PATCH") return json(200, {});
    if (u.includes("/accounts?id=") && method === "PATCH") return json(200, {});
    if ((u.includes("/sessions?") || u.includes("/devices?")) && method === "DELETE") return json(200, {});
    throw new Error("unexpected call " + method + " " + u);
  };
}
const future = new Date(Date.now() + 3600000).toISOString();
const past = new Date(Date.now() - 3600000).toISOString();
const liveRow = { id: "tok-1", account_id: "acct-1", token_hash: "h", expires_at: future, used_at: null };

test("findResetToken accepts a live token for a claimed active teacher", async () => {
  const restore = useFetch(tokenFetch({ row: liveRow, account: teacher }));
  const found = await findResetToken("any-token");
  restore();
  assert.ok(found);
  assert.equal(found.account.id, "acct-1");
});

test("findResetToken rejects an expired token", async () => {
  const restore = useFetch(tokenFetch({ row: { ...liveRow, expires_at: past }, account: teacher }));
  const found = await findResetToken("any-token");
  restore();
  assert.equal(found, null);
});

test("findResetToken rejects an account with no email on file, an inactive account, or an unclaimed seat", async () => {
  for (const account of [{ ...teacher, role: "pupil" }, { ...teacher, active: false }, { ...teacher, password_hash: "locked:not-yet-claimed" }]) {
    const restore = useFetch(tokenFetch({ row: liveRow, account }));
    const found = await findResetToken("any-token");
    restore();
    assert.equal(found, null);
  }
});

test("consumeReset rejects a short password before touching the database", async () => {
  let calls = 0;
  const restore = useFetch(async () => { calls += 1; return json(200, []); });
  const result = await consumeReset("any-token", "short");
  restore();
  assert.equal(result.ok, false);
  assert.equal(calls, 0);
});

test("consumeReset sets the password, burns the token and signs the account out everywhere", async () => {
  const calls = [];
  const base = tokenFetch({ row: liveRow, account: teacher });
  const restore = useFetch(async (url, opts) => { calls.push({ u: String(url), m: opts?.method || "GET" }); return base(url, opts); });
  const result = await consumeReset("any-token", "a-good-new-password");
  restore();
  assert.equal(result.ok, true);
  assert.ok(calls.some((c) => c.u.includes("/accounts?id=") && c.m === "PATCH"), "password updated");
  assert.ok(calls.some((c) => c.u.includes("/seat_tokens?id=") && c.m === "PATCH"), "token burned");
  assert.ok(calls.some((c) => c.u.includes("/sessions?") && c.m === "DELETE"), "sessions cleared");
  assert.ok(calls.some((c) => c.u.includes("/devices?") && c.m === "DELETE"), "devices cleared");
});

test("consumeReset refuses an expired link", async () => {
  const restore = useFetch(tokenFetch({ row: { ...liveRow, expires_at: past }, account: teacher }));
  const result = await consumeReset("any-token", "a-good-new-password");
  restore();
  assert.equal(result.ok, false);
  assert.match(result.error, /expired|used/i);
});

// ---------------------------------------------------------------- wiring (source checks)
test("the signing routes are present and rewritten once each", () => {
  const gateway = readFileSync(join(root, "lib", "gateway.mjs"), "utf8");
  for (const route of ["/forgot", "/reset"]) {
    assert.ok(gateway.includes(`url.pathname === "${route}"`), `missing route ${route}`);
  }
  const rewrites = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8")).rewrites || [];
  for (const source of ["/forgot", "/reset"]) {
    const matches = rewrites.filter((row) => row.source === source);
    assert.equal(matches.length, 1, `rewrite for ${source} must exist exactly once`);
    assert.match(matches[0].destination, /^\/api\//);
  }
});

test("the club lead form links to forgot-password and seat creation emails the claim link", () => {
  const views = readFileSync(join(root, "lib", "views.mjs"), "utf8");
  assert.match(views, /href="\/forgot"/);
  const stewards = readFileSync(join(root, "lib", "stewards.mjs"), "utf8");
  assert.match(stewards, /claimEmail/);
  assert.match(stewards, /sendMail/);
  assert.match(stewards, /emailed/);
});

test("forgot-password degrades honestly when email is not configured", () => {
  const gateway = readFileSync(join(root, "lib", "gateway.mjs"), "utf8");
  assert.match(gateway, /mailerConfigured\(\)/);
  assert.match(gateway, /forgotUnavailablePage/);
  const stewardViews = readFileSync(join(root, "lib", "steward-views.mjs"), "utf8");
  assert.match(stewardViews, /Email reset is not set up yet/);
});

test("reset tokens are short-lived and the mailer is configured from the environment", () => {
  assert.equal(RESET_TOKEN_MINUTES, 60);
  assert.equal(mailerConfigured(), true);
  assert.equal(mailFrom(), "Jollimo <hello@jollimo.com>");
  assert.equal(typeof identifierFor("lead@example.com"), "string");
  assert.ok(hashPassword);
  assert.ok(store.setPassword);
});
