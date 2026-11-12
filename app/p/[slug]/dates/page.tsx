import { createClient } from "@supabase/supabase-js";
import Link from "next/link";
import type { Metadata } from "next";
import { DatePollForm } from "./DatePollForm";

// FINDING THE DATE, WITHOUT AN ACCOUNT.
//
// Every group event begins with "can you do the 14th?" in a group chat, and the chat does it badly: answers scroll away,
// nobody knows who has answered, and the person asking counts yeses by hand. This is the same conversation with a
// shape — three or four candidate dates, one answer each, and a tally that sorts itself.
//
// The voter's identity is a uuid generated in this browser and kept there. That is enough to change your own answer
// and not enough to be anybody else.

export const dynamic = "force-dynamic";

interface Poll {
  event: { slug: string; title: string; location: string | null };
  options: {
    id: string;
    startsOn: string;
    endsOn: string;
    note: string | null;
    yes: number;
    maybe: number;
    no: number;
    mine: "yes" | "maybe" | "no" | null;
  }[];
}

async function fetchPoll(slug: string): Promise<Poll | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase.rpc("public_date_poll", { p_slug: slug, p_voter: null });
  if (error || !data) return null;
  return data as Poll;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const poll = await fetchPoll(slug);
  if (!poll) return { title: "Find a date — Jollimo" };
  return { title: `Which date suits you? — ${poll.event.title}`, description: poll.event.location ?? undefined };
}

export default async function DatePollPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const poll = await fetchPoll(slug);

  if (!poll) {
    return (
      <main className="page page-narrow">
        <div className="not-found">
          <p className="eyebrow">Date poll</p>
          <h1 className="display">This poll isn’t open.</h1>
          <p>The plan may have settled on a date, or the person running it has closed the poll. Ask them for a new link.</p>
          <Link className="btn btn-outline btn-sm" href="/">Go to Jollimo</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="page page-narrow poll">
      <header className="poll-head">
        <p className="eyebrow">Which date suits you?</p>
        <h1 className="display">{poll.event.title}</h1>
        <p className="rsvp-when">
          {poll.options.length} {poll.options.length === 1 ? "date" : "dates"} to choose between
          {poll.event.location ? ` · ${poll.event.location}` : ""}
        </p>
      </header>

      <DatePollForm slug={slug} options={poll.options} />

      <footer className="rsvp-foot">
        <p>
          Sent through <strong>Jollimo</strong>. No account needed; this link remembers your answers, so you can change
          them any time.
        </p>
        <Link href={`/p/${poll.event.slug}`} className="btn btn-ghost btn-sm">See the plan</Link>
      </footer>
    </main>
  );
}
