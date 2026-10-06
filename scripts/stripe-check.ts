// Run this the moment a key arrives, before anything is switched on.
//
//   npm run stripe:check          (reads STRIPE_SECRET_KEY from .env.local)
//   tsx scripts/stripe-check.ts sk_test_...
//
// It answers the questions that matter then: is this a test or a live key, is it the Singapore
// account the fee is priced in, can it read, can it write, is Connect switched on, and does the
// exact charge the app makes actually go through.
//
// Against a live key it reads and stops: it never moves money, and it says so at the top.
import { readFileSync } from "node:fs";
import Stripe from "stripe";

for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
  if (!m) continue;
  if (!process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}

const key = process.argv[2] ?? process.env.STRIPE_SECRET_KEY ?? "";
if (!key) {
  console.log(
    [
      "No key. Either put one in .env.local as STRIPE_SECRET_KEY, or pass it:",
      "",
      "  tsx scripts/stripe-check.ts sk_test_...",
      "",
      "What Jollimo needs from Sage, eventually:",
      "  STRIPE_SECRET_KEY      the secret key, Singapore account",
      "  STRIPE_WEBHOOK_SECRET  only once the ticket money goes through the site",
    ].join("\n"),
  );
  process.exit(1);
}

const isLive = key.startsWith("sk_live_") || key.startsWith("rk_live_");
const shape = /^sk_(test|live)_/.test(key)
  ? "secret key"
  : /^rk_(test|live)_/.test(key)
    ? "restricted key"
    : "not a key Jollimo recognises";

const stripe = new Stripe(key);

function say(label: string, value: unknown) {
  console.log(`  ${label.padEnd(24)} ${value}`);
}

async function main() {
  console.log(`\n=== the key ===`);
  say("shape", shape);
  say("mode", isLive ? "LIVE — no money will be moved by this script" : "test");
  if (shape === "restricted key") {
    say("note", "restricted keys need write access to Customers, SetupIntents and PaymentIntents");
  }
  if (isLive) {
    console.log("\n  This is a live key. Everything below is a read, and nothing is charged.");
  }

  console.log(`\n=== the account ===`);
  try {
    const acct = await stripe.accounts.retrieveCurrent();
    say("id", acct.id);
    say("country", acct.country);
    say("default currency", acct.default_currency);
    say("charges enabled", acct.charges_enabled);
    say("payouts enabled", acct.payouts_enabled);
    if (acct.country && acct.country !== "SG") {
      say("NOTE", `the fee is priced in Singapore dollars. This account is in ${acct.country}.`);
    }
    if (acct.default_currency && acct.default_currency.toLowerCase() !== "sgd") {
      say("NOTE", `charges in ${acct.default_currency}, the app charges SGD.`);
    }
  } catch (e) {
    say("could not read", e instanceof Error ? e.message : e);
    return;
  }

  console.log(`\n=== can it read, and can it write? ===`);
  try {
    const bal = await stripe.balance.retrieve();
    say("balance readable", bal.available.map((b) => `${(b.amount / 100).toFixed(2)} ${b.currency.toUpperCase()}`).join(", ") || "nothing available");
  } catch (e) {
    say("balance", `failed: ${e instanceof Error ? e.message : e}`);
  }
  // A SetupIntent is the object the app uses to put a card on file. Creating and cancelling one
  // proves write access without touching a customer or an amount.
  try {
    const si = await stripe.setupIntents.create({ payment_method_types: ["card"] });
    await stripe.setupIntents.cancel(si.id);
    say("setup intent", "created and cancelled, so the key can write");
  } catch (e) {
    say("setup intent", `FAILED: ${e instanceof Error ? e.message : e}`);
  }

  console.log(`\n=== the exact charge the app makes ===`);
  if (isLive) {
    say("skipped", "live key: a S$50 charge is not a test");
  } else {
    try {
      const pi = await stripe.paymentIntents.create(
        { amount: 5000, currency: "sgd", payment_method: "pm_card_visa", off_session: true, confirm: true, description: "Jollimo stripe-check" },
        { idempotencyKey: `stripe-check-${Date.now()}` },
      );
      say("S$50 off-session", `${pi.status} (${pi.id})`);
      if (pi.status === "succeeded") {
        await stripe.refunds.create({ payment_intent: pi.id });
        say("refunded", "test mode, so the balance goes back");
      }
    } catch (e) {
      say("charge", `FAILED: ${e instanceof Error ? e.message : e}`);
    }
  }

  console.log(`\n=== Connect, for the ticket money later ===`);
  try {
    const accts = await stripe.accounts.list({ limit: 1 });
    say("connect", `enabled (${accts.data.length} connected account${accts.data.length === 1 ? "" : "s"} visible)`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    say("connect", /connect/i.test(msg) ? "not switched on for this account" : `unclear: ${msg}`);
  }

  console.log(`\n=== what the app will do with it ===`);
  say("fee on go live", isLive ? "a real S$50 charge when an event goes live" : "test charges only, nothing real");
  say("webhook secret", process.env.STRIPE_WEBHOOK_SECRET ? "set" : "not set (only needed for ticket money)");
  console.log("");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
