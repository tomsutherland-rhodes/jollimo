import Link from "next/link";
import { loadEvent, STAGE_LABEL } from "@/lib/events";
import { STAGES, type Stage } from "@/lib/types";
import { seatLabel } from "@/lib/seats";
import { dueLabel } from "@/lib/dates";
import { PageTitle, SeatTag, Note, Why, Byline } from "@/components/ui";
import { findWorker } from "@/lib/work";
import { stepHref } from "@/lib/steps";
import { addStep, dropStep, removeStep, restoreStep, saveStepDecision, saveStepText, toggleStep } from "../actions";
import { AutoSaveForm } from "@/components/AutoSaveForm";
import { Submit } from "@/components/Submit";

export default async function Steps({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ stage?: string; seat?: string }> }) {
  const { id } = await params;
  const { stage, seat } = await searchParams;
  const b = await loadEvent(id);
  const base = `/e/${id}`;
  const stageFilter = STAGES.includes(stage as Stage) ? (stage as Stage) : null;
  // A filter for any role this event has, including one the committee made up.
  const seatFilter = seat && b.seats.some((s) => s.key === seat) ? seat : null;
  const steps = b.steps.filter((s) => (!stageFilter || s.stage === stageFilter) && (!seatFilter || s.seatKey === seatFilter));
  const open = steps.filter((s) => !s.done);
  const doneSteps = steps.filter((s) => s.done);
  const dropped = b.droppedSteps.filter((s) => (!stageFilter || s.stage === stageFilter) && (!seatFilter || s.seatKey === seatFilter));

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
                      {s.source === "meeting" ? " · from a meeting" : s.source === "catalogue" ? " · from the catalogue" : s.source === "hand" ? " · added by you" : ""}
                    </span>
                    {/* The three things a committee argues with Jollimo about, on the job itself: what
                        it is called, whose it is, and when it is due. Nothing here is frozen. */}
                    {!b.readOnly ? (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-sm text-muted hover:text-ink">Change this job</summary>
                        <form action={saveStepText.bind(null, id, s.id)} className="mt-3 flex max-w-xl flex-col gap-3">
                          <input name="title" className="field" defaultValue={s.title} aria-label="What the job is called" required />
                          <input name="note" className="field" defaultValue={s.note} placeholder="A note, if it helps" aria-label="The note under it" />
                          <div className="grid grid-cols-2 gap-3">
                            {/* The role it is on stays in the list even when that role is switched
                                off, or opening this form would silently move the job. */}
                            <select name="seat" className="field" defaultValue={s.seatKey} aria-label="Whose job it is">
                              {b.seats.filter((x) => x.mode !== "off" || x.key === s.seatKey).map((x) => (
                                <option key={x.key} value={x.key}>{seatLabel(b.seats, x.key)}</option>
                              ))}
                            </select>
                            <select name="stage" className="field" defaultValue={s.stage} aria-label="Which part of the path">
                              {STAGES.map((x) => (
                                <option key={x} value={x}>{STAGE_LABEL[x].name}</option>
                              ))}
                            </select>
                          </div>
                          <div className="flex items-end gap-3">
                            <div className="flex-1">
                              <label className="label" htmlFor={`due-${s.id}`}>Days before the event</label>
                              <input id={`due-${s.id}`} name="dueDay" type="number" className="field" defaultValue={s.dueDay} />
                            </div>
                            <button className="btn btn-sm btn-solid" type="submit">Save</button>
                          </div>
                        </form>
                      </details>
                    ) : null}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    {stepHref(b.event, s.link) ? <Link href={`${base}/${stepHref(b.event, s.link)}`} className="btn btn-sm">Open</Link> : null}
                    {/* A job Jollimo wrote — stamped for this event, or taken from the catalogue —
                        is left out, never deleted: it can come back, and Jollimo can notice what this
                        committee always drops. Your own jobs are deleted outright. */}
                    {s.source !== "hand" && s.source !== "meeting" && !b.readOnly ? (
                      <details className="text-right">
                        <summary className="cursor-pointer text-sm text-muted hover:text-ink">Not doing this</summary>
                        <form action={dropStep} className="mt-2 flex w-64 flex-col gap-2 text-left">
                          <input type="hidden" name="event" value={id} />
                          <input type="hidden" name="step" value={s.id} />
                          <p className="text-xs text-muted">It comes off every page and out of the calendar. It stays here, under its own heading, so you can put it back.</p>
                          <input name="reason" className="field text-sm" placeholder="Why, if it helps" maxLength={500} />
                          <Submit className="btn btn-sm self-start" busy="Leaving it out&hellip;">Leave it out</Submit>
                        </form>
                      </details>
                    ) : null}
                    {(s.source === "hand" || s.source === "meeting") && !b.readOnly ? (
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
          {dropped.length > 0 ? (
            <details>
              <summary className="cursor-pointer text-sm text-muted">{dropped.length} not doing</summary>
              <div className="rule-top mt-3">
                {dropped.map((s) => (
                  <div key={s.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-3 border-b border-rule text-sm text-muted">
                    <span className="line-through">{s.title}</span>
                    <span className="text-xs">
                      <SeatTag seat={s.seatKey} label={seatLabel(b.seats, s.seatKey)} /> · {STAGE_LABEL[s.stage].name} · was due {dueLabel(s.dueDay, b.event.date)}
                    </span>
                    {s.decision ? <span className="text-xs italic">{s.decision}</span> : null}
                    {!b.readOnly ? (
                      <form action={restoreStep}>
                        <input type="hidden" name="event" value={id} />
                        <input type="hidden" name="step" value={s.id} />
                        <Submit className="underline underline-offset-4" busy="putting it back&hellip;">put it back</Submit>
                      </form>
                    ) : null}
                  </div>
                ))}
              </div>
            </details>
          ) : null}
        </div>

        <div className="md:col-span-4 flex flex-col gap-6">
          <Note lead="Tick them as you go.">These are the steps I know about for this kind of event, and none of them are fixed: change the words, hand a job to somebody else, move the day it is due, or leave it out altogether. Anything you leave out waits under &ldquo;not doing&rdquo;, and anything promised in a meeting turns up here too. Add your own below.</Note>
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
