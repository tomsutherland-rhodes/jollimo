"use client";

import { useMemo, useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { COST_CATEGORIES, type Cost, type CostCategory, type EventMember, type JollimoEvent } from "@/lib/types";
import { formatMoney, parseMoney, settleUp, summariseBudget } from "@/lib/money";
import { useApp } from "@/lib/store";
import { Modal } from "../Modal";
import { useToast } from "../ToastProvider";

// WORKING THROUGH THE BUDGET, TOGETHER.
//
// The panel is deliberately one screen: what everything costs, what has been paid and by whom, and — once at least one
// line is paid — the sentences that settle it. No charts, no forecast, no permissions matrix. Somebody is sitting with
// another person and a bank statement.

export function BudgetPanel({
  open,
  onClose,
  event,
  costs,
  organisers,
  canManage,
}: {
  open: boolean;
  onClose: () => void;
  event: JollimoEvent;
  costs: Cost[];
  organisers: EventMember[];
  canManage: boolean;
}) {
  const { state, createCost, updateCost, deleteCost } = useApp();
  const { notify } = useToast();
  const summary = summariseBudget(costs, organisers.length);
  const { balances, transfers } = settleUp(costs, organisers);

  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<CostCategory>("venue");
  const [status, setStatus] = useState<"planned" | "paid">("planned");
  const [payer, setPayer] = useState(organisers[0]?.id ?? "");
  const [saving, setSaving] = useState(false);

  const paidCount = costs.filter((cost) => cost.status === "paid").length;
  // Settle-up divides what has actually been PAID, not what is committed — different numbers, and quoting the wrong one
  // makes correct arithmetic look broken.
  const paidShare = organisers.length > 0 ? Math.round(summary.paid / organisers.length) : 0;

  const people = useMemo(
    () =>
      organisers.map((member) => ({
        member,
        name: state.profiles.find((profile) => profile.id === member.profileId)?.name ?? "Someone",
      })),
    [organisers, state],
  );

  const nameFor = (memberId: string) => people.find((person) => person.member.id === memberId)?.name ?? "Someone";

  async function add() {
    const pence = parseMoney(amount);
    if (!title.trim()) {
      notify("Give the cost a name.", "error");
      return;
    }
    if (pence === null) {
      notify("The amount needs to be a number of pounds, like 42 or 42.50.", "error");
      return;
    }
    setSaving(true);
    const result = await createCost(event.id, {
      title,
      category,
      amountPence: pence,
      status,
      paidByMemberId: status === "paid" ? payer || organisers[0]?.id || null : null,
      notes: "",
    });
    setSaving(false);
    if (!result.ok) {
      notify(result.error, "error");
      return;
    }
    setTitle("");
    setAmount("");
    setStatus("planned");
  }

  async function markPaid(cost: Cost) {
    const payerId = cost.paidByMemberId ?? organisers[0]?.id ?? null;
    const result = await updateCost(cost.id, {
      title: cost.title,
      category: cost.category,
      amountPence: cost.amountPence,
      status: cost.status === "paid" ? "planned" : "paid",
      paidByMemberId: cost.status === "paid" ? null : payerId,
      notes: cost.notes,
    });
    if (!result.ok) notify(result.error, "error");
  }

  async function setPayerFor(cost: Cost, memberId: string) {
    const result = await updateCost(cost.id, {
      title: cost.title,
      category: cost.category,
      amountPence: cost.amountPence,
      status: "paid",
      paidByMemberId: memberId,
      notes: cost.notes,
    });
    if (!result.ok) notify(result.error, "error");
  }

  return (
    <Modal open={open} onClose={onClose} title="The budget" description="What it costs, what is paid, and who owes whom." size="wide">
      <div className="budget-panel">
        <dl className="budget-figures budget-figures-lg">
          <div>
            <dt>Committed</dt>
            <dd>{formatMoney(summary.committed)}</dd>
          </div>
          <div>
            <dt>Paid</dt>
            <dd>{formatMoney(summary.paid)}</dd>
          </div>
          <div>
            <dt>Still to come</dt>
            <dd>{formatMoney(summary.left)}</dd>
          </div>
          <div>
            <dt>Per organiser</dt>
            <dd>{formatMoney(summary.perHead)}</dd>
          </div>
        </dl>

        {canManage ? (
          <form
            className="budget-add"
            onSubmit={(event_) => {
              event_.preventDefault();
              void add();
            }}
          >
            <div className="budget-add-row">
              <label className="field">
                <span>What is it</span>
                <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="The room, the cake, the van" maxLength={120} />
              </label>
              <label className="field" style={{ maxWidth: 130 }}>
                <span>Amount</span>
                <input className="input" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="250" inputMode="decimal" />
              </label>
              <label className="field" style={{ maxWidth: 190 }}>
                <span>Category</span>
                <select className="select" value={category} onChange={(e) => setCategory(e.target.value as CostCategory)}>
                  {COST_CATEGORIES.map((item) => (
                    <option key={item.id} value={item.id}>{item.label}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="budget-add-row">
              <label className="field" style={{ maxWidth: 190 }}>
                <span>Status</span>
                <select className="select" value={status} onChange={(e) => setStatus(e.target.value as "planned" | "paid")}>
                  <option value="planned">Not paid yet</option>
                  <option value="paid">Paid</option>
                </select>
              </label>
              {status === "paid" ? (
                <label className="field" style={{ maxWidth: 220 }}>
                  <span>Who paid</span>
                  <select className="select" value={payer} onChange={(e) => setPayer(e.target.value)}>
                    {people.map((person) => (
                      <option key={person.member.id} value={person.member.id}>{person.name}</option>
                    ))}
                  </select>
                </label>
              ) : null}
              <button type="submit" className="btn btn-primary" disabled={saving} style={{ alignSelf: "flex-end" }}>
                {saving ? "Adding…" : "Add this cost"}
              </button>
            </div>
          </form>
        ) : null}

        {costs.length ? (
          <ul className="budget-list">
            {COST_CATEGORIES.map((categoryRow) => {
              const rows = costs.filter((cost) => cost.category === categoryRow.id);
              if (!rows.length) return null;
              const total = rows.reduce((sum, cost) => sum + cost.amountPence, 0);
              return (
                <li key={categoryRow.id} className="budget-group">
                  <div className="budget-group-head">
                    <span>{categoryRow.label}</span>
                    <strong>{formatMoney(total)}</strong>
                  </div>
                  <ul>
                    {rows.map((cost) => (
                      <li key={cost.id} className={`budget-row${cost.status === "paid" ? " is-paid" : ""}`}>
                        <button
                          type="button"
                          className="budget-check"
                          aria-label={cost.status === "paid" ? `Mark ${cost.title} unpaid` : `Mark ${cost.title} paid`}
                          aria-pressed={cost.status === "paid"}
                          disabled={!canManage}
                          onClick={() => void markPaid(cost)}
                        >
                          {cost.status === "paid" ? <Check className="icon" /> : null}
                        </button>
                        <span className="budget-row-title">{cost.title}</span>
                        {cost.status === "paid" && canManage ? (
                          <select
                            className="budget-payer"
                            aria-label={`Who paid for ${cost.title}`}
                            value={cost.paidByMemberId ?? ""}
                            onChange={(e) => void setPayerFor(cost, e.target.value)}
                          >
                            {people.map((person) => (
                              <option key={person.member.id} value={person.member.id}>{person.name}</option>
                            ))}
                          </select>
                        ) : cost.status === "paid" && cost.paidByMemberId ? (
                          <span className="budget-row-payer">paid by {nameFor(cost.paidByMemberId)}</span>
                        ) : (
                          <span className="budget-row-payer">not paid</span>
                        )}
                        <strong className="budget-row-amount">{formatMoney(cost.amountPence)}</strong>
                        {canManage ? (
                          <button
                            type="button"
                            className="icon-btn icon-btn-sm"
                            aria-label={`Remove ${cost.title}`}
                            onClick={async () => {
                              const result = await deleteCost(cost.id);
                              if (!result.ok) notify(result.error, "error");
                            }}
                          >
                            <Trash2 className="icon" />
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="form-hint">No costs yet. The first line is usually the room.</p>
        )}

        {paidCount === 0 ? (
          <p className="budget-settle-note">
            Nobody has paid anything yet, so there is nothing to settle. Mark a line paid and this is where it says who
            owes whom.
          </p>
        ) : transfers.length === 0 ? (
          <p className="budget-settle-note">Everyone is square. Each organiser has paid their share.</p>
        ) : (
          <section className="budget-settle">
            <h3>To settle up</h3>
            <ul>
              {transfers.map((transfer) => (
                <li key={`${transfer.fromMemberId}-${transfer.toMemberId}`}>
                  <strong>{nameFor(transfer.fromMemberId)}</strong> owes <strong>{nameFor(transfer.toMemberId)}</strong>{" "}
                  <span className="budget-amount">{formatMoney(transfer.amount)}</span>
                </li>
              ))}
            </ul>
            <p className="form-hint">
              Each organiser’s share is {formatMoney(paidShare)}: what has been paid, divided by the {organisers.length}{" "}
              {organisers.length === 1 ? "organiser" : "organisers"}. Pay it however you already pay each other — Jollimo
              does not move money.
            </p>
          </section>
        )}

        {balances.some((balance) => balance.balance !== 0) ? (
          <ul className="budget-balances">
            {balances.map((balance) => (
              <li key={balance.memberId}>
                {nameFor(balance.memberId)}{" "}
                <span className={balance.balance >= 0 ? "is-owed" : "is-owing"}>
                  {balance.balance >= 0 ? `is owed ${formatMoney(balance.balance)}` : `owes ${formatMoney(-balance.balance)}`}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Modal>
  );
}
