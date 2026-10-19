import Link from "next/link";
import type { PlannerEvent } from "@/lib/events";
import { EVENT_TABS, eventPath, type EventModule } from "@/lib/modules";

// The tabs along the top of an event: the module's own pages, in the module's own order, and then
// the ones that belong to every event whatever its type.
//
// The app's header says who you are; this says where you are inside one event. Which tab is marked
// comes from the page rather than from the url, because a layout cannot see the url and passing the
// answer in is simpler than inferring it.

export function EventTabs({
  event,
  mod,
  current,
}: {
  event: PlannerEvent;
  /** Null for an event whose type is not registered. It still has people on it. */
  mod: EventModule | null;
  current: string;
}) {
  // Sorted by the rank each page declares rather than by where it sits in an array, because the tabs come
  // from two places and appending one list to the other is what made the order irrational. Ties keep their
  // declaration order, so two pages at the same rank still read in the order they were written.
  const tabs = [
    ...(mod?.pages ?? []).map((page) => ({ segment: page.segment, label: page.label, key: page.key, rank: page.rank })),
    ...EVENT_TABS.map((tab) => ({ ...tab, key: tab.segment })),
  ].sort((one, two) => one.rank - two.rank);

  return (
    <nav className="pl-nav no-print" aria-label="This event">
      <div className="pl-wrap pl-nav-inner">
        <Link className="pl-brand" href={eventPath(event.id)}>
          {event.name}
        </Link>
        <ul className="pl-nav-links">
          {tabs.map((tab) => (
            <li key={tab.key}>
              <Link
                href={eventPath(event.id, tab.segment)}
                aria-current={tab.segment === current ? "page" : undefined}
              >
                {tab.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
