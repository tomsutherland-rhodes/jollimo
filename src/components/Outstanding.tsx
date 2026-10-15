import Link from "next/link";
import type { CockpitBlock } from "@/lib/cockpit";
import { shortDate } from "@/lib/dates";

// One list of things that need a person.
//
// Two of these sit under the calendar and they are the reason it is a cockpit rather than a wall
// chart: a month tells you when things are, and these tell you what will not happen unless somebody
// moves. Each row is a link to the plan the work is done on — this page reads, The Plan writes, and
// nothing here pretends otherwise.
//
// Capped, because a list of forty is a list nobody reads. The cap is deliberately visible: "and 9
// more" is a fact about the month, and hiding it would make the page look finished.

export function Outstanding({
  kind,
  title,
  blurb,
  empty,
  blocks,
  cap = 10,
}: {
  kind: "unowned" | "waiting";
  title: string;
  blurb: string;
  empty: string;
  blocks: CockpitBlock[];
  cap?: number;
}) {
  const shown = blocks.slice(0, cap);
  const rest = blocks.length - shown.length;

  return (
    <section className="pl-section m-0">
      <div className="pl-section-head">
        <h2>
          {title}
          {blocks.length > 0 ? ` (${blocks.length})` : ""}
        </h2>
        <p>{blurb}</p>
      </div>

      {blocks.length === 0 ? (
        <p className="text-muted m-0">{empty}</p>
      ) : (
        <>
          <div className="rule-top">
            {shown.map((block) => (
              <Link
                key={`${block.eventId}-${block.id ?? block.date + block.label}`}
                className="row no-underline"
                href={`/e/${block.eventId}/board`}
              >
                <span className="flex flex-col gap-1">
                  <span className="text-lg font-medium">{block.label}</span>
                  <span className="text-sm text-muted">
                    {block.eventName} · {shortDate(block.date)}
                    {block.time ? ` · ${block.time}` : ""}
                  </span>
                </span>
                <span className="text-sm whitespace-nowrap text-muted">
                  {kind === "unowned"
                    ? "nobody yet"
                    : `${block.waiting} of ${block.people} not said`}
                </span>
              </Link>
            ))}
          </div>
          {rest > 0 ? (
            <p className="text-sm text-muted mt-3 mb-0">
              and {rest} more {rest === 1 ? "thing" : "things"}.
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
