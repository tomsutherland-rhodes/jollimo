import type { Account, Event } from "@/lib/types";
import { getStore } from "@/lib/store";
import { appUrl } from "@/lib/mail";
import { stripeConfigured, stripeClient } from "@/lib/stripe";

// Stripe Connect, for the money that goes the other way: a guest buying a ticket, paid to the
// organiser rather than to Jollimo.
//
// Direct charges on an Express connected account, which means the charge is created *on the
// organiser's own Stripe account*:
//
//   - they are the merchant of record, and their name is what the guest sees;
//   - the money never passes through Jollimo, so there is no balance to hold, no payout run to
//     build, and nothing that looks like money transmission on our side;
//   - a refund or a chargeback is theirs, which is where it belongs, because they took the money;
//   - Jollimo can still take an application fee if that is ever wanted, by setting a rate. It is
//     zero unless somebody sets it.

export function connectConfigured(): boolean {
  return stripeConfigured();
}

/** Jollimo's cut of a ticket sale, in basis points. Zero unless it is set in the environment. */
export function platformFeeBps(): number {
  const n = Number(process.env.JOLLIMO_TICKET_FEE_BPS ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.round(n), 10_000) : 0;
}

export interface ConnectAccount {
  id: string;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
}

function shape(a: { id: string; charges_enabled?: boolean | null; payouts_enabled?: boolean | null }): ConnectAccount {
  return { id: a.id, chargesEnabled: Boolean(a.charges_enabled), payoutsEnabled: Boolean(a.payouts_enabled) };
}

/**
 * The organiser's connected account, made on first use.
 *
 * Express, because it is the middle: Stripe hosts the identity checks and the bank details, the
 * organiser gets a small dashboard, and we are not writing any of that. A Standard account would
 * mean they already have Stripe and we would be asking them to connect it; Custom would mean
 * building the whole onboarding ourselves.
 */
export async function ensureConnectAccount(account: Account): Promise<ConnectAccount | null> {
  if (!stripeConfigured()) return null;
  const s = stripeClient();

  if (account.stripeAccountId) {
    try {
      const existing = await s.accounts.retrieve(account.stripeAccountId);
      const next = shape(existing);
      await remember(account, next);
      return next;
    } catch {
      // The account was deleted on Stripe's side, or the key belongs to a different platform.
      // Fall through and make a new one rather than leaving the organiser stuck.
    }
  }

  try {
    const created = await s.accounts.create({
      type: "express",
      email: account.email,
      capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
      metadata: { jollimoAccountId: account.id },
    });
    const next = shape(created);
    await remember(account, next);
    return next;
  } catch {
    // Stripe is unreachable, the key is wrong, or Connect is not switched on for this account.
    // None of those are the guest's problem, and a 500 in the ticket shop would be. The caller
    // says payments are not set up, which is true.
    return null;
  }
}

async function remember(account: Account, next: ConnectAccount) {
  const store = await getStore();
  if (account.stripeAccountId === next.id && account.stripeChargesEnabled === next.chargesEnabled && account.stripePayoutsEnabled === next.payoutsEnabled) return;
  await store.update("accounts", account.id, {
    stripeAccountId: next.id,
    stripeChargesEnabled: next.chargesEnabled,
    stripePayoutsEnabled: next.payoutsEnabled,
  });
}

/** The Stripe-hosted onboarding, where they give Stripe their identity and their bank details. */
export async function connectOnboardingUrl(account: Account, returnTo: string): Promise<string | null> {
  if (!stripeConfigured()) return null;
  const connect = await ensureConnectAccount(account);
  if (!connect) return null;
  const s = stripeClient();
  const link = await s.accountLinks.create({
    account: connect.id,
    type: "account_onboarding",
    refresh_url: `${appUrl()}/connect/return?again=1&to=${encodeURIComponent(returnTo)}`,
    return_url: `${appUrl()}/connect/return?to=${encodeURIComponent(returnTo)}`,
  });
  return link.url;
}

/** Ask Stripe how the account is doing now, and write that down. Used on the way back and by webhook. */
export async function refreshConnectAccount(account: Account): Promise<ConnectAccount | null> {
  if (!stripeConfigured() || !account.stripeAccountId) return null;
  try {
    const found = await stripeClient().accounts.retrieve(account.stripeAccountId);
    const next = shape(found);
    await remember(account, next);
    return next;
  } catch {
    return null;
  }
}

/** The connected account behind one event: whoever owns the event. */
export async function connectForEvent(event: Event): Promise<ConnectAccount | null> {
  if (!stripeConfigured()) return null;
  const store = await getStore();
  const owner = await store.get("accounts", event.accountId);
  if (!owner) return null;
  if (owner.stripeAccountId) {
    return { id: owner.stripeAccountId, chargesEnabled: owner.stripeChargesEnabled, payoutsEnabled: owner.stripePayoutsEnabled };
  }
  return ensureConnectAccount(owner);
}
