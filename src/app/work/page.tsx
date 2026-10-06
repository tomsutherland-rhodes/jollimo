import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getStore } from "@/lib/store";
import { accessibleEvents } from "@/lib/events";
import { liveSteps } from "@/lib/steps";
import { buildWorkers, bucketByRole, namedOnSeats, type Worker } from "@/lib/work";
import { Byline, NobodyYet, PageTitle, SeatTag } from "@/components/ui";
import { dueLabel } from "@/lib/dates";
import type { Event, Person, Seat, Step } from "@/lib/types";

interface PerEvent {
  event: Event;
  steps: Step[];
  workers: Worker[];
  seats: Seat[];
  people: Person[];
}

// The same work, read two ways: who did it, and what has not been done by anyone.
//
// The second view comes first and is given the most room on purpose. A by-person
// breakdown quietly hides the gaps — work nobody has claimed simply falls out of the
// grouping. Putting the outstanding work at the top is what stops that happening, and
// it does so without anyone having to say "you have not done your share".
export default async function Work({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  const { event: filter } = await searchParams;
  const session = await getSession();
  if (!session) redirect("/login");

  const store = await getStore();
  const events = await accessibleEvents(session);
  const shown = filter ? events.filter((e) => e.id === filter) : events;

  const perEvent: PerEvent[] = [];
  for (const ev of shown) {
    const [seats, people, steps] = await Promise.all([
      store.list("seats", { eventId: ev.id }),
      store.list("people", { eventId: ev.id }),
      store.list("steps", { eventId: ev.id }).then(liveSteps),
    ]);
    perEvent.push({ event: ev, steps, seats, people, workers: buildWorkers(ev, people, seats) });
  }

  const live = perEvent.filter((d) => d.event.closedAt === null);
  const totalOpen = live.reduce((n, d) => n + d.steps.filter((s) => !s.done).length, 0);

  return (
    <main className="min-h-screen flex flex-col gap-10 mx-auto max-w-6xl w-full px-6 md:px-20 py-8 md:py-12 overflow-hidden">
      <PageTitle
        eyebrow="Across everything you can see"
        title="Who is doing what"
        right={
          events.length > 1 ? (
            <Link href="/work" className={`btn btn-sm ${!filter ? "btn-solid" : ""}`}>All</Link>
          ) : null
        }
      />

      {events.length > 1 ? (
        <div className="flex flex-wrap gap-2 text-sm -mt-4">
          {events.map((e) => (
            <Link key={e.id} href={`/work?event=${e.id}`} className={`btn btn-sm ${filter === e.id ? "btn-solid" : ""}`}>
              {e.name}
            </Link>
          ))}
        </div>
      ) : null}

      {perEvent.length === 0 ? (
        <p className="text-muted">Nothing to show yet. Once you are in a role on an event, its work turns up here.</p>
      ) : null}

      {/* 1. The gaps. Biggest section, top of page. */}
      <section className="flex flex-col gap-8">
        <div className="rule-top">
          <h2 className="display text-3xl md:text-4xl">Still to do</h2>
          <p className="text-muted mt-2">
            {totalOpen === 0
              ? "Everything is ticked off. Nothing outstanding anywhere you can see."
              : `${totalOpen} step${totalOpen === 1 ? "" : "s"} still open across ${live.length} event${live.length === 1 ? "" : "s"}.`}
          </p>
        </div>

        {live.map((d) => {
          const buckets = bucketByRole(d.steps, d.workers, namedOnSeats(d.people, d.seats), d.seats);
          if (!buckets.length) return null;
          return (
            <div key={d.event.id} className="flex flex-col gap-4">
              <h3 className="eyebrow">
                <Link href={`/e/${d.event.id}`}>{d.event.name}</Link>
              </h3>
              <div className="rule-top">
                {buckets.map((bk) => (
                  <div key={bk.roleKey ?? "none"} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-3 border-b border-rule">
                    <span className="text-lg font-medium w-32 md:w-40 shrink">{bk.roleName}</span>
                    <span className="flex-1">
                      {bk.worker ? (
                        <Link href={`/e/${d.event.id}/steps?seat=${bk.roleKey}`} className="text-sm">
                          {bk.worker.name}
                          {bk.worker.isOwner ? " · owner" : ""}
                        </Link>
                      ) : bk.named.length ? (
                        // Named but not signed in. Not the same as nobody.
                        <span className="text-sm">
                          {bk.named.join(", ")}
                          <span className="text-muted"> · not signed in yet</span>
                        </span>
                      ) : (
                        <NobodyYet />
                      )}
                    </span>
                    <span className="text-sm text-muted">
                      {bk.open.length === 0
                        ? "all done"
                        : `${bk.open.length} open · ${bk.done.length} done`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </section>

      {/* 2. What each person actually did. Quiet, just a record. */}
      <section className="flex flex-col gap-8">
        <div className="rule-top">
          <h2 className="display text-3xl md:text-4xl">Done</h2>
          <p className="text-muted mt-2">Every step that has been ticked, and who ticked it.</p>
        </div>

        {perEvent.map((d) => {
          const people = d.workers
            .map((w) => ({ worker: w, steps: d.steps.filter((s) => s.done && s.doneByUserId === w.userId) }))
            .filter((g) => g.steps.length > 0);
          if (!people.length) return null;
          return (
            <div key={d.event.id} className="flex flex-col gap-4">
              <h3 className="eyebrow">
                <Link href={`/e/${d.event.id}`}>{d.event.name}</Link>
              </h3>
              <div className="grid md:grid-cols-12 gap-8">
                {people.map((g) => (
                  <div key={g.worker.userId} className="md:col-span-6 flex flex-col gap-2">
                    <div className="flex items-baseline gap-2">
                      <span className="font-medium text-lg">{g.worker.name}</span>
                      {g.worker.roleName ? <SeatTag seat={g.worker.roleKey!} label={g.worker.roleName} /> : null}
                      {g.worker.isOwner ? <span className="text-sm text-muted">owner</span> : null}
                    </div>
                    <div className="rule-top">
                      {g.steps
                        .slice()
                        .sort((a, z) => (z.doneAt ?? "").localeCompare(a.doneAt ?? ""))
                        .map((s) => (
                          <div key={s.id} className="py-3 border-b border-rule flex flex-col gap-1">
                            <span className="line-through">{s.title}</span>
                            <Byline worker={g.worker} at={s.doneAt} />
                            <span className="text-sm text-muted">was due {dueLabel(s.dueDay, d.event.date)}</span>
                          </div>
                        ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </section>

      {/* Steps done before attribution existed have no actor. Say so rather than hide them. */}
      {(() => {
        const orphans = perEvent.reduce((n, d) => n + d.steps.filter((s) => s.done && !s.doneByUserId).length, 0);
        if (!orphans) return null;
        return (
          <p className="text-sm text-muted">
            {orphans} older step{orphans === 1 ? "" : "s"} came before names were recorded, so nobody is
            credited with {orphans === 1 ? "it" : "them"}.
          </p>
        );
      })()}
    </main>
  );
}