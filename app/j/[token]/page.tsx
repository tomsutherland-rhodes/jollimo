import { createClient } from "@supabase/supabase-js";
import Link from "next/link";
import type { Metadata } from "next";
import { AcceptLink } from "./AcceptLink";

// OPENING AN INVITATION LINK.
//
// Somebody was sent a link because they are helping. This page says what they are helping with, and what they will be
// able to do — then either adds them to the plan (if they are already signed in) or sends them to sign in with the
// link kept, so nothing is lost on the way round.
//
// The page is public because an invitation is; the *join* is not, because an organiser is a person with an identity.

export const dynamic = "force-dynamic";

interface Invite {
  event: { slug: string; title: string; summary: string | null; startDate: string; endDate: string; location: string | null };
  role: { name: string; description: string | null };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function fetchInvite(token: string): Promise<Invite | null> {
  if (!UUID.test(token)) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase.rpc("public_invite_link", { p_token: token });
  if (error || !data) return null;
  return data as Invite;
}

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const invite = await fetchInvite(token);
  if (!invite) return { title: "Invitation — Jollimo", robots: { index: false, follow: false } };
  return { title: `${invite.event.title} — you are invited to help`, description: invite.event.summary ?? undefined, robots: { index: false, follow: false } };
}

function when(invite: Invite) {
  const format = (value: string) =>
    new Date(`${value}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return invite.event.startDate === invite.event.endDate
    ? format(invite.event.startDate)
    : `${format(invite.event.startDate)} to ${format(invite.event.endDate)}`;
}

export default async function InviteLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await fetchInvite(token);

  if (!invite) {
    return (
      <main className="page page-narrow">
        <div className="not-found">
          <p className="eyebrow">Invitation</p>
          <h1 className="display">This link no longer works.</h1>
          <p>It may have been revoked, or replaced by a newer one. Ask the person who sent it for another.</p>
          <Link className="btn btn-outline btn-sm" href="/">Go to Jollimo</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="page page-narrow invite-page">
      <header className="rsvp-head">
        <p className="eyebrow">You are invited to help</p>
        <h1 className="display">{invite.event.title}</h1>
        <p className="rsvp-when">
          {when(invite)}
          {invite.event.location ? ` · ${invite.event.location}` : ""}
        </p>
        {invite.event.summary ? <p className="rsvp-summary">{invite.event.summary}</p> : null}
      </header>

      <section className="card invite-role">
        <p className="micro">Your role</p>
        <h2>{invite.role.name}</h2>
        {invite.role.description ? <p>{invite.role.description}</p> : null}
        <p className="form-hint">
          That is what you will be able to do on this plan. The owner stays the owner; you can be given more later.
        </p>
      </section>

      <AcceptLink token={token} slug={invite.event.slug} />

      <footer className="rsvp-foot">
        <p>Sent through <strong>Jollimo</strong> — one plan, everybody in it.</p>
        <Link href={`/p/${invite.event.slug}`} className="btn btn-ghost btn-sm">Look at the plan first</Link>
      </footer>
    </main>
  );
}
