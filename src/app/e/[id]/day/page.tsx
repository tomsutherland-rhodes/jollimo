import { loadEvent } from "@/lib/events";
import { DayBody } from "@/components/DayBody";

// The day is its own page again, for the same reason the running order is: a calendar is a calendar.
//
// This is the page for the day itself - big letters, few words, the order of the hours, the door and the
// tickets - and it is the one people open on a phone while the thing is happening, which is another
// argument for it not being three scrolls down inside a panel.
export default async function Day({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ day?: string }> }) {
  const { id } = await params;
  const { day } = await searchParams;
  const b = await loadEvent(id);
  const wanted = Number(day) || b.dayOf || 1;
  return (
    <div className="flex flex-col gap-8">
      <DayBody b={b} day={wanted} />
    </div>
  );
}
