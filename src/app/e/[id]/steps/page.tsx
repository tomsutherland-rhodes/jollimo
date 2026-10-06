import Link from "next/link";
import { loadEvent, STAGE_LABEL } from "@/lib/events";
import { SEAT_KEYS, STAGES, type Stage } from "@/lib/types";
import { seatLabel } from "@/lib/seats";
import { dueLabel } from "@/lib/dates";
import { PageTitle, SeatTag, Note, Why, Byline } from "@/components/ui";
import { findWorker } from "@/lib/work";
import { addStep, removeStep, saveStepDecision, toggleStep } from "../actions";
import { AutoSaveForm } from "@/components/AutoSaveForm";

export default async function Steps({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ stage?: string; seat?: string }> }) {
  const { id } = await params;
  const { stage, seat } = await searchParams;
  const b = await loadEvent(id);
  const base = `/e/${id}`;
  const stageFilter = STAGES.includes(stage as Stage) ? (stage as Stage) : null;
  const seatFilter = SEAT_KEYS.includes(seat as never) ? seat : null;
  const steps = b.steps.filter((s) => (!stageFilter || s.stage === stageFilter) && (!seatFilter || s.seatKey === seatFilter));
  const open = steps.filter((s) => !s.done);
  const doneSteps = steps.filter((s) => s.done);

  return (
    <div className="flex flex-col gap-10">
      <PageTitle eyebrow="Everything on the path" title={stageFilter ? STAGE_LABEL[stageFilter].name : "To do"} />

      <div className="flex flex-wrap gap-2 text-sm">
        <Link href={`${base}/steps`} className={`btn btn-sm ${!stageFilter && !seatFilter ? "btn-solid" : ""}`}>All</Link>
        {STAGES.map((s) => (
          <Link key={s} href={`${base}/steps?stage=${s}`} className={`btn btn-sm ${stageFilter === s ? "btn-solid" : ""}`}>{STAGE_LABEL[s].name}</Link>
        ))}
      </div>
      <details className="why -mt-6">
        <summary>By role</summary>
        <div className="flex flex-wrap gap-2 text-sm pt-3">
        {b.seats.filter((s) => s.mode !== "off").map((s) => (
          <Link key={s.key} href={`${base}/steps?seat=${s.key}${stageFilter ? `&stage=${stageFilter}` : ""}`} className={`btn btn-sm ${seatFilter === s.key ? "btn-solid" : ""}`}>{seatLabel(b.seats, s.key)}</Link>
        ))}
        </div>
      </details>

      <div className="grid md:grid-cols-12 gap-10">
        <div className="md:col-span-8 flex flex-col gap-8">
          <div className="rule-top">
            {open.length === 0 ? <p className="py-6 text-muted">Nothing open here.</p> : null}
            {open.map((s) => {
              const overdue = b.toGo >= 0 && s.dueDay > b.toGo;
              return (
                <div key={s.id} className="flex gap-4 py-4 border-b border-rule items-start">
                  {!b.readOnly ? (
                    <form action={toggleStep.bind(null, id, s.id)}>
                      <button className="tick" data-done="false" type="submit" aria-label="Mark done" />
                    </form>
                  ) : <span className="tick" data-done="false" />}
                  <div className="flex flex-col gap-1 flex-1">
                    <span className="font-medium text-lg">{s.title}</span>
                    {s.note ? <Why>{s.note}</Why> : null}
                    {/^(Decide|Choose|Write down|Confirm)/.test(s.title) || s.decision ? (
                      <AutoSaveForm action={saveStepDecision.bind(null, id, s.id)} className="flex gap-2 items-center mt-1">
                        <input name="decision" className="field min-h-[44px] text-sm" defaultValue={s.decision} placeholder="What was decided. One line." readOnly={b.readOnly} />
                      </AutoSaveForm>
                    ) : null}
                    <span className="text-sm text-muted">
                      <SeatTag seat={s.seatKey} label={seatLabel(b.seats, s.seatKey)} /> · {STAGE_LABEL[s.stage].name} · {overdue ? <span className="text-late font-medium">was due {dueLabel(s.dueDay, b.event.date)}</span> : `by ${dueLabel(s.dueDay, b.event.date)}`}
                      {s.source === "meeting" ? " · from a meeting" : s.source === "hand" ? " · added by you" : ""}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    {s.link ? <Link href={`${base}/${s.link}`} className="btn btn-sm">Open</Link> : null}
                    {s.source !== "template" && !b.readOnly ? (
                      <form action={removeStep.bind(null, id, s.id)}>
                        <button className="btn btn-sm" type="submit" aria-label="Remove">×</button>
                      </form>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>

          {doneSteps.length > 0 ? (
            <details>
              <summary className="cursor-pointer font-medium">{doneSteps.length} done</summary>
              <div className="rule-top mt-4">
                {doneSteps.map((s) => (
                  <div key={s.id} className="flex gap-4 py-3 border-b border-rule items-center text-muted">
                    {!b.readOnly ? (
                      <form action={toggleStep.bind(null, id, s.id)}>
                        <button className="tick" data-done="true" type="submit" aria-label="Mark not done">✓</button>
                      </form>
                    ) : <span className="tick" data-done="true">✓</span>}
                    <span className="flex-1">
                      <span className="line-through">{s.title}</span>
                      {s.decision ? <span className="text-sm no-underline">· {s.decision}</span> : null}
                      <span className="block no-underline"><Byline worker={findWorker(b.workers, s.doneByUserId)} at={s.doneAt} /></span>
                    </span>
                  </div>
                ))}
              </div>
            </details>
          ) : null}
        </div>

        <div className="md:col-span-4 flex flex-col gap-6">
          <Note lead="Tick them as you go.">These are the steps I know about for this kind of event. Add your own below. Anything promised in a meeting turns up here too.</Note>
          {!b.readOnly ? (
            <form action={addStep.bind(null, id)} className="card flex flex-col gap-3">
              <span className="eyebrow">Add a step</span>
              <input name="title" className="field" placeholder="What needs doing" required />
              <input name="note" className="field" placeholder="A note, if it helps" />
              <div className="grid grid-cols-2 gap-3">
                <select name="seat" className="field" defaultValue="chair">
                  {b.seats.filter((s) => s.mode !== "off").map((s) => (
                    <option key={s.key} value={s.key}>{seatLabel(b.seats, s.key)}</option>
                  ))}
                </select>
                <select name="stage" className="field" defaultValue={stageFilter ?? "plan"}>
                  {STAGES.map((s) => (
                    <option key={s} value={s}>{STAGE_LABEL[s].name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="dueDay">Days before the event</label>
                <input id="dueDay" name="dueDay" type="number" className="field" placeholder={String(Math.max(1, Math.min(7, b.toGo)))} />
              </div>
              <button className="btn btn-solid" type="submit">Add</button>
            </form>
          ) : null}
        </div>
      </div>
    </div>
  );
}
