import Link from "next/link";

// A page a person can reach with no connection, saying what does and does not work. The service worker keeps this in its
// shell, so it is available precisely when it is needed.

export const metadata = {
  title: "Offline — Jollimo",
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  return (
    <main className="page page-narrow">
      <div className="not-found">
        <p className="eyebrow">No connection</p>
        <h1 className="display">What works offline.</h1>

        <div className="offline-list">
          <section>
            <h2>Readable</h2>
            <p>
              The last plan you opened, its day, its work and its people — served from this device. The banner at the top
              of the screen says when that copy was taken.
            </p>
          </section>

          <section>
            <h2>Not saved</h2>
            <p>
              Nothing you change is queued or sent later. Dragging a block, ticking a job or adding a cost while offline
              will be refused rather than appearing to work, because a change that looks saved and is not is the worst
              thing this app could do to you.
            </p>
          </section>

          <section>
            <h2>When you are back</h2>
            <p>
              Everything reloads from the plan itself. If a change was refused, make it again — it did not half-happen.
            </p>
          </section>
        </div>

        <Link className="btn btn-primary btn-sm" href="/">Back to your plans</Link>
      </div>
    </main>
  );
}
