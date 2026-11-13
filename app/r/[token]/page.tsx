import { createClient } from "@supabase/supabase-js";
import Link from "next/link";
import type { Metadata } from "next";
import { RsvpForm } from "./RsvpForm";

// AN RSVP THAT NEEDS NOTHING.
//
// The person opening this link is coming to something. They are not a user, they will not make an account, and they do
// not want to read a dashboard — they want to say yes, how many of them there are, and whether anybody cannot eat fish.
//
// The link is the credential, and it is a uuid: unguessable, revocable by regenerating the row, and worth nothing to
// anybody who does not have it. Everything on the page comes from public_guest(), which returns one guest and one
// plan and refuses when the token is unknown.

export const dynamic = "force-dynamic";

interface Payload {
  guest: { name: string; status: "invited" | "confirmed" | "declined" | "maybe"; partySize: number; dietary: string | null };
  event: {
    slug: string;
    title: string;
    summary: string | null;
    location: string | null;
    startDate: string;
    endDate: string;
    startTime: string | null;
    endTime: string | null;
    allDay: boolean;
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function fetchGuest(token: string): Promise<Payload | null> {
  if (!UUID.test(token)) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase.rpc("public_guest", { p_token: token });
  if (error || !data) return null;
  return data as Payload;
}

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const payload = await fetchGuest(token);
  if (!payload) return { title: "Invitation — Jollimo", robots: { index: false, follow: false } };
  return { title: `${payload.event.title} — are you coming?`, description: payload.event.summary ?? undefined, robots: { index: false, follow: false } };
}

function longDate(value: string) {
  return new Date(`${value}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default async function RsvpPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const payload = await fetchGuest(token);

  if (!payload) {
    return (
      <main className="page page-narrow">
        <div className="not-found">
          <p className="eyebrow">Invitation</p>
          <h1 className="display">This link isn’t valid.</h1>
          <p>It may have been replaced, or the person who sent it may have removed you from the list. Ask them for a new one.</p>
          <Link className="btn btn-outline btn-sm" href="/">Go to Jollimo</Link>
        </div>
      </main>
    );
  }

  const { guest, event } = payload;
  const when = event.startDate === event.endDate ? longDate(event.startDate) : `${longDate(event.startDate)} to ${longDate(event.endDate)}`;
  const time = event.allDay ? "All day" : [event.startTime?.slice(0, 5), event.endTime?.slice(0, 5)].filter(Boolean).join("–");

  return (
    <main className="page page-narrow rsvp">
      <header className="rsvp-head">
        <p className="eyebrow">You’re invited</p>
        <h1 className="display">{event.title}</h1>
        <p className="rsvp-when">
          {when} · {time}
          {event.location ? ` · ${event.location}` : ""}
        </p>
        {event.summary ? <p className="rsvp-summary">{event.summary}</p> : null}
      </header>

      <RsvpForm token={token} name={guest.name} status={guest.status} partySize={guest.partySize} dietary={guest.dietary ?? ""} />

      <footer className="rsvp-foot">
        <p>
          Sent through <strong>Jollimo</strong>. You do not need an account to answer, and this link is yours alone —
          you can change your answer any time by opening it again.
        </p>
        <Link href={`/p/${event.slug}`} className="btn btn-ghost btn-sm">See the plan</Link>
      </footer>
    </main>
  );
}
