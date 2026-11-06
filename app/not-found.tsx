import Link from "next/link";

// A wrong address used to look like the sign-in page, which left people unsure whether they had mistyped, been
// signed out, or been refused. This says what happened, offers the two things worth doing, and nothing else.
export default function NotFound() {
  return (
    <main className="page page-narrow">
      <div className="not-found">
        <p className="eyebrow">404</p>
        <h1 className="display">This page isn’t here.</h1>
        <p>
          The address may have been mistyped, or the plan may no longer be shared by link. Nothing is broken on your
          side.
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 18 }}>
          <Link className="btn btn-primary btn-sm" href="/">Back to the plans</Link>
          <Link className="btn btn-outline btn-sm" href="/signin">Sign in</Link>
        </div>
      </div>
    </main>
  );
}
