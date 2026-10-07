import Link from "next/link";
import { Logo } from "@/components/Logo";
import type { ReactNode } from "react";
import { loadEvent } from "@/lib/events";
import { dayLabel } from "@/lib/dates";
import { cap, wordsFor } from "@/lib/words";
import { Notice } from "@/components/ui";
import { EventNav } from "@/components/EventNav";
import { Reveal } from "@/components/Reveal";
import { iconFor } from "@/lib/look";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  try {
    const b = await loadEvent(id);
    return { title: `${iconFor(b.event)} ${b.event.name}` };
  } catch {
    return { title: "Jollimo" };
  }
}

export default async function EventLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await loadEvent(id);
  const base = `/e/${id}`;
  return (
    <div className="min-h-screen flex flex-col mx-auto max-w-6xl w-full">
      <header className="border-b border-rule">
        <div className="flex items-center justify-between px-5 md:px-12 py-4 gap-4">
          <div className="flex items-baseline gap-4 min-w-0">
            <Logo size="sm" />
            <Link href={base} className="text-accent font-medium no-underline truncate"><span className="mr-1.5">{iconFor(b.event)}</span>{b.event.name}</Link>
          </div>
          <div className="flex items-center gap-4 text-sm whitespace-nowrap">
            <span className="font-semibold">{b.event.closedAt ? "Closed" : b.dayOf !== null && b.dayCount > 1 ? `Day ${b.dayOf} of ${b.dayCount}` : dayLabel(b.toGo)}</span>
            <Link href="/" className="no-underline text-muted hidden sm:inline">My events</Link>
          </div>
        </div>
        <EventNav base={base} showTickets={!b.event.ticketingOff} people={cap(wordsFor(b.event.type).many)} />
      </header>
      {b.event.trialState === "read_only" ? (
        <div className="px-5 md:px-12 pt-6">
          <Notice tone="warn">
            The card on file did not go through when the fee came due, so this event is read-only until it is fixed. You can still look at everything. Go to <Link href={`${base}/guests`}>Guests</Link> to try the card again.
          </Notice>
        </div>
      ) : null}
      {b.event.closedAt ? (
        <div className="px-5 md:px-12 pt-6">
          <Notice>This event is closed. It stays here for next time. Reopen it from the report page if you need to change something.</Notice>
        </div>
      ) : null}
      <main className="px-5 md:px-12 py-8 md:py-12 flex-1"><Reveal>{children}</Reveal></main>
      <footer className="px-5 md:px-12 py-6 border-t border-rule flex flex-col sm:flex-row sm:justify-between gap-2 text-sm text-muted no-print">
        <span>Jollimo</span>
        <span>Stuck? Reply to any email from us and a person answers.</span>
      </footer>
    </div>
  );
}
