"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

// Two jobs while the room is open: tell the server it has been looked at, and quietly pick up
// anything new.
//
// The second one is a plain refresh every twenty seconds, while the tab is visible. A committee
// of five checking a chat does not need a socket, and this keeps the database reachable only
// from the server, which is how every other table in the site works. If it ever feels slow, that
// is the moment to think about something live, not before.
export function RoomWatcher({ markRead }: { markRead: () => Promise<void> }) {
  const router = useRouter();
  // Held in a ref so the mark-read runs once. A bound server action is a new function on every
  // render, and an effect that depended on it would fire again on every refresh.
  const seen = useRef(markRead);

  useEffect(() => {
    void seen.current();
  }, []);

  useEffect(() => {
    const tick = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 20000);
    return () => clearInterval(tick);
  }, [router]);

  return null;
}
