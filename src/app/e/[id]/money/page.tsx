import Link from "next/link";
import { loadEvent } from "@/lib/events";
import { seatLabel } from "@/lib/seats";
import { fmt, lineCurrency, moneyByCurrency, verdict } from "@/lib/money";
import { breakaway, breakawayShares, goingLabel } from "@/lib/order";
import { CURRENCIES, type Currency, type MoneyDirection, type MoneyLine, type SeatKey } from "@/lib/types";
import { PageTitle, Note, Why } from "@/components/ui";
import { approveBudget, removeMoneyLine, saveMoneyLine } from "../actions";
import { AutoSaveForm } from "@/components/AutoSaveForm";

// A line is its own component at module level, so React keeps the boxes you are typing in when another line saves.
function Heads({ direction }: { direction: MoneyDirection }) {
  return (
    <div className="hidden sm:grid grid-cols-[1fr_110px_110px_110px_auto] gap-2 items-end pb-2 text-xs text-muted">
      <span>Item</span>
      <span>Budget</span>
      <span>{direction === "out" ? "Agreed" : "Promised"}</span>
      <span>{direction === "out" ? "Spent" : "Received"}</span>
      <span className="w-[38px]" />
    </div>
  );
}

function Line({ l, id, seats, readOnly, currency }: { l: MoneyLine; id: string; seats: { key: SeatKey }[]; readOnly: boolean; currency: Currency }) {
  const ro = l.isFee || readOnly;
  const n = (v: number) => (v ? v : "");  if (l.isFee) {
    // Jollimo's line. Plain text, no boxes, nothing to try and change.
    return (
      <div className="grid grid-cols-3 sm:grid-cols-[1fr_110px_110px_110px_auto] gap-2 items-center py-3 border-b border-rule text-muted">
        <div className="col-span-3 sm:col-span-1 flex flex-col gap-1">
          <span>{l.title}</span>
          <span className="text-xs">{seatLabel(seats, l.seatKey)} · set by Jollimo</span>
        </div>
        <span className="flex flex-col text-xs"><span className="sm:hidden">Budget</span><span className="num text-base text-ink">{fmt(l.budget, currency)}</span></span>
        <span className="flex flex-col text-xs"><span className="sm:hidden">Agreed</span><span className="num text-base text-ink">{fmt(l.promised, currency)}</span></span>
        <span className="flex flex-col text-xs"><span className="sm:hidden">Spent</span><span className="num text-base text-ink">{fmt(l.spent, currency)}</span></span>
        <span />
      </div>
    );
  }
  return (
    <AutoSaveForm action={saveMoneyLine.bind(null, id)} className="grid grid-cols-3 sm:grid-cols-[1fr_110px_110px_110px_auto] gap-2 items-center py-3 border-b border-rule">
      <input type="hidden" name="id" value={l.id} />
      <div className="col-span-3 sm:col-span-1 flex items-center gap-2">
        <input name="title" className="field min-h-[44px] flex-1" defaultValue={l.title} readOnly={ro} />
        <select name="seat" className="seat-pill" defaultValue={l.seatKey} disabled={ro} aria-label="Role">
          {seats.map((s) => (
            <option key={s.key} value={s.key}>{seatLabel(seats, s.key)}</option>
          ))}
        </select>
        {/* What this amount is in. Almost every line is in the event's own currency; a ticket sold in
            another one, or a supplier paid in one, says so here and is kept apart from the rest. */}
        <select name="currency" className="seat-pill num" defaultValue={currency} disabled={ro} aria-label="Currency">
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        {!l.isFee && !readOnly ? <button className="btn btn-sm sm:!hidden" formAction={removeMoneyLine.bind(null, id, l.id)} type="submit" aria-label="Remove">×</button> : null}
      </div>
      <label className="flex flex-col text-xs text-muted"><span className="sm:hidden">Budget</span><input name="budget" className="field min-h-[44px] num" defaultValue={n(l.budget)} placeholder="0" readOnly={ro} inputMode="decimal" /></label>
      <label className="flex flex-col text-xs text-muted"><span className="sm:hidden">{l.direction === "out" ? "Agreed" : "Promised"}</span><input name="promised" className="field min-h-[44px] num" defaultValue={n(l.promised)} placeholder="0" readOnly={ro} inputMode="decimal" /></label>
      {l.direction === "out" ? (
        <label className="flex flex-col text-xs text-muted"><span className="sm:hidden">Spent</span><input name="spent" className="field min-h-[44px] num" defaultValue={n(l.spent)} placeholder="0" readOnly={ro} inputMode="decimal" /></label>
      ) : (
        <label className="flex flex-col text-xs text-muted"><span className="sm:hidden">Received</span><input name="received" className="field min-h-[44px] num" defaultValue={n(l.received)} placeholder="0" readOnly={readOnly} inputMode="decimal" /></label>
      )}
      <div className="hidden sm:flex gap-2 justify-end w-[38px]">
        {!l.isFee && !readOnly ? <button className="btn btn-sm" formAction={removeMoneyLine.bind(null, id, l.id)} type="submit" aria-label="Remove">×</button> : null}
      </div>
    </AutoSaveForm>
  );
}

export default async function Money({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await loadEvent(id);
  const base = `/e/${id}`;
  const cur = b.event.currency;
  // The money, grouped by the currency it is actually in. The event's own currency is the plan and
  // comes first; anything in another follows and is never added to it.
  const blocks = moneyByCurrency(b.money, cur);
  const plan = blocks[0];
  const t = plan.totals;
  const apart = blocks.slice(1);
  const out = b.money.filter((l) => l.direction === "out");
  const inn = b.money.filter((l) => l.direction === "in");
  const approved = b.steps.find((s) => s.title === "Approve the budget")?.done ?? false;
  // The optional parts of the plan and what they come to. See breakaway in lib/order.ts.
  const breakRows = breakaway(b.runningOrder, b.guests, b.money, cur, b.dayCount);
  const breakShares = breakawayShares(breakRows);
  const breakTotals = [...breakRows.reduce((m, row) => {
    if (row.budget) m.set(row.currency, (m.get(row.currency) ?? 0) + row.budget);
    return m;
  }, new Map<Currency, number>()).entries()];

  return (
    <div className="flex flex-col gap-10">
      <PageTitle
        eyebrow={seatLabel(b.seats, "treasurer")}
        title="Money"
        right={
          <>
            <Link href={`${base}/report`} className="btn">Read the report</Link>
            {!approved && !b.readOnly ? (
              <form action={approveBudget.bind(null, id)}>
                <button className="btn btn-accent" type="submit">Approve this budget</button>
              </form>
            ) : null}
          </>
        }
      />

      <div className="grid sm:grid-cols-4 gap-4">
        <div className="card flex flex-col gap-1"><span className="eyebrow">Planned to spend</span><span className="display-md text-3xl num">{fmt(t.budgetOut, cur)}</span></div>
        <div className="card flex flex-col gap-1"><span className="eyebrow">Spent</span><span className="display-md text-3xl num">{fmt(t.spent, cur)}</span></div>
        <div className="card flex flex-col gap-1"><span className="eyebrow">Agreed, not paid</span><span className="display-md text-3xl num">{fmt(t.promisedOut, cur)}</span></div>
        <div className="card flex flex-col gap-1"><span className="eyebrow">{t.budgetIn > 0 ? "Coming in" : "Still to spend"}</span><span className="display-md text-3xl num">{t.budgetIn > 0 ? `${fmt(t.received, cur)} of ${fmt(t.budgetIn, cur)}` : fmt(t.stillToPay, cur)}</span></div>
      </div>

      {/* The breakaway budgets. The optional parts of a plan, what each costs, who is in it, and what
          that comes to for each of them - the money that only some people are in for, which is the
          whole point of a set with choices in it. The shared costs are ordinary lines in the tables
          below, and nothing here invents a rule for splitting those. */}
      {breakRows.length > 0 ? (
        <section className="card flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <span className="eyebrow">Breakaway budgets</span>
            <p className="text-sm text-muted">
              The optional parts of this plan. Each one&apos;s budget is split across the people doing it, so the more who come, the less each pays. The shared costs are in the tables below.
            </p>
          </div>
          <div className="rule-top">
            {breakRows.map((row) => (
              <div key={row.item.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2 border-b border-rule text-sm">
                <span className="num text-muted">
                  {b.dayCount > 1 ? `Day ${row.day} · ` : ""}
                  {row.item.time}
                </span>
                <span className="flex-1 font-medium">{row.item.what}</span>
                <span className="text-muted">{goingLabel(row.item, b.guests)}</span>
                <span className="num">{row.budget ? fmt(row.budget, row.currency) : <span className="text-muted">not costed yet</span>}</span>
                <span className="num">{row.each ? `${fmt(row.each, row.currency)} each` : <span className="text-muted">—</span>}</span>
              </div>
            ))}
          </div>
          {breakTotals.length > 0 ? (
            <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
              {breakTotals.map(([currency, total]) => (
                <span key={currency}>
                  <span className="text-muted">The optional parts add up to </span>
                  <span className="font-medium num">{fmt(total, currency)}</span>
                </span>
              ))}
            </div>
          ) : null}
          {breakShares.length > 0 ? (
            <div className="flex flex-col gap-1">
              <span className="eyebrow pt-2">Who owes what for the optional parts</span>
              {breakShares.map((s) => (
                <div key={`${s.traveller.id}-${s.currency}`} className="row text-sm">
                  <span>{s.traveller.name}</span>
                  <span className="num">
                    {fmt(s.total, s.currency)} <span className="text-muted">· {s.count} {s.count === 1 ? "activity" : "activities"}</span>
                  </span>
                </div>
              ))}
              <span className="pt-1 text-xs text-muted">Only what they chose. Everybody who is coming also shares the costs in the tables below.</span>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Money in another currency, kept apart on purpose. There is no rate that would be true: the
          money that went out was paid in one currency and the money that came in arrived in another,
          and a converted total would match neither the receipts nor the bank. */}
      {apart.map((x) => (
        <div key={x.currency} className="card flex flex-col gap-2">
          <span className="eyebrow">Also in {x.currency}, kept apart</span>
          <p className="text-sm">
            {fmt(x.totals.budgetIn, x.currency)} planned in and {fmt(x.totals.received, x.currency)} in so far. {fmt(x.totals.budgetOut, x.currency)} planned out and {fmt(x.totals.spent, x.currency)} spent.
          </p>
          <p className="text-xs text-muted">Not converted into {cur} and not added to the figures above.</p>
        </div>
      ))}

      <Note lead={verdict(t, cur, b.isOver, b.event.target)[0]}>
        {verdict(t, cur, b.isOver, b.event.target).slice(1).join(" ")} {approved ? "The budget is approved." : "The budget is not approved yet. Go through the lines, then press the button."}
      </Note>

      <section className="flex flex-col gap-3">
        <h2 className="display-md text-3xl">Going out</h2>
        <Why label="What the columns mean">Budget is the plan. Agreed is what you have said yes to paying. Spent is what has left your pocket. Type a number and it saves when you move on. Every line can change except the fee. Each line also says what it is in: a line in another currency is real and is shown, and it is never converted or added to these figures.</Why>
        <Heads direction="out" />
        <div className="rule-top">
          {out.map((l) => <Line key={l.id} l={l} id={id} seats={b.seats.filter((s) => s.mode !== "off")} readOnly={b.readOnly} currency={lineCurrency(l, cur)} />)}
        </div>
        {!b.readOnly ? (
          <form action={saveMoneyLine.bind(null, id)} className="flex flex-col sm:flex-row gap-2 mt-2">
            <input type="hidden" name="direction" value="out" />
            <input name="title" className="field" placeholder="Add something going out" required />
            <select name="seat" className="field sm:w-44" defaultValue="treasurer">
              {b.seats.filter((s) => s.mode !== "off").map((s) => (
                <option key={s.key} value={s.key}>{seatLabel(b.seats, s.key)}</option>
              ))}
            </select>
            <select name="currency" className="field sm:w-28 num" defaultValue={cur} aria-label="Currency">
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input name="budget" className="field sm:w-32 num" placeholder="Budget" inputMode="decimal" />
            <button className="btn btn-solid" type="submit">Add</button>
          </form>
        ) : null}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="display-md text-3xl">Coming in</h2>
        <Why label="What the columns mean">Tickets, contributions, sponsorship, the raffle. Promised is what people have said they will give. Received is what is in the tin. It saves as you go.</Why>
        {inn.length > 0 ? <Heads direction="in" /> : null}
        <div className="rule-top">
          {inn.length === 0 ? <p className="py-4 text-muted text-sm">Nothing coming in. This event is paid for out of pocket. Add a line if that changes.</p> : null}
          {inn.map((l) => <Line key={l.id} l={l} id={id} seats={b.seats.filter((s) => s.mode !== "off")} readOnly={b.readOnly} currency={lineCurrency(l, cur)} />)}
        </div>
        {!b.readOnly ? (
          <form action={saveMoneyLine.bind(null, id)} className="flex flex-col sm:flex-row gap-2 mt-2">
            <input type="hidden" name="direction" value="in" />
            <input name="title" className="field" placeholder="Add something coming in" required />
            <select name="seat" className="field sm:w-44" defaultValue="treasurer">
              {b.seats.filter((s) => s.mode !== "off").map((s) => (
                <option key={s.key} value={s.key}>{seatLabel(b.seats, s.key)}</option>
              ))}
            </select>
            <select name="currency" className="field sm:w-28 num" defaultValue={cur} aria-label="Currency">
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input name="budget" className="field sm:w-32 num" placeholder="Expected" inputMode="decimal" />
            <button className="btn btn-solid" type="submit">Add</button>
          </form>
        ) : null}
      </section>
    </div>
  );
}
