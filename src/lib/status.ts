import type { Event, Guest, MoneyLine, Seat, SeatKey, Step, WeeklyChoice } from "@/lib/types";
import { EVENT_TYPES } from "@/lib/knowledge";
import { seatLabelLower } from "@/lib/seats";
import { dayNumber, daySpan, isFinished } from "@/lib/dates";
import { planTotals, fmt } from "@/lib/money";
import { thisWeek } from "@/lib/events";
import { cap, wordsFor } from "@/lib/words";

// The first thing Joe wants to know. Am I alright? One sentence, in Jollimo's voice.
// fine means close the phone. watch means one thing to do. late means do it today.

export type Tone = "fine" | "watch" | "late" | "done";

export interface Status {
  tone: Tone;
  line: string;
  three: Step[];
}

export function statusFor(event: Event, steps: Step[], seats: Seat[], money: MoneyLine[], guests: Guest[], toGo: number, mySeats?: SeatKey[], choices?: WeeklyChoice[]): Status {
  const three = thisWeek(steps, toGo, mySeats, choices);
  if (event.closedAt) return { tone: "done", line: "This one is done and closed. The report is there whenever you want it.", three };

  // Multi-day events get their own sentence while they are on, because "it happened" is wrong on
  // the second morning of a three-day festival and the phone should still be on the day page.
  const dayOf = dayNumber(event.date, event.endDate);
  const dayCount = daySpan(event.date, event.endDate);
  if (dayOf !== null && dayCount > 1) {
    return dayOf === 1
      ? { tone: "watch", line: `Day one of ${dayCount}. Phone on the day page, running order at the top. You have done the work.`, three }
      : { tone: "watch", line: `Day ${dayOf} of ${dayCount}. Same page: today's running order, the door list, and the spares.`, three };
  }

  if (isFinished(event.date, event.endDate)) {
    const open = steps.filter((s) => !s.done && s.dueDay < 0);
    return open.length === 0
      ? { tone: "done", line: "It happened. Everything after is ticked. Close it when the last receipt is in.", three }
      : { tone: "watch", line: `It happened. ${open.length === 1 ? "One thing" : `${open.length} things`} to finish off, thank-yous and the report.`, three };
  }
  if (toGo <= 0) return { tone: "watch", line: "Today. Phone on the day page, running order at the top. You have done the work.", three };

  const open = steps.filter((s) => !s.done && s.dueDay >= 0 && (!mySeats || mySeats.includes(s.seatKey)));
  const late = open.filter((s) => s.dueDay > toGo);
  // Over budget is about the plan, so it is the event's own currency that answers it: money in
  // another currency is not part of that arithmetic and is never added to it.
  const t = planTotals(money, event.currency);
  const over = t.budgetOut > 0 && t.spent + t.promisedOut > t.budgetOut * 1.05;
  const openSeats = seats.filter((s) => s.mode !== "off" && s.personIds.length === 0);
  const firstOpen = EVENT_TYPES[event.type].firstSeats.filter((k) => openSeats.some((s) => s.key === k));
  const invited = guests.some((g) => g.invitedAt);

  if (late.length >= 3) return { tone: "late", line: `${late.length} things are late. Start with ${lower(late[0])}. Do that today and the rest follows.`, three };
  if (late.length > 0) {
    const names = late.map((s) => lower(s));
    return { tone: "late", line: late.length === 1 ? `One thing is late, ${names[0]}. Do that today and you are back on track.` : `Two things are late, ${names[0]} and ${names[1]}. Do the first today.`, three };
  }
  if (over) return { tone: "late", line: `You are over budget by ${fmt(t.spent + t.promisedOut - t.budgetOut, event.currency)}. Look at the money page before you agree anything else.`, three };
  if (toGo <= 21 && !invited && !event.isLive) return { tone: "watch", line: `Three weeks out and nobody is invited yet. ${cap(wordsFor(event.type).many)} need time to say yes. Go live and send the invitations this week.`, three };
  if (toGo <= 30 && firstOpen.length > 0) return { tone: "watch", line: `On track, but you are still holding ${seatLabelLower(seats, firstOpen[0])} yourself with a month to go. Hand it over this week.`, three };
  if (three.length === 0) return { tone: "fine", line: "Nothing to do this week. Enjoy that, it will not last.", three };
  return { tone: "fine", line: `You are on track. ${three.length === 1 ? "One thing" : three.length === 2 ? "Two things" : "Three things"} this week, and the first is ${lower(three[0])}.`, three };
}

// A template step reads "decide the menu" mid-sentence. A promise from a meeting starts with a name, so it keeps its capital.
function lower(s: Step): string {
  const t = s.title.replace(/\.$/, "");
  return s.source === "template" ? t.charAt(0).toLowerCase() + t.slice(1) : t;
}
