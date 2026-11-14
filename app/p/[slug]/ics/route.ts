import { createClient } from "@supabase/supabase-js";
import { buildIcs, type IcsPlan } from "@/lib/ics";

// /p/<slug>/ics — the plan as a calendar file.
//
// Public for the same reason the plan page is: if the owner chose to share it, the calendar is part of sharing it. It
// carries exactly what the public page carries and nothing else — no emails, no ids, no money.

export const dynamic = "force-dynamic";

interface PublicPlan {
  event: {
    slug: string;
    title: string;
    summary: string | null;
    location: string | null;
    startDate: string;
    endDate: string | null;
    startTime: string | null;
    endTime: string | null;
    timezone: string;
    allDay: boolean;
  };
  tasks?: { title: string; startsAt: string; endsAt: string; kind: string; owner: string | null }[];
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return new Response("Not available", { status: 404 });

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase.rpc("public_plan", { p_slug: slug });
  if (error || !data) return new Response("Not found", { status: 404 });

  const plan = data as PublicPlan;
  const self = new URL(_request.url).origin;

  const ics: IcsPlan = {
    slug: plan.event.slug,
    title: plan.event.title,
    summary: plan.event.summary,
    location: plan.event.location,
    startDate: plan.event.startDate,
    endDate: plan.event.endDate ?? plan.event.startDate,
    startTime: plan.event.startTime,
    endTime: plan.event.endTime,
    timeZone: plan.event.timezone,
    allDay: plan.event.allDay,
    tasks: (plan.tasks ?? []).map((task) => ({
      title: task.title,
      startsAt: task.startsAt,
      endsAt: task.endsAt,
      kind: task.kind,
      owner: task.owner,
    })),
  };

  return new Response(buildIcs(ics), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slug}.ics"`,
      // `self` is included so a calendar app understands where the file came from; it is also why this is not cached.
      "Link": `<${self}/p/${slug}>; rel="alternate"`,
      "Cache-Control": "no-store",
    },
  });
}
