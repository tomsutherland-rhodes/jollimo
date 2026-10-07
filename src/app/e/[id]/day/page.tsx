import { redirect } from "next/navigation";
import { loadEvent } from "@/lib/events";
import { dayDate } from "@/lib/order";

// The day is a panel inside the calendar now (see components/DayBody.tsx). This address stays: it is
// the address that was sent round in emails and saved in bookmarks, and it is the one people have on
// their phone, so a ?day= still lands on that day.
export default async function Day({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ day?: string }> }) {
  const { id } = await params;
  const { day } = await searchParams;
  const b = await loadEvent(id);
  const wanted = Number(day) || b.dayOf || 1;
  redirect(`/e/${id}/calendar?view=day&d=${dayDate(b.event, wanted)}&panel=day`);
}
