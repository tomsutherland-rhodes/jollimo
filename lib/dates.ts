import type { JollimoEvent } from "./types";

const DAY = 86_400_000;

export function parseDate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function parseMonthKey(value: string): Date {
  const [year, month] = value.split("-").map(Number);
  return new Date(year, month - 1, 1, 12, 0, 0, 0);
}

export function addMonths(date: Date, amount: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1, 12, 0, 0, 0);
}

export function formatMonth(date: Date): string {
  return date.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

export function formatMonthShort(date: Date): string {
  return date.toLocaleDateString("en-GB", { month: "short" });
}

export function formatDayShort(value: string): string {
  return parseDate(value).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

export function formatLongDate(value: string): string {
  return parseDate(value).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function formatDateBlock(value: string): { day: string; month: string; weekday: string } {
  const date = parseDate(value);
  return {
    day: String(date.getDate()).padStart(2, "0"),
    month: date.toLocaleDateString("en-GB", { month: "short" }),
    weekday: date.toLocaleDateString("en-GB", { weekday: "short" }),
  };
}

export function formatRange(event: Pick<JollimoEvent, "dateMode" | "startDate" | "endDate" | "startTime" | "endTime" | "allDay">): string {
  if (event.startDate === event.endDate) {
    const time = event.allDay ? "All day" : `${event.startTime}–${event.endTime}`;
    return `${formatDayShort(event.startDate)} · ${time}`;
  }
  const start = parseDate(event.startDate);
  const end = parseDate(event.endDate);
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  const sameYear = start.getFullYear() === end.getFullYear();
  let days: string;
  if (sameMonth) {
    days = `${start.getDate()}–${end.getDate()} ${end.toLocaleDateString("en-GB", { month: "short", year: "numeric" })}`;
  } else if (sameYear) {
    days = `${start.getDate()} ${start.toLocaleDateString("en-GB", { month: "short" })} – ${end.getDate()} ${end.toLocaleDateString("en-GB", { month: "short", year: "numeric" })}`;
  } else {
    days = `${formatDayShort(event.startDate)} ${start.getFullYear()} – ${formatDayShort(event.endDate)} ${end.getFullYear()}`;
  }
  if (!event.allDay && event.startTime && event.endTime) return `${days} · ${event.startTime}–${event.endTime}`;
  return days;
}

export function dateInEvent(iso: string, event: Pick<JollimoEvent, "startDate" | "endDate">): boolean {
  return iso >= event.startDate && iso <= event.endDate;
}

export function monthCells(month: Date): Date[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1, 12, 0, 0, 0);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(first);
  start.setDate(first.getDate() - offset);
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
}

export function daysUntil(value: string): number {
  const target = parseDate(value).getTime();
  const today = parseDate(todayISO()).getTime();
  return Math.round((target - today) / DAY);
}

export function dueLabel(value: string): string {
  if (!value) return "No date";
  const diff = daysUntil(value);
  if (diff === 0) return "Due today";
  if (diff === 1) return "Due tomorrow";
  if (diff === -1) return "1 day overdue";
  if (diff < -1) return `${Math.abs(diff)} days overdue`;
  return `Due ${formatDayShort(value)}`;
}

export function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
