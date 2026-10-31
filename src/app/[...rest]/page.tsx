import ComingSoon from "../page";

// EVERY OTHER ADDRESS SHOWS THE SAME PAGE.
//
// People have bookmarks: `/events`, an event's board, a planner's link, an invitation somebody sent last
// month. A 404 is the wrong answer to all of them while the rebuild is under way — it reads as "gone for
// good" and it is exactly what an invitation recipient would see. The same page, 200, at whatever address
// they arrived with, is the honest version: this is Jollimo, it is being rebuilt, nothing has been lost.
//
// Server-rendered, no redirect, no JavaScript: the address in the bar stays the address they came for.

export const metadata = {
  title: "Jollimo — coming soon",
  // These addresses are not pages of their own; only the front page should be indexed.
  robots: { index: false, follow: false },
};

export default function AnyAddress() {
  return <ComingSoon />;
}
