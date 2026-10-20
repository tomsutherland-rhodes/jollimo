import Link from "next/link";

// What's next, on a plan that has not got going yet.
//
// A new event lands with a seeded skeleton: honest, but silent about the order of things. This is
// the order things take, each linking to where it is done, and each gone when it is done — the
// banner is derived from the plan, never stored, so there is nothing to dismiss and nothing to
// keep in step. When everything is done it is not rendered at all.
//
// The steps are chosen to be detectable as well as true: the roster is named or it is not,
// something has a price or nothing does, and either somebody else can get in or it is a one-person
// plan still.

/** Whether any line on the plan carries money — a target, a pad, a price on anything. */
export function planIsPriced(pack: {
  budget?: { targetPerPerson?: number; bufferPerDay?: number } | null;
  days?: { items?: { cost?: number }[]; lodging?: { cost?: number } }[];
}): boolean {
  if ((pack.budget?.targetPerPerson ?? 0) > 0) return true;
  if ((pack.budget?.bufferPerDay ?? 0) > 0) return true;
  return (pack.days ?? []).some(
    (day) =>
      (day.lodging?.cost ?? 0) > 0 || (day.items ?? []).some((item) => (item.cost ?? 0) > 0),
  );
}

export function NextUp({
  eventId,
  eventName,
  hasPlan,
  named,
  priced,
  shared,
}: {
  eventId: string;
  eventName: string;
  /** Anything at all on the plan — a block or a bed. Says which first step a person is on. */
  hasPlan: boolean;
  /** The roster is named, rather than a headcount of anonymous slots. */
  named: boolean;
  /** Something on the plan has a price. */
  priced: boolean;
  /** Somebody else can get in. */
  shared: boolean;
}) {
  // NOTHING TO SAY ONCE THE PLAN IS GOING. It used to render for ever, which put a "Make your plan"
  // panel on a finished plan and made every finished event look unfinished. The three facts it is
  // derived from are the same three as before, so it still disappears without anything being stored
  // or dismissed.
  if (hasPlan && named && priced && shared) return null;

  return (
    <div className="pl-wrap no-print" style={{ paddingTop: "1.8rem" }}>
      <section className="card" style={{ borderColor: "var(--color-accent)" }} data-next-steps>
        <h2 className="display-md text-2xl mb-2">Make your plan</h2>
        <p className="text-sm text-muted mb-3">Start with what you know. Add people and costs when they help.</p>
        <ol className="flex flex-col gap-2" style={{ paddingLeft: "1.25rem", marginBottom: 0 }}>
          <li><Link href={`/e/${eventId}/board`} style={{ fontWeight: 650 }}>{hasPlan ? "Keep shaping the plan" : "Add the first thing you will do"}</Link></li>
          <li><Link href={`/e/${eventId}/people#who`} style={{ fontWeight: 650 }}>{named ? "Review who is coming" : "Name the people coming"}</Link></li>
          <li><Link href={`/e/${eventId}/budget`} style={{ fontWeight: 650 }}>See what it will cost</Link></li>
          <li><Link href={`/e/${eventId}/share`} style={{ fontWeight: 650 }}>{shared ? "Manage who can join" : "Share it with someone"}</Link></li>
        </ol>
        <p className="text-xs text-muted mt-3 mb-0">{eventName} is yours to change at any time.</p>
      </section>
    </div>
  );
}
