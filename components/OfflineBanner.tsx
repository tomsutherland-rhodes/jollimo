"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { WifiOff } from "lucide-react";

// WHAT OFFLINE LOOKS LIKE.
//
// The service worker can serve the app from cache; this is the part that tells the truth about it. A cached plan that
// says nothing about being cached invites somebody to make a change that cannot be saved, which is the one failure this
// product must never have.
//
// So: a banner, in the interface, in plain words, with the time of the copy that is on screen. It disappears the moment
// the connection comes back.

export function OfflineBanner({ savedAt }: { savedAt?: string | null }) {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (!offline) return null;

  const when = savedAt
    ? new Date(savedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <div className="offline-banner" role="status" aria-live="polite">
      <WifiOff className="icon" />
      <span>
        You are offline{when ? ` — this is the copy from ${when}` : ""}. Everything is readable; nothing will save until
        you are back.
      </span>
      <Link href="/offline" className="offline-more">What works offline?</Link>
    </div>
  );
}
