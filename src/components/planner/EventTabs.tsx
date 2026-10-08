import Link from "next/link";
import type { PlannerEvent } from "@/lib/events";
import { eventPath, type EventModule } from "@/lib/modules";

// The tabs along the top of an event: the module's own pages, in the module's own order.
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
  mod: EventModule;
  current: string;
}) {
  return (
    <nav className="pl-nav no-print" aria-label="This event">
      <div className="pl-wrap pl-nav-inner">
        <Link className="pl-brand" href={eventPath(event.id)}>
          {event.name}
        </Link>
        <ul className="pl-nav-links">
          {mod.pages.map((page) => (
            <li key={page.key}>
              <Link
                href={eventPath(event.id, page.segment)}
                aria-current={page.segment === current ? "page" : undefined}
              >
                {page.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
