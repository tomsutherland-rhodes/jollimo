import { loadEvent } from "@/lib/events";
import { RunningOrderBody } from "@/components/RunningOrderBody";

// The running order is its own page again.
//
// It spent a while as a panel at the bottom of the calendar, on the reasoning that it is the only part of
// the plan with a time on it. That was wrong in practice: the calendar is a calendar, and a page that is
// a grid of dates should be a grid of dates. This address never stopped working - it answered with a
// redirect into the panel - and now it answers with the list itself.
export default async function RunningOrder({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ day?: string }> }) {
  const { id } = await params;
  const { day } = await searchParams;
  const b = await loadEvent(id);
  const wanted = Number(day) || b.dayOf || 1;
  return (
    <div className="flex flex-col gap-8">
      <RunningOrderBody b={b} day={wanted} />
    </div>
  );
}
