import Link from "next/link";

// What's next, on a plan that has not got going yet.
//
// A new event lands with a seeded skeleton: honest, but silent about the order of things. This is
// the three sentences that order takes, each linking to where it is done, and each gone when it is
// done — the banner is derived from the plan, never stored, so there is nothing to dismiss and
// nothing to keep in step. When the three are true it is not rendered at all.
//
// The three are chosen to be detectable as well as true: the roster is named or it is not,
// something has a price or nothing does, and either somebody else can get in or it is a
// one-person plan still.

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
  named,
  priced,
  shared,
}: {
  eventId: string;
  /** The roster is named, rather than a headcount of anonymous slots. */
  named: boolean;
  /** Something on the plan has a price. */
  priced: boolean;
  /** Somebody else can get in. */
  shared: boolean;
}) {
  if (named && priced && shared) return null;

  const steps: { done: boolean; link: string; strong: string; rest: string }[] = [
    {
      done: named,
      link: `/e/${eventId}/people#who`,
      strong: "Name who is coming.",
      rest: " Every shared cost divides between them.",
    },
    {
      done: priced,
      link: `/e/${eventId}/board`,
      strong: "Put a price on something.",
      rest: " Any block, any day — the money page follows.",
    },
    {
      done: shared,
      link: `/e/${eventId}/people`,
      strong: "Let the others in.",
      rest: " The link and the square code are on the People page.",
    },
  ];

  return (
    <div className="pl-wrap no-print" style={{ paddingTop: "1.8rem" }}>
      <section className="card" style={{ borderColor: "var(--color-accent)" }}>
        <h2 className="display-md text-2xl mb-3">Three things, when you are ready</h2>
        <ul className="flex flex-col gap-2">
          {steps
            .filter((step) => !step.done)
            .map((step) => (
              <li key={step.strong} style={{ lineHeight: 1.5 }}>
                <Link href={step.link} style={{ fontWeight: 650 }}>
                  {step.strong}
                </Link>
                {step.rest}
              </li>
            ))}
        </ul>
      </section>
    </div>
  );
}
