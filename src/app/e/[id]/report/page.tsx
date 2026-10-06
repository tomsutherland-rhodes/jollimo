import { loadEvent } from "@/lib/events";
import { EVENT_TYPES } from "@/lib/knowledge";
import { seatLabel } from "@/lib/seats";
import { fmt, totals, verdict } from "@/lib/money";
import { longDate } from "@/lib/dates";
import { Note } from "@/components/ui";
import { PrintButton } from "@/components/PrintButton";
import { closeEvent, reopenEvent } from "../actions";

export default async function Report({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await loadEvent(id);
  const cur = b.event.currency;
  const t = totals(b.money);
  const out = b.money.filter((l) => l.direction === "out");
  const inn = b.money.filter((l) => l.direction === "in");
  const isOver = b.toGo < 0 || Boolean(b.event.closedAt);
  const lines = verdict(t, cur, isOver, b.event.target);
  const arrived = b.guests.filter((g) => g.arrivedAt).reduce((a, g) => a + g.partySize, 0);
  const coming = b.guests.filter((g) => g.coming).reduce((a, g) => a + g.partySize, 0);
  const canClose = isOver && !b.event.closedAt && t.owedToUs === 0 && t.promisedOut === 0;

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

      {inn.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="display-md text-3xl">What came in</h2>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted border-b border-ink"><th className="py-2 font-medium">Line</th><th className="py-2 font-medium">Seat</th><th className="py-2 font-medium text-right">Planned</th><th className="py-2 font-medium text-right">Promised</th><th className="py-2 font-medium text-right">Received</th></tr></thead>
            <tbody>
              {inn.map((l) => (
                <tr key={l.id} className="border-b border-rule"><td className="py-2">{l.title}</td><td className="py-2 text-muted">{seatLabel(b.seats, l.seatKey)}</td><td className="py-2 text-right num">{fmt(l.budget, cur)}</td><td className="py-2 text-right num">{fmt(l.promised, cur)}</td><td className="py-2 text-right num font-medium">{fmt(l.received, cur)}</td></tr>
              ))}
              <tr className="font-semibold"><td className="py-2" colSpan={2}>Total</td><td className="py-2 text-right num">{fmt(t.budgetIn, cur)}</td><td className="py-2 text-right num">{fmt(t.received + t.owedToUs, cur)}</td><td className="py-2 text-right num">{fmt(t.received, cur)}</td></tr>
            </tbody>
          </table>
          {t.owedToUs > 0 ? <p className="text-sm text-accent">{fmt(t.owedToUs, cur)} is promised and not yet received.</p> : null}
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="display-md text-3xl">What went out</h2>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-muted border-b border-ink"><th className="py-2 font-medium">Line</th><th className="py-2 font-medium">Seat</th><th className="py-2 font-medium text-right">Planned</th><th className="py-2 font-medium text-right">Agreed</th><th className="py-2 font-medium text-right">Spent</th></tr></thead>
          <tbody>
            {out.map((l) => (
              <tr key={l.id} className={`border-b border-rule ${l.isFee ? "text-muted" : ""}`}><td className="py-2">{l.title}</td><td className="py-2 text-muted">{seatLabel(b.seats, l.seatKey)}</td><td className="py-2 text-right num">{fmt(l.budget, cur)}</td><td className="py-2 text-right num">{fmt(l.promised, cur)}</td><td className="py-2 text-right num font-medium">{fmt(l.spent, cur)}</td></tr>
            ))}
            <tr className="font-semibold"><td className="py-2" colSpan={2}>Total</td><td className="py-2 text-right num">{fmt(t.budgetOut, cur)}</td><td className="py-2 text-right num">{fmt(t.spent + t.promisedOut, cur)}</td><td className="py-2 text-right num">{fmt(t.spent, cur)}</td></tr>
          </tbody>
        </table>
        {t.promisedOut > 0 ? <p className="text-sm text-accent">{fmt(t.promisedOut, cur)} is promised to suppliers and not yet paid.</p> : null}
      </section>

      <section className="flex flex-col gap-3 text-sm text-ink-soft leading-relaxed">
        <h2 className="display-md text-3xl text-ink">How to read this</h2>
        <p>Planned is what we said we would spend or bring in before the event. Agreed, or promised on the money coming in, is what was settled with a person, a supplier or a sponsor. Spent and received are what actually moved. The difference between promised and spent is money still owed to someone. The difference between promised and received is money still owed to us.</p>
        <p>{t.budgetIn > 0 ? "The event made money if what came in is more than what went out, once everything owed is settled. That number is the one to report." : "This event was paid for out of pocket. The number to report is what it cost, and whether that was more or less than planned."}</p>
      </section>
    </div>
  );
}
