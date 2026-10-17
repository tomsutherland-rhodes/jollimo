import Link from "next/link";
import { isUnowned, type CockpitDay } from "@/lib/cockpit";
import { longDate } from "@/lib/dates";
import { moduleFor } from "@/lib/modules";

// One day, in words.
//
// This is where a phone reads the calendar: the grid above it is dates and marks at 390px, and the
// words live here. It is also the honest half of the month view for everybody else — a cell can hold
// two blocks and a "+3 more", and this holds all of them, with the two things the grid cannot say:
// who is looking after each one, and who has not answered.

export function CalendarDay({ date, day }: { date: string; day: CockpitDay | undefined }) {
  const plans = day?.days ?? [];
  const spans = day?.events ?? [];

  if (plans.length === 0 && spans.length === 0) {
    return (
      <section className="card p-6">
        <h2 className="display-md mb-1">{longDate(date)}</h2>
        <p className="text-muted m-0">Nothing on this day.</p>
      </section>
    );
  }

  return (
    <section>
      <h2 className="display-md mb-1">{longDate(date)}</h2>
      <p className="text-muted mt-0 mb-5">
        {day && day.blocks.length > 0
          ? `${day.blocks.length} ${day.blocks.length === 1 ? "thing" : "things"} on the plan.`
          : "Nothing on the plan for this day yet."}
        {day && day.unowned > 0 ? ` ${day.unowned} with nobody looking after ${day.unowned === 1 ? "it" : "them"}.` : ""}
        {day && day.waiting > 0 ? ` ${day.waiting} ${day.waiting === 1 ? "person has" : "people have"} not said whether they are in.` : ""}
      </p>

      <div className="pl-grid pl-grid-2">
        {plans.map(({ event, plan }) => {
          const blocks = day?.blocks.filter((block) => block.eventId === event.id) ?? [];
          const mod = moduleFor(event.module);
          return (
            <article key={event.id} className="card p-5">
              <div className="pl-card-head">
                <h3 className="m-0">
                  <Link className="no-underline" href={`/e/${event.id}`}>
                    {event.name}
                  </Link>
                </h3>
                {mod ? <span className="eyebrow-pill">{mod.name}</span> : null}
              </div>

              {plan.title || plan.city ? (
                <p className="text-sm text-muted mt-0 mb-3">
                  {plan.title}
                  {plan.title && plan.city ? " · " : ""}
                  {plan.city}
                </p>
              ) : null}

              {blocks.length === 0 ? (
                <p className="text-sm text-muted m-0">
                  Nothing on this day yet.{" "}
                  <Link href={`/e/${event.id}/board`}>Put something on it</Link>.
                </p>
              ) : (
                <ul className="list-none m-0 p-0">
                  {blocks.map((block) => {
                    const open = isUnowned(block);
                    const needs = open || block.owner || block.waiting > 0;
                    return (
                      <li
                        key={`${block.id ?? block.label}-${block.date}`}
                        className="py-2 border-t border-rule first:border-t-0"
                      >
                        <div className="flex items-baseline gap-3">
                          <span className="text-sm font-semibold text-muted num w-12 flex-none">
                            {block.time ?? "—"}
                          </span>
                          <span className="flex-1 min-w-0">
                            {block.label}
                            {block.lodging ? <span className="text-muted"> · a night here</span> : null}
                          </span>
                        </div>

                        {/* The two gaps go UNDER the block rather than beside it. A 336px column cannot
                            hold a time, a label and a sentence on one line without squeezing the label
                            into three lines — which is what it did until this was looked at. */}
                        {needs ? (
                          <div className="text-sm mt-1 pl-[3.75rem]">
                            {open ? (
                              <span style={{ color: "var(--color-late)" }}>Nobody looking after it yet</span>
                            ) : block.owner ? (
                              <span className="text-muted">{block.owner}</span>
                            ) : null}
                            {block.waiting > 0 ? (
                              <span className="text-muted">
                                {open || block.owner ? " · " : ""}
                                {block.waiting} of {block.people} not said
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}

              <p className="text-sm mt-3 mb-0">
                <Link href={`/e/${event.id}/board`}>Open the plan</Link>
              </p>
            </article>
          );
        })}

        {spans
          .filter((event) => !plans.some((entry) => entry.event.id === event.id))
          .map((event) => (
            <article key={event.id} className="card p-5">
              <div className="pl-card-head">
                <h3 className="m-0">
                  <Link className="no-underline" href={`/e/${event.id}`}>
                    {event.name}
                  </Link>
                </h3>
                {moduleFor(event.module) ? (
                  <span className="eyebrow-pill">{moduleFor(event.module)!.name}</span>
                ) : null}
              </div>
              <p className="text-sm text-muted m-0">
                The event is on, and its plan has no day here yet.{" "}
                <Link href={`/e/${event.id}/board`}>Open the plan</Link>.
              </p>
            </article>
          ))}
      </div>
    </section>
  );
}
