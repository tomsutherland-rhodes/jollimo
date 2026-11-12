import type { JollimoEvent, Responsibility } from "./types";

// THE DATE OF A JOB.
//
// A job is either due on a fixed day, or due at a distance from the plan's first day — "two weeks before". The second
// form is what makes a plan survive a date change: move the plan and every relative deadline moves with it, because
// the date is derived rather than stored.
//
// One function answers "when is this due?", and everybody asks it. Nothing else may do the arithmetic.

const DAY = 86_400_000;

export function shiftISO(iso: string, days: number): string {
  const time = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(time)) return iso;
  return new Date(time + days * DAY).toISOString().slice(0, 10);
}

/** The date a job is actually due: derived when it is relative, stored when it is fixed. */
export function dueDateOf(job: Pick<Responsibility, "dueDate" | "dueOffsetDays">, event: Pick<JollimoEvent, "startDate">): string {
  if (job.dueOffsetDays === null || job.dueOffsetDays === undefined) return job.dueDate || "";
  return shiftISO(event.startDate, job.dueOffsetDays);
}

export function isOverdue(
  job: Pick<Responsibility, "dueDate" | "dueOffsetDays" | "status">,
  event: Pick<JollimoEvent, "startDate">,
  todayISO: string,
): boolean {
  if (job.status === "done") return false;
  const due = dueDateOf(job, event);
  return Boolean(due && due < todayISO);
}

/** How a relative deadline reads: "2 weeks before the day", "on the day", "2 days after". */
export function offsetLabel(days: number): string {
  if (days === 0) return "on the day";
  const abs = Math.abs(days);
  const unit = abs % 7 === 0 ? { size: abs / 7, word: abs === 7 ? "week" : "weeks" } : { size: abs, word: abs === 1 ? "day" : "days" };
  const amount = `${unit.size} ${unit.word}`;
  return days < 0 ? `${amount} before` : `${amount} after`;
}

/** The choices a person actually makes when setting a deadline, in the order they occur to them. */
export const OFFSET_CHOICES: { value: number | null; label: string }[] = [
  { value: null, label: "A fixed date" },
  { value: -28, label: "4 weeks before the day" },
  { value: -14, label: "2 weeks before the day" },
  { value: -7, label: "1 week before the day" },
  { value: -3, label: "3 days before the day" },
  { value: -1, label: "The day before" },
  { value: 0, label: "On the day" },
  { value: 1, label: "The day after" },
  { value: 7, label: "A week after" },
];
