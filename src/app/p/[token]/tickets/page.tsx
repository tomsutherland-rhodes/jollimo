import { notFound, redirect } from "next/navigation";
import { getStore } from "@/lib/store";
import { beginOrder, ticketsSellableIn } from "@/lib/ticketing";
import { fmt, tierCurrency } from "@/lib/money";
import { Logo } from "@/components/Logo";
import { Why } from "@/components/ui";
import { longDate, clockTime } from "@/lib/dates";

export const dynamic = "force-dynamic";

async function buy(formData: FormData) {
  "use server";
  const token = String(formData.get("token") ?? "");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const name = String(formData.get("name") ?? "").trim();
  if (!email || !name) { redirect(`/p/${token}/tickets?err=details`); return; }

  const items: { tierId: string; quantity: number }[] = [];
  for (const [key, val] of formData) {
    if (key.startsWith("qty_")) {
      const tierId = key.slice(4);
      const qty = parseInt(String(val), 10);
      if (qty > 0) items.push({ tierId, quantity: qty });
    }
  }
  if (items.length === 0) { redirect(`/p/${token}/tickets?err=none`); return; }

  const result = await beginOrder({ eventId: formData.get("eventId") as string, email, name, items });
  if (!result.ok) redirect(`/p/${token}/tickets?err=${encodeURIComponent(result.error ?? "order")}`);
  // A priced order is paid at Stripe, and the tickets are issued when the payment is confirmed.
  // A free one was finished above, so there is nothing to wait for.
  if (result.url) redirect(result.url);
  redirect(`/p/${token}/tickets?done=1`);
}

export default async function TicketShop({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ err?: string; done?: string; cancelled?: string }> }) {
  const { token } = await params;
  const { err, done, cancelled } = await searchParams;
  const store = await getStore();
  const event = await store.findOne("events", { publicToken: token });
  if (!event) notFound();
  // The event page shows a holding note until it goes live, because nothing about an event is
  // published before then. The shop is part of that page, so it cannot be the way in: without this
  // a guest with the link could buy a ticket for an event that has not been published.
  if (!event.isLive) redirect(`/p/${token}`);

  // Tickets off, or nothing here that can actually be bought. Either way the shop is shut rather than
  // hidden, and somebody holding an old link is told plainly instead of being shown a form that would
  // refuse them at the end.
  //
  // Only the tiers that can be sold are on the page: one priced in a currency this platform cannot
  // take is left out, because a guest who fills in a form for it gets refused by Stripe at the end.
  const allTiers = await store.list("ticket_tiers", { eventId: event.id });
  const tiers = allTiers.filter((t) => ticketsSellableIn(tierCurrency(t, event.currency)).ok);
  const blockedReason = event.ticketingOff
    ? "This event has no tickets — your invitation is all you need."
    : allTiers.length > 0 && tiers.length === 0
      ? ticketsSellableIn(tierCurrency(allTiers[0], event.currency)).reason
      : null;
  if (blockedReason) {
    return (
      <main className="min-h-screen mx-auto max-w-6xl w-full">
        <header className="flex items-center justify-between px-6 md:px-20 py-6 border-b border-rule">
          <Logo />
        </header>
        <div className="px-6 md:px-20 py-12">
          <div className="flex flex-col gap-6 max-w-xl mx-auto">
            <h1 className="display text-5xl md:text-7xl">Tickets</h1>
            <p className="text-xl text-ink-soft">{blockedReason}</p>
            <a href={`/p/${token}`} className="btn">Back to the event</a>
          </div>
        </div>
      </main>
    );
  }

  const hasPaid = tiers.some((t) => t.price > 0);

  return (
    <main className="min-h-screen mx-auto max-w-6xl w-full">
      <header className="flex items-center justify-between px-6 md:px-20 py-6 border-b border-rule">
        <Logo />
      </header>

      <div className="px-6 md:px-20 py-12">
        {done ? (
          <div className="flex flex-col gap-6 max-w-xl mx-auto">
            <h1 className="display text-5xl md:text-7xl">Got it!</h1>
            <p className="text-xl leading-relaxed">Your ticket{hasPaid ? " and payment confirmation" : ""} is on its way to your email. Show the link at the door.</p>
            <a href={`/p/${token}`} className="btn btn-accent">Back to the event</a>
          </div>
        ) : tiers.length === 0 ? (
          <div className="flex flex-col gap-6 max-w-xl mx-auto">
            <h1 className="display text-5xl md:text-7xl">Tickets</h1>
            <p className="text-xl text-muted">No tickets are on sale yet for this event. Check back later.</p>
            <a href={`/p/${token}`} className="btn">Back to the event</a>
          </div>
        ) : (
          <div className="grid md:grid-cols-12 gap-10">
            <div className="md:col-span-5 flex flex-col gap-6">
              <h1 className="display text-5xl md:text-7xl">Get your ticket</h1>
              <p className="text-xl text-ink-soft">{event.name}, {longDate(event.date)}{event.startTime ? ` at ${clockTime(event.startTime)}` : ""}.</p>
              {err === "details" ? <p className="text-late">Tell us your name and email first.</p> : null}
              {err === "none" ? <p className="text-late">Choose at least one ticket.</p> : null}
              {cancelled ? <p className="text-ink-soft">You did not finish paying, so nothing has been charged. The tickets are here when you are ready.</p> : null}
              {err && err !== "details" && err !== "none" ? <p className="text-late">{err}</p> : null}
            </div>

            <form action={buy} className="md:col-span-7 flex flex-col gap-6 max-w-xl">
              <input type="hidden" name="token" value={token} />
              <input type="hidden" name="eventId" value={event.id} />

              <div className="flex flex-col gap-4">
                {tiers.map((t) => (
                  <label key={t.id} className="card flex flex-wrap items-baseline gap-x-4 gap-y-2">
                    <span className="font-medium text-lg">{t.name}</span>
                    <span className="text-lg num">{t.price === 0 ? "Free" : fmt(t.price, tierCurrency(t, event.currency))}</span>
                    {t.description ? <span className="text-sm text-muted">{t.description}</span> : null}
                    <select name={`qty_${t.id}`} className="field text-sm ml-auto">
                      {Array.from({ length: Math.min(t.perPersonLimit > 0 ? t.perPersonLimit : 10, 10) }, (_, i) => i).map((n) => (
                        <option key={n} value={n}>{n === 0 ? "0" : String(n)}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>

              <div className="card flex flex-col gap-3">
                <input name="name" className="field text-lg" placeholder="Your name" required />
                <input name="email" type="email" className="field text-lg" placeholder="Your email" required />
              </div>

              {hasPaid ? <Why label="About payment">Payment is processed securely by Stripe. Your card is charged when you press Get tickets. You will get a receipt by email.</Why> : null}

              <button className="btn btn-accent text-lg px-8 py-4 self-start" type="submit">Get {hasPaid ? "tickets" : "free ticket"}{hasPaid ? "" : "s"}</button>
            </form>
          </div>
        )}
      </div>
    </main>
  );
}