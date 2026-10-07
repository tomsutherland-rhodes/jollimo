import { loadEvent } from "@/lib/events";
import { EVENT_TYPES } from "@/lib/knowledge";
import { seatLabel } from "@/lib/seats";
import { fmt, lineCurrency, moneyByCurrency, verdict } from "@/lib/money";
import { longDate } from "@/lib/dates";
import { Note } from "@/components/ui";
import { PrintButton } from "@/components/PrintButton";
import { closeEvent, reopenEvent } from "../actions";

export default async function Report({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await loadEvent(id);
  const cur = b.event.currency;
  // The money, grouped by the currency it is actually in. The event's own currency is the plan and
  // comes first; anything in another currency gets its own table and is never added to it.
  const blocks = moneyByCurrency(b.money, cur);
  const plan = blocks[0];
  const t = plan.totals;
  const apart = blocks.slice(1);
  const isOver = b.isOver || Boolean(b.event.closedAt);
  const lines = verdict(t, cur, isOver, b.event.target);
  const arrived = b.guests.filter((g) => g.arrivedAt).reduce((a, g) => a + g.partySize, 0);
  const coming = b.guests.filter((g) => g.coming).reduce((a, g) => a + g.partySize, 0);
  // Nothing owed in any currency, or the report is not finished.
  const nothingOwed = blocks.every((x) => x.totals.owedToUs === 0 && x.totals.promisedOut === 0);
  const canClose = isOver && !b.event.closedAt && nothingOwed;

  return (
    <div className="flex flex-col gap-10 max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-3">
          <div className="eyebrow text-accent">Financial report</div>
          <h1 className="display text-5xl md:text-7xl">{b.event.name}</h1>
          <p className="text-ink-soft">{EVENT_TYPES[b.event.type].name}. {longDate(b.event.date)}.{b.event.place ? ` ${b.event.place}.` : ""} {isOver ? `${arrived > 0 ? arrived : coming} people.` : `About ${b.event.headcount} people.`}</p>
          {b.event.purpose ? <p className="text-ink-soft max-w-2xl">{b.event.purpose}</p> : null}
        </div>
        <div className="flex gap-2 no-print">
          <PrintButton />
          {canClose && b.isOwner ? (
            <form action={closeEvent.bind(null, id)}>
              <button className="btn btn-accent" type="submit">Close the event</button>
            </form>
          ) : null}
          {b.event.closedAt && b.isOwner ? (
            <form action={reopenEvent.bind(null, id)}>
              <button className="btn" type="submit">Reopen</button>
            </form>
          ) : null}
        </div>
      </div>

      <Note lead={lines[0]}>
        {lines.slice(1).map((l, i) => <span key={i}>{l} </span>)}
        {!isOver ? "This is where things stand today. It becomes the final report after the day, once the last receipts are in." : canClose ? "Nothing is owed either way. This report is finished. Close the event and it stays here for next time." : b.event.closedAt ? "This event is closed and this report is final." : ""}
      </Note>

      <section className="grid sm:grid-cols-3 gap-4">
        <div className="card flex flex-col gap-1"><span className="eyebrow">Came in</span><span className="display-md text-3xl num">{fmt(t.received, cur)}</span><span className="text-xs text-muted">of {fmt(t.budgetIn, cur)} planned</span></div>
        <div className="card flex flex-col gap-1"><span className="eyebrow">Went out</span><span className="display-md text-3xl num">{fmt(t.spent, cur)}</span><span className="text-xs text-muted">of {fmt(t.budgetOut, cur)} planned</span></div>
        <div className={`card flex flex-col gap-1 ${t.netExpected >= 0 ? "card-dark" : ""}`}><span className="eyebrow">{t.budgetIn > 0 ? (t.netExpected >= 0 ? "Made" : "Short") : "Cost"}</span><span className="display-md text-3xl num">{fmt(t.budgetIn > 0 ? Math.abs(t.netExpected) : t.spent + t.promisedOut, cur)}</span><span className="text-xs opacity-70">once everything owed is settled</span></div>
      </section>

      {apart.map((x) => (
        <section key={x.currency} className="grid sm:grid-cols-3 gap-4">
          <div className="card flex flex-col gap-1"><span className="eyebrow">Came in, in {x.currency}</span><span className="display-md text-3xl num">{fmt(x.totals.received, x.currency)}</span><span className="text-xs text-muted">of {fmt(x.totals.budgetIn, x.currency)} planned</span></div>
          <div className="card flex flex-col gap-1"><span className="eyebrow">Went out, in {x.currency}</span><span className="display-md text-3xl num">{fmt(x.totals.spent, x.currency)}</span><span className="text-xs text-muted">of {fmt(x.totals.budgetOut, x.currency)} planned</span></div>
          <div className="card flex flex-col gap-1"><span className="eyebrow">Kept apart</span><span className="text-sm">Not converted into {cur} and not added to the figures above. There is no rate that would be true.</span></div>
        </section>
      ))}

      {/* One pair of tables per currency. Two currencies in one table with one total would be a table
          that does not add up, so each gets its own, with its own heading saying which it is. */}
      {blocks.map((block) => {
        const blockInn = block.lines.filter((l) => l.direction === "in");
        const blockOut = block.lines.filter((l) => l.direction === "out");
        const bt = block.totals;
        const inWhat = blocks.length > 1 ? ` — in ${block.currency}` : "";
        return (
          <div key={block.currency} className="flex flex-col gap-8">
            {blockInn.length > 0 ? (
              <section className="flex flex-col gap-3">
                <h2 className="display-md text-3xl">What came in{inWhat}</h2>
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-muted border-b border-ink"><th className="py-2 font-medium">Line</th><th className="py-2 font-medium">Seat</th><th className="py-2 font-medium text-right">Planned</th><th className="py-2 font-medium text-right">Promised</th><th className="py-2 font-medium text-right">Received</th></tr></thead>
                  <tbody>
                    {blockInn.map((l) => (
                      <tr key={l.id} className="border-b border-rule"><td className="py-2">{l.title}</td><td className="py-2 text-muted">{seatLabel(b.seats, l.seatKey)}</td><td className="py-2 text-right num">{fmt(l.budget, lineCurrency(l, cur))}</td><td className="py-2 text-right num">{fmt(l.promised, lineCurrency(l, cur))}</td><td className="py-2 text-right num font-medium">{fmt(l.received, lineCurrency(l, cur))}</td></tr>
                    ))}
                    <tr className="font-semibold"><td className="py-2" colSpan={2}>Total</td><td className="py-2 text-right num">{fmt(bt.budgetIn, block.currency)}</td><td className="py-2 text-right num">{fmt(bt.received + bt.owedToUs, block.currency)}</td><td className="py-2 text-right num">{fmt(bt.received, block.currency)}</td></tr>
                  </tbody>
                </table>
                {bt.owedToUs > 0 ? <p className="text-sm text-accent">{fmt(bt.owedToUs, block.currency)} is promised and not yet received.</p> : null}
              </section>
            ) : null}

            {blockOut.length > 0 ? (
              <section className="flex flex-col gap-3">
                <h2 className="display-md text-3xl">What went out{inWhat}</h2>
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-muted border-b border-ink"><th className="py-2 font-medium">Line</th><th className="py-2 font-medium">Seat</th><th className="py-2 font-medium text-right">Planned</th><th className="py-2 font-medium text-right">Agreed</th><th className="py-2 font-medium text-right">Spent</th></tr></thead>
                  <tbody>
                    {blockOut.map((l) => (
                      <tr key={l.id} className={`border-b border-rule ${l.isFee ? "text-muted" : ""}`}><td className="py-2">{l.title}</td><td className="py-2 text-muted">{seatLabel(b.seats, l.seatKey)}</td><td className="py-2 text-right num">{fmt(l.budget, lineCurrency(l, cur))}</td><td className="py-2 text-right num">{fmt(l.promised, lineCurrency(l, cur))}</td><td className="py-2 text-right num font-medium">{fmt(l.spent, lineCurrency(l, cur))}</td></tr>
                    ))}
                    <tr className="font-semibold"><td className="py-2" colSpan={2}>Total</td><td className="py-2 text-right num">{fmt(bt.budgetOut, block.currency)}</td><td className="py-2 text-right num">{fmt(bt.spent + bt.promisedOut, block.currency)}</td><td className="py-2 text-right num">{fmt(bt.spent, block.currency)}</td></tr>
                  </tbody>
                </table>
                {bt.promisedOut > 0 ? <p className="text-sm text-accent">{fmt(bt.promisedOut, block.currency)} is promised to suppliers and not yet paid.</p> : null}
              </section>
            ) : null}
          </div>
        );
      })}

      <section className="flex flex-col gap-3 text-sm text-ink-soft leading-relaxed">
        <h2 className="display-md text-3xl text-ink">How to read this</h2>
        <p>Planned is what we said we would spend or bring in before the event. Agreed, or promised on the money coming in, is what was settled with a person, a supplier or a sponsor. Spent and received are what actually moved. The difference between promised and spent is money still owed to someone. The difference between promised and received is money still owed to us.</p>
        <p>{t.budgetIn > 0 ? "The event made money if what came in is more than what went out, once everything owed is settled. That number is the one to report." : "This event was paid for out of pocket. The number to report is what it cost, and whether that was more or less than planned."}</p>
        {blocks.length > 1 ? <p>Money in another currency is kept in its own table and never added to the one above: it is not converted, because a converted total would match neither the receipts nor the bank. Report the two figures, and the rate on the day you report them.</p> : null}
      </section>
    </div>
  );
}
