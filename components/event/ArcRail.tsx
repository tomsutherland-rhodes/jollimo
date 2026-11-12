"use client";

import { ArrowRight } from "lucide-react";
import type { ArcStep } from "@/lib/arc";
import type { Tab } from "./EventWorkspace";

// THE SPINE.
//
// Five steps across the plan: decide, invite, organise, run, close. The current one says what it means and offers the
// one action that advances it; the ones already behind you are quiet; the ones ahead are quieter still.
//
// This sits above the tabs because it is not a section — it is the shape of the work, and the tabs are places you go
// to do it.
export function ArcRail({
  steps,
  health,
  onGo,
  canInvite,
  canEdit,
}: {
  steps: ArcStep[];
  health: string[];
  onGo: (tab: Tab) => void;
  canInvite: boolean;
  canEdit: boolean;
}) {
  const before = steps.filter((step) => step.id !== "close");
  const passed = steps.find((step) => step.id === "close")?.done ?? false;
  const current = before.find((step) => !step.done) ?? (passed ? steps.find((step) => step.id === "close") : undefined);
  const allowed = current?.id === "invite" ? canInvite : current?.id === "decide" ? canEdit : true;

  return (
    <section className="arc" aria-label="Where this plan is">
      <ol className="arc-steps">
        {steps.map((step) => {
          const isCurrent = step.id === current?.id;
          return (
            <li
              key={step.id}
              className={`arc-step${step.done ? " is-done" : ""}${isCurrent && !step.done ? " is-current" : ""}`}
            >
              <span className="arc-dot" aria-hidden="true" />
              <span className="arc-label">{step.label}</span>
              <span className="sr-only">{step.done ? "done" : isCurrent ? "current step" : "not yet"}</span>
            </li>
          );
        })}
        <li className="arc-health" aria-label="Plan status">{health.join(" · ")}</li>
      </ol>

      {current && !current.done ? (
        <div className="arc-now">
          <p className="arc-line">{current.line}</p>
          {current.action && allowed ? (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onGo(current.action!.tab)}>
              {current.action.label} <ArrowRight className="icon" />
            </button>
          ) : null}
        </div>
      ) : passed ? (
        <p className="arc-ready">The day has been and gone. Close it out: the last few jobs and the thank-yous.</p>
      ) : (
        <p className="arc-ready">Everything before the day is in place. The next thing is the day itself.</p>
      )}
    </section>
  );
}
