import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/store";
import { toPlannerEvent } from "@/lib/events";
import type { Event as EventRow } from "@/lib/store";
import { ownerForEvent } from "@/lib/members";
import { sendMail, mailReady } from "@/lib/mail";
import { awaitingPeople, openQuestions } from "@/lib/planner/answers";
import { tripFor } from "@/lib/planner/fromEvent";
import { appUrl } from "@/lib/url";

// ONE SHORT LETTER A DAY, AND ONLY WHEN THERE IS SOMETHING TO SAY.
//
// This is the re-entry hook: the organiser does not open Jollimo every day, and a plan with four unanswered
// questions is exactly the thing they would open it for. What it is NOT is a growth email. It goes to the
// owner only, it names one number and who is holding it up, it carries no marketing, and it is silent when
// the plan is settled — because the day somebody's trip is fully planned is the day they should stop hearing
// from us.
//
// Cron, not a scheduler: Vercel calls this once a day with `Authorization: Bearer $CRON_SECRET`, and the
// secret is the only thing standing between the internet and somebody's inbox. Without it configured the
// route refuses everything rather than sending to the world, which is the right way round for a mistake.

export const dynamic = "force-dynamic";

function authorised(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  return header === `Bearer ${secret}`;
}

export async function GET(request: NextRequest) {
  if (!authorised(request)) {
    return NextResponse.json({ ok: false, why: "not-authorised" }, { status: 401 });
  }
  if (!mailReady()) {
    return NextResponse.json({ ok: false, why: "no-mail" }, { status: 200 });
  }

  const store = await getStore();
  const rows = (await store.list("events", {})) as EventRow[];

  let sent = 0;
  let silent = 0;
  const skipped: string[] = [];

  for (const row of rows) {
    const event = toPlannerEvent(row);
    const trip = tripFor(event);
    const waiting = openQuestions(trip);
    if (waiting === 0) {
      silent++;
      continue;
    }

    const owner = await ownerForEvent(event.id);
    if (!owner?.email) {
      skipped.push(event.id);
      continue;
    }

    const who = awaitingPeople(trip)
      .slice(0, 3)
      .map((person) => `${person.name} (${person.count})`)
      .join(", ");
    const link = `${appUrl()}/e/${event.id}/board`;
    const one = waiting === 1;

    const result = await sendMail({
      to: owner.email,
      subject: `${waiting} ${one ? "answer" : "answers"} to go on ${event.name}`,
      text: [
        `${event.name} is waiting on ${waiting} ${one ? "answer" : "answers"}.`,
        ``,
        who ? `Who is holding it up: ${who}.` : "",
        ``,
        `Open the plan: ${link}`,
        ``,
        `Everybody's own link is on the People page — send one, and their answer lands on the plan.`,
        ``,
        `You get this once a day, only while the plan has questions left. When there are none, it stops.`,
        ``,
        `— Jollimo`,
      ]
        .filter((line) => line !== "")
        .join("\n"),
    });

    if (result.ok) sent++;
    else skipped.push(`${event.id}: ${result.why}`);
  }

  return NextResponse.json({ ok: true, sent, settled: silent, skipped });
}
