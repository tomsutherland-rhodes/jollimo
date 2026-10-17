import Link from "next/link";

// A page that is not here, said in the app's own voice.
//
// The app produces these on purpose: a party's /packing is a 404 rather than an empty page, and a link
// to an event that is not yours is the same answer as one that does not exist. Next's default page
// says "This page could not be found" in a font from nowhere, which reads like the app fell over
// rather than like the app being definite about something.

export default function NotFound() {
  return (
    <main className="min-h-screen px-6 md:px-20 py-16 max-w-2xl mx-auto w-full">
      <p className="eyebrow text-accent">Not here</p>
      <h1 className="display text-4xl md:text-5xl mt-6 mb-5">That page is not there.</h1>

      <p className="text-lg text-ink-soft mb-8">
        Which is sometimes on purpose — a party has no packing list, and somebody else&apos;s event is
        the same as one that does not exist. If you were sent here by a link, it is worth asking for a
        fresh one.
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <Link className="btn btn-accent" href="/">
          Your plans
        </Link>
        <Link className="btn" href="/events">
          Your events
        </Link>
      </div>
    </main>
  );
}
