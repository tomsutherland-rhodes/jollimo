"use client";

import Link from "next/link";
import { useEffect } from "react";

// When something breaks, it says so in Jollimo's voice.
//
// The store THROWS on any database error, by design (src/lib/store/supabase.ts), so a Supabase blip, a
// refused write or a thrown render all land here. Without this file that meant Next's own error page:
// no sentence, no way back, and nothing to say that the thing was Jollimo at all. What somebody needs
// at that moment is three things — that nothing was half-saved, that it is not their fault, and a way
// to try again.
//
// The message goes to the console rather than the page. A stack trace is not a sentence for a person
// planning a party; the digest is the part that helps us, and it is shown quietly.

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="min-h-screen px-6 md:px-20 py-16 max-w-2xl mx-auto w-full">
      <p className="eyebrow text-accent">Something went wrong</p>
      <h1 className="display text-4xl md:text-5xl mt-6 mb-5">That did not go through.</h1>

      <p className="text-lg text-ink-soft mb-3">
        Nothing on your plan was changed. The app would rather stop than save half of something.
      </p>
      <p className="text-ink-soft mb-8">
        Try again in a moment. If it keeps happening, reply to any email from us and a person answers —
        the code below is what tells them where it happened.
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-accent" type="button" onClick={() => reset()}>
          Try again
        </button>
        <Link className="btn" href="/">
          Your plans
        </Link>
      </div>

      {error.digest ? <p className="text-sm text-muted mt-8">Code: {error.digest}</p> : null}
    </main>
  );
}
