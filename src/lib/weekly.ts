import type { Event, Person, SeatKey } from "@/lib/types";
import { getStore } from "@/lib/store";
import { daysToGo, dueLabel, dayNumber, daySpan, isFinished } from "@/lib/dates";
import { appUrl, sendMessage } from "@/lib/mail";
import { statusFor } from "@/lib/status";
import { seatLabelLower } from "@/lib/seats";
import { chatAll } from "@/lib/chat";
import { liveSteps, stepHref } from "@/lib/steps";

// Monday morning. Joe does not come to the site. The site goes to Joe.
// One email per person per event. The sentence, then the three things, each with its link.

export interface WeeklyResult {
  eventId: string;
  eventName: string;
  to: string;
  status: string;
}

export async function weeklyForEvent(eventId: string, onlyEmail?: string): Promise<WeeklyResult[]> {
  const store = await getStore();
  const event = await store.get("events", eventId);
  if (!event || event.closedAt) return [];
  const toGo = daysToGo(event.date);
  if (toGo < -14 && isFinished(event.date, event.endDate)) return [];
  const w = { eventId };
  const [seats, people, steps, money, guests, account, allChoices, room] = await Promise.all([
    store.list("seats", w),
    store.list("people", w),
    store.list("steps", w).then(liveSteps),
    store.list("money_lines", w),
    store.list("guests", w),
    store.get("accounts", event.accountId),
    store.list("weekly_choices", w),
    chatAll(eventId),
  ]);
  const { chat, reads } = room;

  // Who gets one. The owner sees everything. A seat holder sees their seats.
  const recipients: { name: string; email: string; seats?: SeatKey[]; userId: string }[] = [];
  if (account?.email) recipients.push({ name: account.name || "there", email: account.email.toLowerCase(), userId: account.id });
  for (const p of people.filter((p: Person) => p.role === "seat" && p.email)) {
    const mine = seats.filter((s) => s.mode !== "off" && s.personIds.includes(p.id)).map((s) => s.key);
    if (mine.length === 0) continue;
    if (recipients.some((r) => r.email === p.email.toLowerCase())) continue;
    recipients.push({ name: p.name, email: p.email.toLowerCase(), seats: mine, userId: p.userId ?? "" });
  }

  const out: WeeklyResult[] = [];
  for (const r of recipients) {
    if (onlyEmail && r.email !== onlyEmail.toLowerCase()) continue;
    // Each person gets the week they chose, not the week Jollimo would have picked for them.
    const mine = allChoices.filter((c) => c.userId === r.userId);
    const st = statusFor(event, steps, seats, money, guests, toGo, r.seats, mine);
    const base = `${appUrl()}/e/${event.id}`;
    const things = st.three
      .map((s, i) => `${i + 1}. ${s.title}${s.dueDay > toGo ? " (late)" : ` by ${dueLabel(s.dueDay, event.date)}`}\n   ${base}/${stepHref(event, s.link) ?? "steps"}`)
      .join("\n\n");
    const seatLine = r.seats ? `You are ${r.seats.map((k) => seatLabelLower(seats, k)).join(" and ")}.` : "";
    const dayOf = dayNumber(event.date, event.endDate);
    const dayCount = daySpan(event.date, event.endDate);
    const when = dayOf !== null && dayCount > 1 ? `Day ${dayOf} of ${dayCount}.` : toGo === 0 ? "Today." : toGo === 1 ? "Tomorrow." : toGo > 0 ? `${toGo} days to go.` : "It has happened.";
    // Anything said in the chat since this person last opened it, or the last week if they have
    // never opened it. Compared as dates: Postgres and this app write timestamps differently.
    const readAt = reads.find((x) => x.userId === r.userId)?.lastReadAt;
    const since = readAt ? new Date(readAt).getTime() : Date.now() - 7 * 24 * 60 * 60 * 1000;
    const fresh = chat.filter((c) => new Date(c.createdAt).getTime() > since).length;
    const room = fresh > 0 ? `${fresh} new message${fresh === 1 ? "" : "s"} in the chat.\n${base}/chat\n\n` : "";
    const body = `Hello ${r.name.split(" ")[0]},\n\n${event.name}. ${when} ${seatLine}\n\n${st.line}\n\n${things ? `This week.\n\n${things}` : "Nothing to do this week."}\n\n${room}${base}\n\nJollimo`;
    const msg = await sendMessage({
      eventId: event.id,
      kind: "reminder",
      toName: r.name,
      toEmail: r.email,
      subject: `${event.name}. ${toGo > 0 ? `${toGo} days.` : when} ${st.tone === "fine" ? "On track." : st.tone === "late" ? "One thing today." : "This week."}`,
      body,
      link: base,
    });
    out.push({ eventId: event.id, eventName: event.name, to: r.email, status: msg.status });
  }
  return out;
}

// Every live-ish event on the site. Called by the Monday job.
export async function weeklyForAll(): Promise<WeeklyResult[]> {
  const store = await getStore();
  const events = await store.list("events", {});
  const results: WeeklyResult[] = [];
  for (const e of events as Event[]) {
    if (e.closedAt) continue;
    results.push(...(await weeklyForEvent(e.id)));
  }
  return results;
}
