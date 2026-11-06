import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/supabase/server";
import { appUrl } from "@/lib/env";

// A DIAGNOSTIC FOR "ADDING SOMEBODY DOES NOTHING".
//
// The invite route fails before it writes anything, so the database looks untouched and the person pressing the
// button learns nothing. This walks the same steps the route walks, in order, and reports where it stops — with
// the actual server-side state rather than a guess.
//
// Open /api/invite-doctor?eventId=<id> while signed in. It creates nothing.
export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const eventId = url.searchParams.get("eventId") ?? "";

  const report: Record<string, unknown> = {
    stage: "start",
    resendKeyPresent: Boolean(process.env.RESEND_API_KEY),
    resendFrom: process.env.RESEND_FROM ?? null,
    appUrl: appUrl(),
    publicAppUrlPresent: Boolean(process.env.NEXT_PUBLIC_APP_URL),
    secretKeyPresent: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    anonKeyPresent: Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  };

  const { supabase, user } = await getCurrentUser();
  report.stage = "session";
  report.signedIn = Boolean(user);
  report.email = user?.email ?? null;
  if (!supabase || !user) {
    report.verdict = "No session on the server: the invite route would answer 401 before touching the database.";
    return NextResponse.json(report, { status: 200 });
  }

  // What can this session see?
  const events = await supabase.from("events").select("id, title, slug, owner_id").order("created_at");
  report.stage = "events";
  report.events = (events.data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    slug: row.slug,
    isOwner: row.owner_id === user.id,
  }));
  report.eventsError = events.error?.message ?? null;

  const target = eventId || (events.data ?? [])[0]?.id;
  report.eventId = target ?? null;
  if (!target) {
    report.verdict = "This session can see no events at all, so any invite has nothing to attach to.";
    return NextResponse.json(report, { status: 200 });
  }

  const roles = await supabase.from("roles").select("id, name, is_owner").eq("event_id", target);
  report.stage = "roles";
  report.roles = (roles.data ?? []).map((row) => ({ id: row.id, name: row.name, isOwner: row.is_owner }));
  report.rolesError = roles.error?.message ?? null;

  const nonOwner = (roles.data ?? []).find((row) => !row.is_owner);
  report.choosableRole = nonOwner ? { id: nonOwner.id, name: nonOwner.name } : null;
  if (!nonOwner) {
    report.verdict = "No non-owner role is readable, so the dialog has no role to send and the route answers 400.";
    return NextResponse.json(report, { status: 200 });
  }

  const [members, pending] = await Promise.all([
    supabase.from("event_members").select("id", { count: "exact", head: true }).eq("event_id", target),
    supabase
      .from("invitations")
      .select("id", { count: "exact", head: true })
      .eq("event_id", target)
      .is("accepted_at", null)
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString()),
  ]);
  report.stage = "counts";
  report.memberCount = members.count ?? null;
  report.pendingCount = pending.count ?? null;
  report.countsError = members.error?.message ?? pending.error?.message ?? null;
  if ((members.count ?? 0) + (pending.count ?? 0) >= 10) {
    report.verdict = "The ten-organiser cap is reached for this plan.";
    return NextResponse.json(report, { status: 200 });
  }

  // Would the insert pass? Write a probe row and take it straight back out. If RLS refuses, this is where the
  // route stops with a 403 and the real Postgres message.
  const probeEmail = `probe+${Date.now()}@example.com`;
  const insert = await supabase
    .from("invitations")
    .insert({
      event_id: target,
      email: probeEmail,
      role_id: nonOwner.id,
      token_hash: `probe${Date.now()}`,
      invited_by: user.id,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    })
    .select("id")
    .single();
  report.stage = "insert";
  report.insertOk = Boolean(insert.data?.id);
  report.insertError = insert.error ? { message: insert.error.message, code: insert.error.code, details: insert.error.details } : null;
  if (insert.data?.id) {
    await supabase.from("invitations").delete().eq("id", insert.data.id);
    report.insertCleanedUp = true;
  }

  report.verdict = insert.error
    ? "The invitation insert is refused — this is the wall. The code above is what the route turns into a 403."
    : "Everything the route needs works: session, roles, counts and insert. If the dialog still does nothing, the fault is in the browser, not the server.";
  return NextResponse.json(report, { status: 200 });
}
