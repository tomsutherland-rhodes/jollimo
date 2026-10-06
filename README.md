# Jollimo

The friend who has run this event before. From Day 1 to Day 0.

This is the second pass. Joe starts an event, Jollimo's knowledge stamps it, and from then on Joe has a path, a committee of seats, a budget, a shopping list, a what-goes-wrong list, suppliers who reply by link, guests who reply by link, a phone page for the day, and a financial report that explains itself.

## Run it on your own machine

You need Node 20 or newer.

```
npm install
npm run dev
```

Open http://localhost:3000. You are signed in as Joe. Data lives in `.data/jollimo.json`. Emails are written and logged under Messages but not sent. The fee is marked paid without a card.

## Five example events

```
npm run seed
```

Puts five events under Your events, each at a different point on the path and in a different currency. Gran's 80th in rand, just started. The Plankie Braai in yuan, mid planning with quotes in and sixty people coming. Spring Fair in Australian dollars, tomorrow, everything bought and helpers rostered. Class of 1996 in pounds, today, guests arriving at the door. English Department PD Day in Singapore dollars, closed, with the report finished. Safe to run twice. `npm run reset` wipes the local data. With Supabase, set `SEED_EMAIL` to the address you sign in with and the examples belong to you.

## Waiving the fee for a friend

Put `JOLLIMO_COMP_CODES=SEAN2026` in `.env.local` (or in Vercel's settings). Give the code to a friend. They type it in the box at the bottom of the start page, no card is asked for, and their budget shows the fee line as waived. More than one code goes in with commas.

## Photos and the Monday email

Headers. Joe can put a photo across the top of his event. On your own machine it lands in `.data/uploads`. For real it goes in a public Supabase Storage bucket called `headers`, which `0003_look.sql` creates, or make it in the dashboard under Storage.

The Monday email. `vercel.json` tells Vercel to call `/api/weekly` every Monday at 08:00 Beijing. Set `CRON_SECRET` in Vercel's settings to a long random string and Vercel sends it as the password. On your own machine, open http://localhost:3000/api/weekly to run it by hand. Every event's settings page also has a button to send yourself this week's email now.

## Run it for real

Copy `.env.example` to `.env.local` and fill in what you have. Each service switches on by itself when its keys are present.

Supabase gives you Postgres, sign in by email link, and more than one person at a time. Create a project in the Singapore region, run every file in `supabase/migrations` in the SQL editor in order (0001, then 0002, then 0003), and paste the URL and keys in. Supabase now calls the anon key the publishable key (sb_publishable_...) and the service role key the secret key (sb_secret_...). Same two slots. In Supabase, under Authentication, add `https://your-site/auth/callback` to the redirect URLs.

Stripe takes the fee. A Singapore account. Paste the secret key in. Joe puts a card on file with Stripe Checkout when he starts an event, and the fee is charged off-session when the event goes live. If that fails the event goes read-only until he fixes the card.

When the keys arrive, in this order:

1. Put `STRIPE_SECRET_KEY` in `.env.local`, and in Vercel's settings.
2. Run `npm run stripe:check`. It reports whether the key is live or test, which account it belongs to, whether that account is in Singapore and charging in SGD, and it puts the exact S$50 charge the app makes through the API. Against a test key it refunds it immediately; against a live key it only reads, and says so.
3. Start an event and take it live. The card goes on file through Checkout, and the fee is charged at go-live. In test mode use card `4242 4242 4242 4242`, any future date, any CVC.
4. Guest ticket money needs Connect switched on for the same Stripe account, and `STRIPE_WEBHOOK_SECRET` set: a guest can pay without ever coming back to the site, and the tickets are issued from the webhook when that happens. `.env.example` lists the events the endpoint needs. Then, on the ticketing page of an event with a priced ticket, press **Connect Stripe** as the organiser and finish Stripe's own onboarding.

## How ticket money works

The organiser is the merchant. A ticket is paid through **Stripe Connect**, on the organiser's own Express account, so the money lands with them and never passes through Jollimo: there is no balance to hold, no payout run to build, and no money transmission on this side. A refund or a chargeback comes out of their balance, because it is their sale. `JOLLIMO_TICKET_FEE_BPS` is the one thing that would change that, and it is zero unless somebody sets it.

An order is two steps. The guest pays at Stripe, and the tickets are issued when the payment is known to have gone through. That news arrives twice — the guest coming back to the site, and the webhook — so issuing them is written to be safe to run twice. A guest who closes the tab still gets their tickets, and the same order is never issued twice.

Prices are in the event's currency, and the organiser's connected account has to be able to take it. If Stripe refuses, the guest is told what Stripe said. This is the first thing to check with a real account: a Stripe account cannot always take CNY.

Resend sends the email. Paste the key and a from address in, on a domain you have verified with Resend.

Vercel hosts it. Import the repository, set the region to Singapore (sin1), add the same environment variables, and deploy. Set `NEXT_PUBLIC_APP_URL` to the real address so the links in emails work.

## Where things are

`src/lib/knowledge` is Jollimo. `seats.ts` says what each seat does. `base.ts` is what is true of every event. `events.ts` is one entry per kind of event, with its steps, budget, quantities, what goes wrong, and a first running order. This is where Tom's experience goes, and it is the part worth the most. `npm run jobs:census` counts it — how many jobs an event of each kind carries, who they belong to, and which families of work have no step at all (`-- --all` lists every job by role).

`src/lib/types.ts` is what the site stores, one interface per box on the data model sheet.

`src/lib/stamp.ts` turns Jollimo's knowledge into one event.

`src/lib/store` is the data layer. `local.ts` is a file on disk. `supabase.ts` is Postgres. Both speak the same interface, so nothing above them knows the difference.

`src/lib/money.ts` adds the money up and writes Jollimo's verdict.

`src/lib/quantities.ts` does the sums from headcount and weather.

`src/lib/fee.ts` is the trial and the charge.

`src/lib/stripe.ts` is the one Stripe client. `src/lib/connect.ts` is the organiser's own account, where ticket money goes.

`src/lib/mail.ts` is every email out and every reply in.

`src/app/e/[id]` is Joe's event. One folder per place on the menu. `actions.ts` holds every change, each one checking who is asking and whether the event is read-only.

`src/app/p/[token]` is the public event page a guest sees. `src/app/r/[token]` is the reply page a supplier sees.

## What waits for the next build

Playlist. Scoring for competitions. Posters. The sponsorship and volunteers seats have descriptions and can be switched on, but no steps of their own yet beyond what the fundraiser and competition types carry. Working without signal on the day. What went wrong, saved for next time.

## Not doing, and why

**Paying suppliers out of Jollimo.** Closed, not waiting. To pay a supplier from here, the money would have to sit with Jollimo first, or the supplier would have to open and verify a Stripe account before they could be paid for a morning's work. Holding and moving other people's money is money transmission, with the licensing and the reconciliation that come with it. Ticket money is deliberately the other way round — a direct charge on the organiser's own account, so nothing passes through here — and this would have undone that. Jollimo keeps the record and says when a payment is due; the paying is done from your own account. A supplier's quote stays on their record beside their reply, and it is not copied into the budget: that figure is put on the money page by hand.
