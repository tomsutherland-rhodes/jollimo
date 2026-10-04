import { createHmac } from "node:crypto";
import { verifySvixSignature } from "../src/lib/svix";

// Exercises the real verifier against the ways a webhook actually gets attacked or
// merely misrouted. Run with: npx tsx scripts/test-webhook-signature.ts

const SECRET = "whsec_test_secret";
const NOW = 1_700_000_000;

const body = JSON.stringify({ type: "email.bounced", data: { email_id: "msg_123" } });
const id = "msg_evt_1";

function sign(b: string, i: string, t: string, secret = SECRET): string {
  return createHmac("sha256", secret).update(`${i}.${t}.${b}`).digest("base64");
}

function headers(map: Record<string, string>): { get(n: string): string | null } {
  const lower = new Map(Object.entries(map).map(([k, v]) => [k.toLowerCase(), v]));
  return { get: (n: string) => lower.get(n.toLowerCase()) ?? null };
}

let failed = 0;
function check(name: string, got: boolean, want: boolean) {
  const ok = got === want;
  if (!ok) failed++;
  console.log(`${ok ? "  pass" : "  FAIL"}  ${name}`);
}

const ts = String(NOW);

// The happy path, both header spellings Resend has shipped.
check(
  "accepts a genuine svix-* signature",
  verifySvixSignature(body, headers({ "svix-id": id, "svix-timestamp": ts, "svix-signature": `v1=${sign(body, id, ts)}` }), SECRET, NOW),
  true,
);
check(
  "accepts a genuine webhook-* signature",
  verifySvixSignature(body, headers({ "webhook-id": id, "webhook-timestamp": ts, "webhook-signature": `v1=${sign(body, id, ts)}` }), SECRET, NOW),
  true,
);
check(
  "accepts when an old secret's signature is listed first",
  verifySvixSignature(body, headers({ "svix-id": id, "svix-timestamp": ts, "svix-signature": `v1=${sign(body, id, ts, "whsec_old")},v1=${sign(body, id, ts)}` }), SECRET, NOW),
  true,
);

// Forgeries.
check(
  "rejects a tampered body",
  verifySvixSignature(body.replace("msg_123", "msg_999"), headers({ "svix-id": id, "svix-timestamp": ts, "svix-signature": `v1=${sign(body, id, ts)}` }), SECRET, NOW),
  false,
);
check(
  "rejects the wrong secret",
  verifySvixSignature(body, headers({ "svix-id": id, "svix-timestamp": ts, "svix-signature": `v1=${sign(body, id, ts)}` }), "whsec_other", NOW),
  false,
);
check(
  "rejects a swapped id",
  verifySvixSignature(body, headers({ "svix-id": "msg_evt_2", "svix-timestamp": ts, "svix-signature": `v1=${sign(body, id, ts)}` }), SECRET, NOW),
  false,
);

// Missing pieces.
check("rejects a missing signature header", verifySvixSignature(body, headers({ "svix-id": id, "svix-timestamp": ts }), SECRET, NOW), false);
check("rejects a missing id header", verifySvixSignature(body, headers({ "svix-timestamp": ts, "svix-signature": `v1=${sign(body, id, ts)}` }), SECRET, NOW), false);
check(
  "rejects the old bug of packing id and timestamp into the signature header",
  verifySvixSignature(body, headers({ "svix-signature": `svxid=${id},svxtimestamp=${ts},svxsignature=${sign(body, id, ts)}` }), SECRET, NOW),
  false,
);

// Replay.
check(
  "rejects a six minute old signature",
  verifySvixSignature(body, headers({ "svix-id": id, "svix-timestamp": String(NOW - 360), "svix-signature": `v1=${sign(body, id, String(NOW - 360))}` }), SECRET, NOW),
  false,
);
check(
  "rejects a six minute future signature",
  verifySvixSignature(body, headers({ "svix-id": id, "svix-timestamp": String(NOW + 360), "svix-signature": `v1=${sign(body, id, String(NOW + 360))}` }), SECRET, NOW),
  false,
);
check(
  "accepts one that is a minute old, since Resend can lag",
  verifySvixSignature(body, headers({ "svix-id": id, "svix-timestamp": String(NOW - 60), "svix-signature": `v1=${sign(body, id, String(NOW - 60))}` }), SECRET, NOW),
  true,
);
check(
  "rejects a nonsense timestamp instead of NaN-passing it",
  verifySvixSignature(body, headers({ "svix-id": id, "svix-timestamp": "not-a-number", "svix-signature": `v1=${sign(body, id, "not-a-number")}` }), SECRET, NOW),
  false,
);

// An unsigned empty body must not authenticate either.
check(
  "rejects an unsigned empty body",
  verifySvixSignature("", headers({ "svix-id": id, "svix-timestamp": ts }), SECRET, NOW),
  false,
);

console.log(failed === 0 ? "\nall good" : `\n${failed} failed`);
process.exit(failed === 0 ? 0 : 1);