import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

// The front door.
//
// This page existed so that signing in landed somewhere rather than on a 404. There is a module to
// land in now, so it sends you to it: /planner resolves whichever trip your address can see and
// takes you there.
//
// It is a page rather than a redirect in the config because that keeps the two cases in one place
// where they can be explained: signed in with no trip shared with you gets the planner's own
// sentence about the people list, and signed out gets the login with the destination remembered.
export default function Home() {
  return redirect("/planner");
}
