import "@/components/planner/planner.css";
import type { ReactNode } from "react";

// Everything under one event.
//
// The stylesheet is loaded here rather than app-wide: these are the travel module's classes, and the
// pages that are not a module should not be carrying them. When there is a second module, each one
// brings its own stylesheet to its own layout.
//
// No chrome and no lookup here — the tabs belong to each page, because a layout cannot see which
// page it is wrapping, and the event itself is loaded by the page that needs it.
export const dynamic = "force-dynamic";

export default function EventLayout({ children }: { children: ReactNode }) {
  return <div className="planner">{children}</div>;
}
