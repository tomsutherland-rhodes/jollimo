import type { ReactNode } from "react";
import "./planner.css";

// Everything under /planner.
//
// The stylesheet is imported once, here. The chrome — nav and footer — is not, because the nav has
// to mark the current page and a layout cannot know that; each page wraps itself in PlannerChrome
// instead, which also means the page decides what its own nav says.
//
// force-dynamic for the whole subtree: every page here reads the session, and a trip's contents
// must never be prerendered into a static file at build time.
export const dynamic = "force-dynamic";

export default function PlannerLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
