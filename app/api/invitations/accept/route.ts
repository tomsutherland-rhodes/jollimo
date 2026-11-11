import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getCurrentUser, getSupabaseService } from "@/lib/supabase/server";

export const runtime = "nodejs";

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { token?: string } | null;
  const token = body?.token?.trim();
  if (!token) return NextResponse.json({ error: "Invitation token is missing." }, { status: 400 });

  const { user } = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to accept the invitation.", signIn: `/signin?next=/invite/${token}` }, { status: 401 });
  if (!user.email) return NextResponse.json({ error: "Your account needs an email address." }, { status: 400 });

  // Accepting writes as the service role: it must add a member row for somebody who is not yet a member, which
  // RLS cannot allow from their own token. Without the key this used to throw, so the guest saw a bare 500 at
  // the one moment the invitation was supposed to work. Say what is actually wrong instead.
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: "This deployment cannot accept invitations yet: the service-role key is not configured." },
      { status: 503 },
    );
  }

  const service = getSupabaseService();
  const { data: invitation } = await service
    .from("invitations")
    .select("id,event_id,email,role_id,accepted_at,revoked_at,expires_at")
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  if (!invitation) return NextResponse.json({ error: "This invitation link is not valid." }, { status: 404 });
  if (invitation.accepted_at) return NextResponse.json({ error: "This invitation has already been used.", eventId: invitation.event_id }, { status: 409 });
  if (invitation.revoked_at) return NextResponse.json({ error: "This invitation has been revoked." }, { status: 410 });
  if (new Date(invitation.expires_at).getTime() < Date.now()) return NextResponse.json({ error: "This invitation has expired." }, { status: 410 });
  if (String(invitation.email).toLowerCase() !== String(user.email).toLowerCase()) {
    return NextResponse.json({ error: "Sign in with the email address this invitation was sent to." }, { status: 403 });
  }

  const { data: existing } = await service
    .from("event_members")
    .select("id")
    .eq("event_id", invitation.event_id)
    .eq("profile_id", user.id)
    .maybeSingle();

  if (!existing) {
    const { data: member, error: memberError } = await service.from("event_members").insert({
      event_id: invitation.event_id,
      profile_id: user.id,
      primary_role_id: invitation.role_id,
      status: "active",
    }).select("id").single();
    if (memberError) return NextResponse.json({ error: memberError.message }, { status: 400 });
    await service.from("member_roles").insert({ member_id: member.id, role_id: invitation.role_id });
  }

  await service.from("invitations").update({ accepted_at: new Date().toISOString() }).eq("id", invitation.id);
  return NextResponse.json({ ok: true, eventId: invitation.event_id });
}
