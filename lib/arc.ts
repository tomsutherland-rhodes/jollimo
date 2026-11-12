import { getCapabilities, getEventMembers } from "./permissions";
import { dueDateOf } from "./due";
import type { AppState, JollimoEvent } from "./types";

// THE ARC OF A PLAN.
//
// A plan is not a container of objects; it is a sequence: decide, invite the people, split the work, run the day,
// close it out. Every planning tool organises by object — tasks, people, files — and leaves the arc for the human to
// hold in their head. This computes it from state so the product can show it.
//
// Deliberately conservative: a step is "done" when there is evidence for it, not when a box was ticked. Nothing here
// is stored, so nothing can get out of step with the plan itself.

export type ArcStepId = "decide" | "invite" | "organise" | "run" | "close";

export interface ArcStep {
  id: ArcStepId;
  label: string;
  done: boolean;
  /** Said only for the step the plan is on now. */
  line: string;
  /** Where the action goes, if this step has one. */
  action?: { label: string; tab: "plan" | "work" | "day" | "people" };
}

function daysBetween(fromISO: string, toISO: string): number {
  const from = Date.parse(`${fromISO}T00:00:00Z`);
  const to = Date.parse(`${toISO}T00:00:00Z`);
  return Math.round((to - from) / 86_400_000);
}

export function computeArc(state: AppState, event: JollimoEvent, todayISO: string): ArcStep[] {
  const members = getEventMembers(state, event.id);
  const jobs = state.responsibilities.filter((item) => item.eventId === event.id);
  const open = jobs.filter((item) => item.status !== "done");
  const tasks = state.tasks.filter((item) => item.eventId === event.id);
  const passed = event.endDate < todayISO;

  const decided = Boolean(event.location || event.summary) && Boolean(event.startDate);
  const invited = members.length > 1;
  const organised = jobs.length >= 3;
  const run = tasks.length > 0;
  const closed = passed && open.length === 0;

  return [
    {
      id: "decide",
      label: "Decide",
      done: decided,
      line: "Set the date and the place. Everything else hangs off them.",
      action: { label: "Edit the plan", tab: "plan" },
    },
    {
      id: "invite",
      label: "Invite",
      done: invited,
      line: "Bring in the people who will help, with one clear role each.",
      action: { label: "Invite someone", tab: "people" },
    },
    {
      id: "organise",
      label: "Organise",
      done: organised,
      line: "Split the work into jobs — one owner, one date each.",
      action: { label: "Add a job", tab: "work" },
    },
    {
      id: "run",
      label: "Run",
      done: run,
      line: "Lay out what happens, hour by hour, on the day itself.",
      action: { label: "Open the day", tab: "day" },
    },
    {
      id: "close",
      label: "Close",
      done: closed,
      line: "After the day: thank-yous, refunds, photos, and the last few.",
      action: { label: "What is left", tab: "work" },
    },
  ];
}

/**
 * Where the plan actually is.
 *
 * The first unfinished step — except that "Close" cannot be current before the day has happened, or every plan in the
 * future would claim its next job was the thank-you notes. When everything before the day is done, the arc is ready
 * and there is no current step at all.
 */
export function currentStep(steps: ArcStep[], passed: boolean): ArcStep | undefined {
  const before = steps.filter((step) => step.id !== "close");
  const next = before.find((step) => !step.done);
  if (next) return next;
  return passed ? steps.find((step) => step.id === "close") : undefined;
}

/**
 * One honest line about the state of the plan. Computed, never stored, and every number carries its unit.
 */
export function planHealth(state: AppState, event: JollimoEvent, todayISO: string): string[] {
  const jobs = state.responsibilities.filter((item) => item.eventId === event.id);
  const open = jobs.filter((item) => item.status !== "done");
  const overdue = open.filter((item) => {
    const due = dueDateOf(item, event);
    return Boolean(due && due < todayISO);
  });
  const undated = open.filter((item) => !dueDateOf(item, event));
  const days = daysBetween(todayISO, event.startDate);

  const parts: string[] = [];
  if (days > 0) parts.push(`${days} day${days === 1 ? "" : "s"} to go`);
  else if (days === 0) parts.push("today");
  else parts.push(`${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} ago`);
  if (open.length) parts.push(`${open.length} job${open.length === 1 ? "" : "s"} open`);
  if (overdue.length) parts.push(`${overdue.length} overdue`);
  if (undated.length) parts.push(`${undated.length} with no date`);
  return parts;
}

/** What this person should pick up next — the plan seen from one seat. */
export function yourNext(state: AppState, event: JollimoEvent, profileId: string, todayISO: string) {
  const caps = getCapabilities(state, event.id, profileId);
  const member = state.members.find((item) => item.eventId === event.id && item.profileId === profileId);
  if (!member) return [];
  return state.responsibilities
    .filter((item) => item.eventId === event.id && item.status !== "done")
    .filter((item) => item.assigneeMemberId === member.id && caps.has("view_event"))
    .sort((a, b) => (dueDateOf(a, event) || "9999").localeCompare(dueDateOf(b, event) || "9999"))
    .slice(0, 3)
    .map((job) => {
      const due = dueDateOf(job, event);
      return { ...job, dueDate: due, overdue: Boolean(due && due < todayISO) };
    });
}
