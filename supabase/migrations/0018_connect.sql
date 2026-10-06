-- Stripe Connect, so a guest can buy a ticket on the site and the money lands with the organiser.
--
-- Direct charges on an Express connected account: the charge is created on the organiser's own
-- Stripe account, so they are the merchant of record, the money never sits in Jollimo's balance,
-- and a refund or a chargeback is theirs. Jollimo can take an application fee on top, which is a
-- setting rather than a schema change (see JOLLIMO_TICKET_FEE_BPS in .env.example).

alter table accounts add column if not exists stripe_account_id text;
alter table accounts add column if not exists stripe_charges_enabled boolean not null default false;
alter table accounts add column if not exists stripe_payouts_enabled boolean not null default false;

-- The Checkout session a ticket order is waiting on, so the return trip and the webhook can both
-- find it, and neither can be fooled by an id in a url.
alter table ticket_orders add column if not exists stripe_session_id text;

-- What was ordered: the tier, how many, and the price at the time. Kept on the order because the
-- tickets are issued later, in a different request, from either the returning guest or the webhook.
-- The price is copied rather than looked up again, so changing a price tomorrow cannot rewrite
-- what somebody paid today.
alter table ticket_orders add column if not exists lines jsonb not null default '[]';
