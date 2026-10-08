import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

// The front page.
//
// For now it sends everybody to their events, and the sign-in check in (app)/layout.tsx turns that
// into the login page for somebody who is not signed in — with /events remembered, so the emailed
// link brings them back here rather than to the top.
//
// This is where the landing page goes: it is the one page a stranger sees, it is public, and it is
// the only page in the app that is allowed to describe Jollimo rather than be it.
export default function Home() {
  return redirect("/events");
}
