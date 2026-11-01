import Link from "next/link";
import { createHash } from "node:crypto";
import { InviteAccept } from "@/components/auth/InviteAccept";
import { getCurrentUser, getSupabaseService } from "@/lib/supabase/server";
import { supabaseConfigured } from "@/lib/env";

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!supabaseConfigured) {
    return (
      <main className="page page-narrow">
        <div className="not-found">
          <h1>Cloud invites aren’t configured.</h1>
          <p>This invitation belongs to a Supabase-backed Jollimo workspace. The local demo uses simulated invitations.</p>
          <Link className="btn btn-primary btn-sm" href="/">Back to the demo</Link>
        </div>
      </main>
    );
  }

  const service = getSupabaseService();
  const { data: invitation } = await service
    .from("invitations")
    .select("id,email,event_id,accepted_at,revoked_at,expires_at")
    .eq("token_hash", hashToken(token))
    .maybeSingle();

  if (!invitation || invitation.revoked_at || invitation.accepted_at || new Date(invitation.expires_at).getTime() < Date.now()) {
    return (
      <main className="page page-narrow">
        <div className="not-found">
          <h1>This invitation isn’t available.</h1>
          <p>It may have been used, revoked or expired. Ask the organiser for a fresh one.</p>
          <Link className="btn btn-primary btn-sm" href="/">Go to Jollimo</Link>
        </div>
      </main>
    );
  }

  const { user } = await getCurrentUser();
  return (
    <main className="page page-narrow">
      <div className="auth-shell">
        <p className="eyebrow">Invitation</p>
        <h1 className="display">One plan.<br /><em>Your part in it.</em></h1>
        <p className="page-lede" style={{ marginBottom: 24 }}>
          This invitation is for <strong>{invitation.email}</strong>. Sign in with that address to accept and see the event.
        </p>
        {user ? (
          <InviteAccept token={token} email={user.email ?? ""} />
        ) : (
          <Link className="btn btn-primary" href={`/signin?next=${encodeURIComponent(`/invite/${token}`)}`}>Sign in to accept</Link>
        )}
      </div>
    </main>
  );
}
