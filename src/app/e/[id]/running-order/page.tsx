import { loadEvent } from "@/lib/events";
import { seatLabel } from "@/lib/seats";
import { SEAT_KEYS, type SeatKey } from "@/lib/types";
import { PageTitle, Note } from "@/components/ui";
import { PrintButton } from "@/components/PrintButton";
import { removeRunningOrder, saveRunningOrder } from "../actions";
import { AutoSaveForm } from "@/components/AutoSaveForm";

const PHASES = [
  { key: "setup", name: "Setup" },
  { key: "main", name: "The event" },
  { key: "packdown", name: "Pack down" },
] as const;

export default async function RunningOrder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await loadEvent(id);
  const whoName = (w: string) => (SEAT_KEYS.includes(w as SeatKey) ? seatLabel(b.seats, w as SeatKey) : w);

  return (
    <div className="flex flex-col gap-10">
      <PageTitle eyebrow={seatLabel(b.seats, "programme")} title="Running order" right={<PrintButton label="Print it" />} />
      <Note lead="A first draft. Move things until it feels right.">
        Setup, the thing itself, pack down. A time, what happens, and who is on. I have put in a first draft for this kind of event. Move things until it feels right, then give everyone on it the same sheet with the same times. Changes save as you go.
      </Note>

      <div className="grid md:grid-cols-12 gap-10">
        <div className="md:col-span-8 flex flex-col gap-8">
          {PHASES.map((ph) => {
            const items = b.runningOrder.filter((r) => r.phase === ph.key);
            return (
              <section key={ph.key} className="flex flex-col gap-2">
                <h2 className="display-md text-2xl">{ph.name}</h2>
                <div className="rule-top">
                  {items.length === 0 ? <p className="py-3 text-sm text-muted">Nothing here yet.</p> : null}
                  {items.map((r) => (
                    <AutoSaveForm key={r.id} action={saveRunningOrder.bind(null, id)} className="grid grid-cols-[80px_1fr] sm:grid-cols-[80px_1fr_160px_auto] gap-2 items-center py-2 border-b border-rule">
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="phase" value={r.phase} />
                      <input name="time" type="time" className="field min-h-[44px] num" defaultValue={r.time} readOnly={b.readOnly} />
                      <input name="what" className="field min-h-[44px]" defaultValue={r.what} readOnly={b.readOnly} />
                      <select name="who" className="field min-h-[44px]" defaultValue={r.who} disabled={b.readOnly}>
                        {b.seats.filter((x) => x.mode !== "off").map((x) => (
                          <option key={x.key} value={x.key}>{seatLabel(b.seats, x.key)}</option>
                        ))}
                        {!SEAT_KEYS.includes(r.who as SeatKey) && r.who ? <option value={r.who}>{r.who}</option> : null}
                      </select>
                      {!b.readOnly ? (
                        <div className="flex gap-1.5 col-span-2 sm:col-span-1 justify-end no-print">
                          <button className="btn btn-sm" type="submit" formAction={removeRunningOrder.bind(null, id, r.id)} aria-label="Remove">×</button>
                        </div>
                      ) : <span className="text-sm text-muted">{whoName(r.who)}</span>}
                    </AutoSaveForm>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
        <div className="md:col-span-4 no-print">
          {!b.readOnly ? (
            <form action={saveRunningOrder.bind(null, id)} className="card flex flex-col gap-3">
              <span className="eyebrow">Add a line</span>
              <input name="time" type="time" className="field" defaultValue="12:00" />
              <input name="what" className="field" placeholder="What happens" required />
              <select name="who" className="field" defaultValue="programme">
                {b.seats.filter((x) => x.mode !== "off").map((x) => (
                  <option key={x.key} value={x.key}>{seatLabel(b.seats, x.key)}</option>
                ))}
              </select>
              <select name="phase" className="field" defaultValue="main">
                {PHASES.map((p) => (
                  <option key={p.key} value={p.key}>{p.name}</option>
                ))}
              </select>
              <button className="btn btn-solid" type="submit">Add</button>
            </form>
          ) : null}
        </div>
      </div>
    </div>
  );
}
