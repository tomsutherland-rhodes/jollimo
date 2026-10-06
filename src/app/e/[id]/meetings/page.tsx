import { loadEvent } from "@/lib/events";
import { seatLabel } from "@/lib/seats";
import { longDate, todayISO } from "@/lib/dates";
import { PageTitle, Note } from "@/components/ui";
import { addMeeting, addPromise, saveMinutes } from "../actions";

export default async function Meetings({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await loadEvent(id);
  const meetings = [...b.meetings].reverse();

  return (
    <div className="flex flex-col gap-10">
      <PageTitle
        eyebrow={seatLabel(b.seats, "secretary")}
        title="Meetings"
        right={
          !b.readOnly ? (
            <form action={addMeeting.bind(null, id)} className="flex gap-2">
              <input name="title" className="field" placeholder="Committee meeting" />
              <input name="date" type="date" className="field" defaultValue={todayISO()} />
              <button className="btn btn-solid" type="submit">New meeting</button>
            </form>
          ) : null
        }
      />
      <Note lead="Agenda before. Minutes after. Promises become steps.">
        A meeting is an agenda before and minutes after. I write the agenda. You write what was said, in a few lines. Then add who promised what, and each promise becomes a step on the path with their name on it. That is how things stop falling through the cracks. Every meeting here, and every deadline on the path, is on the{" "}
        <a href={`/e/${id}/calendar`} className="underline underline-offset-4">calendar</a> as well, which is the one page with every date on it.
      </Note>

      {meetings.length === 0 ? <p className="text-muted">No meetings yet. Even a party for twelve is better for one meeting at the kitchen table.</p> : null}

      {meetings.map((m) => (
        <details key={m.id} className="card" open={m === meetings[0]}>
          <summary className="cursor-pointer flex justify-between gap-3 items-baseline">
            <span className="text-lg font-medium">{m.title}</span>
            <span className="text-sm text-muted">{longDate(m.date)}{m.minutes ? "" : " · no minutes yet"}</span>
          </summary>
          <div className="mt-5 grid md:grid-cols-2 gap-8">
            <form action={saveMinutes.bind(null, id)} className="flex flex-col gap-3">
              <input type="hidden" name="id" value={m.id} />
              <div className="grid grid-cols-2 gap-3">
                <input name="title" className="field" defaultValue={m.title} readOnly={b.readOnly} />
                <input name="date" type="date" className="field" defaultValue={m.date} readOnly={b.readOnly} />
              </div>
              <label className="label">Agenda, one item per line</label>
              <textarea name="agenda" className="field" rows={8} defaultValue={m.agenda.join("\n")} readOnly={b.readOnly} />
              <label className="label">Minutes</label>
              <textarea name="minutes" className="field" rows={8} defaultValue={m.minutes} placeholder="What was decided. Short is fine." readOnly={b.readOnly} />
              {!b.readOnly ? <button className="btn btn-solid self-start" type="submit">Save</button> : null}
            </form>
            <div className="flex flex-col gap-4">
              <span className="eyebrow">Who promised what</span>
              <div className="rule-top">
                {m.promises.length === 0 ? <p className="py-3 text-sm text-muted">Nothing yet.</p> : null}
                {m.promises.map((p, i) => {
                  const step = b.steps.find((s) => s.id === p.stepId);
                  return (
                    <div key={i} className="row text-sm">
                      <span><span className="font-medium">{p.who}</span> {p.what}</span>
                      <span className={step?.done ? "text-muted" : "text-accent"}>{step?.done ? "Done" : "On the path"}</span>
                    </div>
                  );
                })}
              </div>
              {!b.readOnly ? (
                <form action={addPromise.bind(null, id)} className="flex flex-col gap-2">
                  <input type="hidden" name="id" value={m.id} />
                  <input name="who" className="field" placeholder="Who" required />
                  <input name="what" className="field" placeholder="Said they would do what" required />
                  <select name="seat" className="field" defaultValue="chair">
                    {b.seats.filter((x) => x.mode !== "off").map((x) => (
                      <option key={x.key} value={x.key}>{seatLabel(b.seats, x.key)}</option>
                    ))}
                  </select>
                  <button className="btn" type="submit">Add the promise</button>
                </form>
              ) : null}
            </div>
          </div>
        </details>
      ))}
    </div>
  );
}
