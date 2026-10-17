import { redirect } from "next/navigation";

// The day editor, which is gone.
//
// Everything it could do is on The Plan now, in one place — the days' own words, what a block costs, who
// it is for, who is looking after it — and that was the whole point of the merge: one door to the plan
// rather than two that overlapped almost totally.
//
// This file stays so the old address still works. A bookmark, a browser history entry or a link in a
// handover written last week lands where the work is instead of on a 404, and nothing has to be
// remembered about where it used to be.
export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/e/${id}/board`);
}
