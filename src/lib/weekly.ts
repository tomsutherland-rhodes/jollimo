import type { Event, Person, SeatKey } from "@/lib/types";
import { getStore } from "@/lib/store";
import { daysToGo, dueLabel } from "@/lib/dates";
import { appUrl, sendMessage } from "@/lib/mail";
import { statusFor } from "@/lib/status";
import { SEATS } from "@/lib/knowledge";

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
  if (toGo < -14) return [];
  const w = { eventId };
  const [seats, people, steps, money, guests, account] = await Promise.all([
    store.list("seats", w),
    store.list("people", w),
    store.list("steps", w),
    store.list("money_lines", w),
    store.list("guests", w),
    store.get("accounts", event.accountId),
  ]);

  // Who gets one. The owner sees everything. A seat holder sees their seats.
  const recipients: { name: string; email: string; seats?: SeatKey[] }[] = [];
  if (account?.email) recipients.push({ name: account.name || "there", email: account.email.toLowerCase() });
  for (const p of people.filter((p: Person) => p.role === "seat" && p.email)) {
    const mine = seats.filter((s) => s.enabled && s.personIds.includes(p.id)).map((s) => s.key);
    if (mine.length === 0) continue;
    if (recipients.some((r) => r.email === p.email.toLowerCase())) continue;
    recipients.push({ name: p.name, email: p.email.toLowerCase(), seats: mine });
  }

  const out: WeeklyResult[] = [];
  for (const r of recipients) {
    if (onlyEmail && r.email !== onlyEmail.toLowerCase()) continue;
    const st = statusFor(event, steps, seats, money, guests, toGo, r.seats);
    const base = `${appUrl()}/e/${event.id}`;
    const things = st.three
      .map((s, i) => `${i + 1}. ${s.title}${s.dueDay > toGo ? " (late)" : ` by ${dueLabel(s.dueDay, event.date)}`}\n   ${base}${s.link ? "/" + s.link : "/steps"}`)
      .join("\n\n");
    const seatLine = r.seats ? `You are ${r.seats.map((k) => SEATS[k].name.toLowerCase()).join(" and ")}.` : "";
    const when = toGo === 0 ? "Today." : toGo === 1 ? "Tomorrow." : toGo > 0 ? `${toGo} days to go.` : "It has happened.";
    const body = `Hello ${r.name.split(" ")[0]},\n\n${event.name}. ${when} ${seatLine}\n\n${st.line}\n\n${things ? `This week.\n\n${things}` : "Nothing to do this week."}\n\n${base}\n\nJollimo`;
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
