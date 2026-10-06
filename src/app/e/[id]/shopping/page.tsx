import { loadEvent } from "@/lib/events";
import { seatLabel } from "@/lib/seats";
import { PageTitle, Note, SeatTag } from "@/components/ui";
import { PrintButton } from "@/components/PrintButton";
import { addShoppingLine, redoQuantities, removeShoppingLine, toggleBought } from "../actions";

export default async function Shopping({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await loadEvent(id);
  const coming = b.guests.filter((g) => g.coming).reduce((a, g) => a + g.partySize, 0);
  const lines = [...b.shopping].sort((a, c) => (a.item === "Ice" ? -1 : c.item === "Ice" ? 1 : a.seatKey.localeCompare(c.seatKey) || a.item.localeCompare(c.item)));
  const bought = lines.filter((l) => l.bought).length;

  return (
    <div className="flex flex-col gap-10">
      <PageTitle eyebrow={seatLabel(b.seats, "catering")} title="Shopping" right={<PrintButton label="Print the list" />} />
      <Note lead={`Sums for ${b.event.headcount} people${b.event.hotWeather ? " on a hot day" : ""}.${coming > 0 ? ` ${coming} have said yes so far.` : ""}`}>
        There is a margin on top of every line, because running out is worse than having some over. Ice is first because there is never enough ice.
        {coming > 0 ? " When replies are in, redo the sums from the number who said yes." : ""}
      </Note>

      <div className="grid md:grid-cols-12 gap-10">
        <div className="md:col-span-8 flex flex-col gap-4">
          <div className="flex justify-between text-sm text-muted">
            <span>{bought} of {lines.length} bought</span>
          </div>
          <div className="rule-top">
            {lines.map((l) => (
              <div key={l.id} className="flex gap-4 items-center py-3 border-b border-rule">
                <form action={toggleBought.bind(null, id, l.id)}>
                  <button className="tick" data-done={String(l.bought)} type="submit" aria-label="Bought">{l.bought ? "✓" : ""}</button>
                </form>
                <span className={`flex-1 ${l.bought ? "line-through text-muted" : ""}`}>
                  <span className="font-medium">{l.item}</span>{l.isSpare ? <span className="text-accent text-xs ml-2">spare</span> : null}
                  <span className="block text-xs text-muted"><SeatTag seat={l.seatKey} label={seatLabel(b.seats, l.seatKey)} />{l.source === "hand" ? " · added by you" : ""}</span>
                </span>
                <span className="num font-medium whitespace-nowrap">{l.quantity} {l.unit}</span>
                {!b.readOnly ? (
                  <form action={removeShoppingLine.bind(null, id, l.id)} className="no-print">
                    <button className="btn btn-sm" type="submit" aria-label="Remove">×</button>
                  </form>
                ) : null}
              </div>
            ))}
          </div>
        </div>

        <div className="md:col-span-4 flex flex-col gap-6 no-print">
          {!b.readOnly ? (
            <>
              <form action={redoQuantities.bind(null, id)} className="card flex flex-col gap-3">
                <span className="eyebrow">Redo the sums</span>
                <p className="text-sm text-muted">Replaces every line Jollimo worked out. Lines you added yourself stay.</p>
                <label className="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" name="useReplies" className="w-5 h-5" defaultChecked={coming > 0} disabled={coming === 0} /> Use the {coming || "0"} who said yes, not the guess of {b.event.headcount}</label>
                <button className="btn" type="submit">Redo</button>
              </form>
              <form action={addShoppingLine.bind(null, id)} className="card flex flex-col gap-3">
                <span className="eyebrow">Add something</span>
                <input name="item" className="field" placeholder="What" required />
                <div className="grid grid-cols-2 gap-2">
                  <input name="quantity" className="field num" placeholder="How many" inputMode="decimal" />
                  <input name="unit" className="field" placeholder="Unit" />
                </div>
                <select name="seat" className="field" defaultValue="catering">
                  {b.seats.filter((x) => x.mode !== "off").map((x) => (
                    <option key={x.key} value={x.key}>{seatLabel(b.seats, x.key)}</option>
                  ))}
                </select>
                <label className="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" name="spare" className="w-5 h-5" /> This is a spare, for when something goes wrong</label>
                <button className="btn btn-solid" type="submit">Add</button>
              </form>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
