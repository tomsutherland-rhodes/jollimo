import { notFound } from "next/navigation";
import { ticketByQr } from "@/lib/ticketing";
import { longDate, clockTime } from "@/lib/dates";
import { Logo } from "@/components/Logo";

export const dynamic = "force-dynamic";

export default async function TicketPage({ params }: { params: Promise<{ qrToken: string }> }) {
  const { qrToken } = await params;
  const data = await ticketByQr(qrToken);
  if (!data) notFound();

  const { ticket, tier, event, order } = data;
  const refunded = order?.status === "refunded";

  return (
    <main className="min-h-screen mx-auto max-w-2xl w-full px-6 py-12">
      <Logo />
      <div className="flex flex-col gap-8 mt-12">
        <h1 className="display text-5xl md:text-7xl">{event.name}</h1>
        <p className="text-xl text-ink-soft">{longDate(event.date)}{event.startTime ? ` at ${clockTime(event.startTime)}` : ""}{event.place ? `, ${event.place}` : ""}.</p>

        <div className="card flex flex-col gap-4">
          <div className="flex justify-between items-baseline">
            <span className="text-lg font-medium">{ticket.name}</span>
            <span className="text-sm text-muted">{tier.name}</span>
          </div>
          <div className="flex justify-between items-baseline text-sm">
            <span className="text-muted">Ticket</span>
            <span className={refunded ? "text-late font-semibold" : ticket.checkedIn ? "text-accent font-semibold" : "text-muted"}>
              {refunded ? "Refunded" : ticket.checkedIn ? "Checked in" : "Not yet checked in"}
            </span>
          </div>
        </div>

        {refunded ? (
          <p className="text-sm text-late">This ticket has been refunded, so it will not get you in. If that is a surprise, talk to the organiser.</p>
        ) : (
          <p className="text-sm text-muted">Show this page at the door. A volunteer will check you in.</p>
        )}
      </div>
    </main>
  );
}