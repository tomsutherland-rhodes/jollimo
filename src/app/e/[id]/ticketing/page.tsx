import { loadEvent } from "@/lib/events";
import { PageTitle, Note } from "@/components/ui";
import { saveTier, removeTier } from "../actions";
import { ticketsForEvent } from "@/lib/ticketing";
import { fmt } from "@/lib/money";

export default async function Ticketing({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await loadEvent(id);
  const tiers = b.ticketTiers ?? [];
  const tickets = await ticketsForEvent(id);
  const sold = tickets.length;

  return (
    <div className="flex flex-col gap-10 max-w-2xl">
      <PageTitle eyebrow="Ticketing" title="Ticket types" />
      <Note lead={tiers.length === 0 ? "No ticket types yet. Add one below." : `${tiers.length} ticket type${tiers.length === 1 ? "" : "s"}, ${sold} sold.`}>
        Ticket types are what guests can buy. Name, price, and how many are available. Once a ticket type has sales, it cannot be deleted &mdash; only the organiser can see this page. The public shop is at the event&apos;s public page.
      </Note>

      {tiers.length > 0 ? (
        <div className="rule-top">
          {tiers.map((t) => {
            const soldForTier = tickets.filter((x) => x.tierId === t.id).length;
            return (
              <div key={t.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-2 py-4 border-b border-rule">
                <span className="font-medium">{t.name}</span>
                <span className="text-sm text-muted">{t.price === 0 ? "Free" : fmt(t.price, b.event.currency)}</span>
                <span className="text-sm text-muted">{t.quantity > 0 ? `${soldForTier} of ${t.quantity} sold` : `${soldForTier} sold`}</span>
                {t.description ? <span className="text-sm text-muted">{t.description}</span> : null}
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
          <div className="grid sm:grid-cols-2 gap-3">
            <input name="name" className="field" placeholder="General Admission" required />
            <input name="price" className="field num" placeholder="Price (0 = free)" inputMode="decimal" />
          </div>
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

      {sold > 0 ? (
        <section className="flex flex-col gap-4 pt-6 border-t border-rule">
          <span className="eyebrow">Recent orders</span>
          <div className="rule-top text-sm">
            {tickets.slice(-10).reverse().map((t) => (
              <div key={t.id} className="row">
                <span>{t.name}</span>
                <span className="text-muted">{t.tierName}</span>
                <span className={t.checkedIn ? "text-accent" : "text-muted"}>{t.checkedIn ? "Checked in" : "Not yet"}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}