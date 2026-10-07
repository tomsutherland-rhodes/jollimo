"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/toast";

// Seven places you go every week. Everything else under More. The place you are on is marked.
//
// Chat sits with the weekly things, so Shopping moved under More: a chat is looked at most days,
// and shopping is a burst three days before the event.

const MAIN: { href: string; label: string }[] = [
  { href: "", label: "Home" },
  { href: "chat", label: "Chat" },
  { href: "steps", label: "To do" },
  { href: "money", label: "Money" },
  { href: "guests", label: "Guests" },
  { href: "suppliers", label: "Suppliers" },
  { href: "day", label: "The day" },
];

const MORE: { href: string; label: string }[] = [
  { href: "seats", label: "Roles" },
  { href: "calendar", label: "Calendar" },
  { href: "ticketing", label: "Tickets" },
  { href: "shopping", label: "Shopping" },
  { href: "meetings", label: "Meetings" },
  { href: "running-order", label: "Running order" },
  { href: "report", label: "Report" },
  { href: "messages", label: "Messages" },
  { href: "settings", label: "Settings" },
];

export function EventNav({ base, showTickets = true, orderWord = "Running order" }: { base: string; showTickets?: boolean; orderWord?: string }) {
  const path = usePathname();
  const params = useSearchParams();
  const { say } = useToast();
  const msg = params.get("msg");
  const [said, setSaid] = useState(false);
  if (msg && !said) { setSaid(true); setTimeout(() => say(msg), 100); }
  const current = path === base ? "" : path.startsWith(base + "/") ? path.slice(base.length + 1).split("/")[0] : "";
  // A committee that has turned tickets off has no ticket page, so the item is not in the list at
  // all. A link to a page that answers 404 is worse than no link. The running order is called
  // whatever they call it, because a nav that disagrees with the page under it reads as broken.
  const more = (showTickets ? MORE : MORE.filter((p) => p.href !== "ticketing"))
    .map((p) => (p.href === "running-order" ? { ...p, label: orderWord } : p));
  const inMore = more.some((p) => p.href === current);
  const [open, setOpen] = useState(inMore);
  const item = (p: { href: string; label: string }) => (
    <Link
      key={p.href}
      href={`${base}${p.href ? "/" + p.href : ""}`}
      className={`px-3.5 py-2 my-2 rounded-full no-underline whitespace-nowrap transition-colors ${current === p.href ? "bg-accent text-white" : "text-ink-soft hover:bg-shade hover:text-ink"}`}
      aria-current={current === p.href ? "page" : undefined}
    >
      {p.label}
    </Link>
  );
  return (
    <nav className="px-5 md:px-12 text-sm font-medium">
      <div className="flex items-center gap-1">
        {/* The seven scroll sideways when the window is narrow, and the More toggle sits outside
            that row on purpose. It used to be the last item inside it, which pushed it off the edge
            of a phone and hid everything behind it — the calendar, the roles, the report, the
            settings — with nothing on screen to say so. */}
        <div className="flex gap-1 overflow-x-auto flex-1 min-w-0 -mx-1 px-1">
          {MAIN.map(item)}
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className={`shrink-0 px-3.5 py-2 my-2 rounded-full whitespace-nowrap transition-colors cursor-pointer ${inMore && !open ? "bg-shade text-ink" : "text-ink-soft hover:bg-shade hover:text-ink"}`}
          aria-expanded={open}
        >
          {open ? "Less" : "More"}
        </button>
      </div>
      {open ? <div className="flex gap-1 overflow-x-auto border-t border-rule -mx-1 px-1">{more.map(item)}</div> : null}
    </nav>
  );
}
