import type { Metadata } from "next";

// THE HOLDING PAGE.
//
// Jollimo's planning engine is retired while a new one is built, so this is the whole site for now: one
// sentence about what it is, one about where it went, and a status line. No form, no email capture, no
// countdown — a subscription box on a page with no product behind it is a promise nobody can keep yet.
//
// It is a server component with no client JavaScript at all, and the catch-all route next door serves this
// same page for every other address, so a bookmarked event link lands here instead of on a 404 while the
// rebuild happens.

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default function ComingSoon() {
  return (
    <div className="page">
      <header>
        <span className="mark">Jollimo</span>
      </header>

      <main>
        <h1>A plan everyone can see, and answer for themselves.</h1>
        <p>
          Days, people, what each thing costs and who is looking after it — for the things a group of people
          do together. A weekend away, a party, a visit from somebody you like.
        </p>
        <p>
          We have taken the old version down to build the new one properly. Same idea, new engine: one plan
          that holds the money and the people in the same place, and everybody answers for themselves
          without making an account.
        </p>

        <p className="status">
          <span className="dot" aria-hidden="true" />
          Coming soon.
        </p>
      </main>

      <footer>Jollimo is offline while we rebuild it. Nothing anyone planned has been forgotten.</footer>
    </div>
  );
}
