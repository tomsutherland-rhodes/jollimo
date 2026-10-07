import { redirect } from "next/navigation";
import { loadEvent } from "@/lib/events";
import { dayDate } from "@/lib/order";

// The running order is a panel inside the calendar now (see components/RunningOrderBody.tsx), because
// it is the only part of the plan with a time on it and the calendar is where anything with a date
// lives. This address stays: it is the address that was sent round in emails and saved in bookmarks,
// and a ?day= that was asked for still lands on that day.
export default async function RunningOrder({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ day?: string }> }) {
  const { id } = await params;
  const { day } = await searchParams;
  const b = await loadEvent(id);
  const wanted = Number(day) || b.dayOf || 1;
  redirect(`/e/${id}/calendar?view=day&d=${dayDate(b.event, wanted)}&panel=order`);
}
