"use client";

import { useMemo, useState } from "react";
import { ArrowRight, PoundSterling } from "lucide-react";
import { COST_CATEGORIES, type Cost, type JollimoEvent } from "@/lib/types";
import { formatMoney, shareFor, summariseBudget } from "@/lib/money";
import { getCapabilities } from "@/lib/permissions";
import { useApp } from "@/lib/store";
import { BudgetPanel } from "./BudgetPanel";

// THE BUDGET, AS A CARD ON THE PLAN.
//
// Money belongs on the plan's face as a single line — what this is going to cost and how much of it is already gone —
// and the working belongs behind a door, because a budget is not a thing people read on a plan page, it is a thing they
// sit down and do. Five tabs stay five tabs.

export function BudgetCard({ event }: { event: JollimoEvent }) {
  const { state, currentProfile } = useApp();
  const [open, setOpen] = useState(false);
  const caps = getCapabilities(state, event.id, currentProfile.id);
  const canManage = caps.has("manage_budget");

  const costs = useMemo(() => state.costs.filter((cost) => cost.eventId === event.id), [state.costs, event.id]);
  const organisers = useMemo(() => state.members.filter((member) => member.eventId === event.id), [state.members, event.id]);
  const summary = summariseBudget(costs, organisers.length);

  // What this plan costs the person reading it: their share of every line they are on, paid or not.
  const myMember = state.members.find((member) => member.eventId === event.id && member.profileId === currentProfile.id);
  const myShare = myMember ? shareFor(costs, myMember.id, organisers) : 0;

  const biggest = useMemo(() => {
    const rows = costs.filter((cost) => cost.amountPence > 0);
    if (!rows.length) return null;
    return rows.reduce((max, cost) => (cost.amountPence > max.amountPence ? cost : max), rows[0]);
  }, [costs]);

  return (
    <>
      <section className="card budget-card">
        <div className="card-head">
          <div>
            <p className="micro">The budget</p>
            <h2>{summary.committed > 0 ? `${formatMoney(summary.committed)} committed` : "Nothing costed yet."}</h2>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen(true)}>
            {summary.committed > 0 ? "Work through it" : "Start the budget"} <ArrowRight className="icon" />
          </button>
        </div>

        {summary.committed > 0 ? (
          <>
            <div className="budget-bar" role="img" aria-label={`${Math.round((summary.paid / summary.committed) * 100)} per cent paid`}>
              <span style={{ width: `${Math.min(100, Math.round((summary.paid / summary.committed) * 100))}%` }} />
            </div>
            <dl className="budget-figures">
              <div>
                <dt>Paid</dt>
                <dd>{formatMoney(summary.paid)}</dd>
              </div>
              <div>
                <dt>Still to come</dt>
                <dd>{formatMoney(summary.left)}</dd>
              </div>
              <div>
                <dt>Your share</dt>
                <dd>{formatMoney(myShare)}</dd>
              </div>
            </dl>
            <p className="form-hint" style={{ marginTop: 10 }}>
              {summary.headcount > 1
                ? `Each cost is divided between the people it is for, not automatically between all ${summary.headcount} organisers`
                : "Each cost is divided between the people it is for"}
              {biggest ? `. The largest line is ${biggest.title}, at ${formatMoney(biggest.amountPence)}` : ""}.
            </p>
          </>
        ) : (
          <p className="form-hint" style={{ marginTop: 4 }}>
            Put in what the plan will cost — the room, the food, the travel — and mark things paid as they are paid. The
            budget works out who owes whom, so nobody has to keep a spreadsheet alongside this one.
          </p>
        )}

        <div className="budget-cats">
          {COST_CATEGORIES.map((category) => {
            const total = costs
              .filter((cost) => cost.category === category.id)
              .reduce((sum, cost) => sum + cost.amountPence, 0);
            return total > 0 ? (
              <span key={category.id} className="budget-cat">
                {category.label} <strong>{formatMoney(total)}</strong>
              </span>
            ) : null;
          })}
        </div>

        {!canManage ? (
          <p className="form-hint" style={{ marginTop: 10 }}>
            You can see the budget but not change it — that needs the “Manage the budget” capability, which the owner
            can give your role.
          </p>
        ) : null}
      </section>

      <BudgetPanel
        open={open}
        onClose={() => setOpen(false)}
        event={event}
        costs={costs}
        organisers={organisers}
        canManage={canManage}
      />
    </>
  );
}
