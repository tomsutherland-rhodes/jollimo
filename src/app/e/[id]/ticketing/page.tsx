import { notFound } from "next/navigation";
import { loadEvent } from "@/lib/events";
import { PageTitle, Note, Notice } from "@/components/ui";
import { saveTier, removeTier, setTicketing, startStripeConnect, refundTicketOrder } from "../actions";
import { Submit } from "@/components/Submit";
import { ordersForEvent, ticketsForEvent, ticketsSellableIn } from "@/lib/ticketing";
import { connectConfigured, platformFeeBps } from "@/lib/connect";
import { appUrl } from "@/lib/mail";
import { fmt, tierCurrency } from "@/lib/money";
import { CURRENCIES, type Currency } from "@/lib/types";
import { wordsFor } from "@/lib/words";
import { shortDate } from "@/lib/dates";

const ORDER_WORD: Record<string, string> = {
  pending: "Waiting for payment",
  paid: "Paid",
  refunded: "Refunded",
  cancelled: "Given up",
};

export default async function Ticketing({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await loadEvent(id);
  // Tickets off means the page is not there for anybody, the owner included: the way back on is the
  // switch on Change the basics, because a page that has been hidden cannot be the way back to itself.
  if (b.event.ticketingOff) notFound();
  const tiers = b.ticketTiers ?? [];
  const tickets = await ticketsForEvent(id);
  const orders = await ordersForEvent(id);
  const sold = tickets.length;
  const bps = platformFeeBps();
  // Which tickets can actually be sold. That is a fact about each ticket rather than about the event,
  // which is what lets a yuan event sell a Singapore-dollar ticket and not a yuan one.
  const sellableIn = (t: { currency?: Currency | null }) => ticketsSellableIn(tierCurrency(t, b.event.currency));
  const blocked = tiers.filter((t) => !sellableIn(t).ok);
  const sellableTiers = tiers.filter((t) => sellableIn(t).ok);
  const anySellable = sellableTiers.length > 0;

  // Where the money goes. Read from the account row, never by asking Stripe: looking at a page must
  // not create an account or spend an API call.
  const connected = Boolean(b.owner?.stripeAccountId);
  const canTakeMoney = Boolean(b.owner?.stripeChargesEnabled);
  const priced = sellableTiers.some((t) => t.price > 0);

  return (
    <div className="flex flex-col gap-10 max-w-2xl">
      <PageTitle eyebrow="Ticketing" title="Ticket types" />
      <Note lead={tiers.length === 0 ? "No ticket types yet. Add one below." : `${tiers.length} ticket type${tiers.length === 1 ? "" : "s"}, ${sold} sold.`}>
        Ticket types are what guests can buy. Name, price, and how many are available. Once a ticket type has sales, it cannot be deleted &mdash; only the organiser can see this page.
      </Note>

      {/* The way out, on the page somebody opens when they realise they do not want any of this. The
          way back on stays in Change the basics, because a page that has been hidden cannot be the way
          back to itself - which is why this is the way off only. */}
      <details className="why">
        <summary>Not selling tickets?</summary>
        <div className="why-body flex flex-col gap-3">
          <p className="text-sm">
            Turning ticketing off takes this page, the shop and the link your guests see, and the jobs
            about selling tickets leave your plan with them. Nothing is deleted: turn it back on and
            they all come back.
          </p>
          <form action={setTicketing}>
            <input type="hidden" name="event" value={id} />
            <input type="hidden" name="on" value="0" />
            <Submit className="btn btn-sm" busy="Turning it off&hellip;">Turn ticketing off</Submit>
          </form>
        </div>
      </details>

      {/* The currency comes before anything else on this page. A ticket priced in a currency this
          platform cannot take is a ticket nobody can buy, and saying so here is kinder than letting
          Stripe refuse a guest at the end of the shop. */}
      {blocked.length > 0 ? (
        <Notice tone="warn">
          {sellableIn(blocked[0]).reason}
          {blocked.length > 1 ? ` ${blocked.length} ticket types are priced that way.` : ` "${blocked[0].name}" is priced that way.`}
          {" "}Every other ticket type here can still be sold.
        </Notice>
      ) : null}

      {/* Where to send people. The shop lives on the public page, which used to be something you had
          to go and find on the Guests page, under a heading that did not say public. */}
      {anySellable ? (
        <div className="card flex flex-col gap-2">
          <span className="eyebrow">Where {wordsFor(b.event.type).many} buy</span>
          <a href={`/p/${b.event.publicToken}/tickets`} target="_blank" rel="noreferrer" className="text-sm break-all">
            {appUrl()}/p/{b.event.publicToken}/tickets
          </a>
          <p className="text-sm text-muted">
            The{" "}
            <a href={`/p/${b.event.publicToken}`} target="_blank" rel="noreferrer" className="underline underline-offset-4">
              event page
            </a>{" "}
            links to it. {b.event.isLive ? "Both are live now." : "Neither is published until the event goes live, so nobody will find them by accident."}
          </p>
        </div>
      ) : null}

      {priced && anySellable ? (
        <section className="card flex flex-col gap-3">
          <span className="eyebrow">Getting paid</span>
          {!connectConfigured() ? (
            <p className="text-sm text-muted">
              Card payments are switched off, so a priced ticket cannot be paid for yet. Somebody has to put the Stripe key in.
            </p>
          ) : canTakeMoney ? (
            <p className="text-sm">
              Connected{b.owner?.name ? ` as ${b.owner.name}` : ""}. Ticket money goes straight to your Stripe account and Stripe pays it out to your bank
              {b.owner?.stripePayoutsEnabled ? "." : ", once the payout details are finished."}
              {bps > 0 ? ` Jollimo takes ${(bps / 100).toFixed(2)}% of each sale.` : " Jollimo takes nothing."}
            </p>
          ) : (
            <>
              <p className="text-sm">
                A priced ticket has to be paid for, and that money is yours, so it goes to your own Stripe account. Stripe asks who you are and where to pay you;
                it takes a few minutes and we never see the details. Until that is done, the ticket shop says tickets are not on sale.
              </p>
              {b.accountOwner ? (
                <form action={startStripeConnect}>
                  <input type="hidden" name="event" value={id} />
                  <button className="btn btn-solid" type="submit">{connected ? "Finish connecting Stripe" : "Connect Stripe"}</button>
                </form>
              ) : (
                <p className="text-sm text-muted">Only the organiser&apos;s own account can connect it: it decides whose bank the ticket money reaches.</p>
              )}
            </>
          )}
        </section>
      ) : null}

      {tiers.length > 0 ? (
        <div className="rule-top">
          {tiers.map((t) => {
            const soldForTier = tickets.filter((x) => x.tierId === t.id).length;
            const canSell = sellableIn(t).ok;
            return (
              <div key={t.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-2 py-4 border-b border-rule">
                <span className="font-medium">{t.name}</span>
                <span className="text-sm text-muted">{t.price === 0 ? "Free" : fmt(t.price, tierCurrency(t, b.event.currency))}</span>
                <span className="text-sm text-muted">{t.quantity > 0 ? `${soldForTier} of ${t.quantity} sold` : `${soldForTier} sold`}</span>
                {t.description ? <span className="text-sm text-muted">{t.description}</span> : null}
                {/* A ticket that cannot be bought says so on its own row, where the price is. */}
                {!canSell ? <span className="text-sm text-late">Cannot be sold in {tierCurrency(t, b.event.currency)} &mdash; change the price to {t.price === 0 ? "another currency" : "SGD"}</span> : null}
                {soldForTier === 0 && !b.readOnly ? (
                  <form action={removeTier.bind(null, id, t.id)}>
                    <button className="btn btn-sm" type="submit">Remove</button>
                  </form>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {!b.readOnly ? (
        <form action={saveTier.bind(null, id)} className="card flex flex-col gap-3">
          <span className="eyebrow">Add a ticket type</span>
          <div className="grid sm:grid-cols-3 gap-3">
            <input name="name" className="field" placeholder="General Admission" required />
            <input name="price" className="field num" placeholder="Price (0 = free)" inputMode="decimal" />
            {/* A ticket is sold in one currency, and it does not have to be the event's. A committee in
                Beijing spends yuan and can only be paid in Singapore dollars, so the price lives here. */}
            <select name="currency" className="field num" defaultValue={b.event.currency} aria-label="The currency this ticket is sold in">
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <p className="help">The currency this ticket is sold in. Leave it as {b.event.currency} unless the money has to arrive in another one.</p>
          <input name="description" className="field" placeholder="Description, if it helps" />
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="quantity">How many available</label>
              <input id="quantity" name="quantity" type="number" min={0} className="field" placeholder="0 = unlimited" />
            </div>
            <div>
              <label className="label" htmlFor="perPersonLimit">Per person limit</label>
              <input id="perPersonLimit" name="perPersonLimit" type="number" min={0} className="field" placeholder="0 = no limit" />
            </div>
          </div>
          <button className="btn btn-solid" type="submit">Add</button>
        </form>
      ) : null}

      {orders.length > 0 ? (
        <section className="flex flex-col gap-4 pt-6 border-t border-rule">
          <span className="eyebrow">Orders</span>
          <div className="rule-top text-sm">
            {orders
              .slice()
              .sort((a, z) => z.createdAt.localeCompare(a.createdAt))
              .slice(0, 20)
              .map((o) => {
                const who = tickets.find((t) => t.orderId === o.id)?.name ?? o.email;
                return (
                  <div key={o.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3 border-b border-rule">
                    <span className="font-medium">{who}</span>
                    <span className="text-muted">{o.total === 0 ? "Free" : fmt(o.total, o.currency ?? b.event.currency)}</span>
                    <span className={o.status === "refunded" ? "text-late" : o.status === "paid" ? "text-accent" : "text-muted"}>
                      {ORDER_WORD[o.status] ?? o.status}
                    </span>
                    <span className="text-muted">{shortDate(o.createdAt.slice(0, 10))}</span>
                    {b.isOwner && o.status === "paid" ? (
                      <form action={refundTicketOrder.bind(null, id, o.id)}>
                        <button className="btn btn-sm" type="submit" title={`Give ${o.total === 0 ? "it" : fmt(o.total, o.currency ?? b.event.currency)} back`}>
                          Refund
                        </button>
                      </form>
                    ) : null}
                  </div>
                );
              })}
          </div>
          {b.isOwner ? <p className="text-sm text-muted">A refund goes back to the card it came from, straight away, out of your Stripe balance.</p> : null}
        </section>
      ) : null}

      {sold > 0 ? (
        <section className="flex flex-col gap-4 pt-6 border-t border-rule">
          <span className="eyebrow">Tickets</span>
          <div className="rule-top text-sm">
            {tickets.slice(-10).reverse().map((t) => (
              <div key={t.id} className="row">
                <span>{t.name}</span>
                <span className="text-muted">{t.tierName}</span>
                <span className={t.orderStatus === "refunded" ? "text-late" : t.checkedIn ? "text-accent" : "text-muted"}>
                  {t.orderStatus === "refunded" ? "Refunded" : t.checkedIn ? "Checked in" : "Not yet"}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
