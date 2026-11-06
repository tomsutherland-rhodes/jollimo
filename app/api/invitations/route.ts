import { NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { Resend } from "resend";
import { getCurrentUser } from "@/lib/supabase/server";
import { appUrl } from "@/lib/env";

export const runtime = "nodejs";

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function POST(request: Request) {
  const resendKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM || "Jollimo <hello@jollimo.com>";
  if (!resendKey) return NextResponse.json({ error: "Resend is not configured." }, { status: 503 });

  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) return NextResponse.json({ error: "Sign in to invite an organiser.", signIn: "/signin" }, { status: 401 });

  const body = await request.json().catch(() => null) as { eventId?: string; email?: string; name?: string; roleId?: string } | null;
  const eventId = body?.eventId?.trim();
  const email = body?.email?.trim().toLowerCase();
  const roleId = body?.roleId?.trim();
  if (!eventId || !email || !roleId || !email.includes("@")) {
    return NextResponse.json({ error: "Event, email and role are required." }, { status: 400 });
  }

  const { data: role } = await supabase
    .from("roles")
    .select("id")
    .eq("id", roleId)
    .eq("event_id", eventId)
    .maybeSingle();
  if (!role) return NextResponse.json({ error: "That role does not belong to this event." }, { status: 400 });

  const [{ count: memberCount }, { count: pendingCount }] = await Promise.all([
    supabase.from("event_members").select("id", { count: "exact", head: true }).eq("event_id", eventId),
    supabase.from("invitations").select("id", { count: "exact", head: true })
      .eq("event_id", eventId).is("accepted_at", null).is("revoked_at", null).gt("expires_at", new Date().toISOString()),
  ]);
  if ((memberCount ?? 0) + (pendingCount ?? 0) >= 10) {
    return NextResponse.json({ error: "This event has reached its 10-organiser limit." }, { status: 400 });
  }

  // RLS enforces manage_people. The invitation is only created if the caller
  // can see the event and has the capability.
  const token = randomBytes(32).toString("base64url");
  const { data: invitation, error } = await supabase.from("invitations").insert({
    event_id: eventId,
    email,
    role_id: roleId,
    token_hash: hashToken(token),
    invited_by: user.id,
    expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  }).select("id").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 403 });

  const link = `${appUrl()}/invite/${token}`;
  const resend = new Resend(resendKey);
  const { error: mailError } = await resend.emails.send({
    from,
    to: email,
    subject: "You’re invited to a Jollimo plan",
    text: `You’ve been invited to help plan an event on Jollimo.\n\nOpen your invitation: ${link}\n\nThis link expires in 7 days.`,
    html: `<div style="font-family:Georgia,serif;color:#23281c;background:#fbf8ef;padding:32px">
      <h1 style="font-size:34px;margin:0 0 12px">You’re invited.</h1>
      <p style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#666c57">Someone has asked you to help plan an event on Jollimo. One link, one role, one calm plan.</p>
      <p style="margin:24px 0"><a href="${link}" style="background:#4f5f32;color:#fbf8ef;padding:12px 18px;border-radius:8px;text-decoration:none;font-family:Arial,sans-serif;font-size:14px">Open the invitation</a></p>
      <p style="font-family:Arial,sans-serif;font-size:12px;color:#666c57">This link expires in 7 days. If you weren’t expecting it, you can ignore this email.</p>
    </div>`,
  });
  if (mailError) {
    // THE INVITATION IS THE THING; THE EMAIL IS ONLY HOW IT TRAVELS.
    //
    // This used to delete the invitation and answer 502 with "try again", so a failing mailer produced nothing at
    // all: no invitation, no person added, no reason. Deleting the invitation to punish the postman is backwards —
    // the link is still perfectly good, and the person who wanted to invite somebody can send it themselves in ten
    // seconds if we hand it over.
    return NextResponse.json({
      ok: true,
      invitationId: invitation.id,
      emailed: false,
      link,
      emailError: mailError.message || "The mail service refused the message.",
    });
  }

  return NextResponse.json({ ok: true, invitationId: invitation.id, emailed: true, link });
}
