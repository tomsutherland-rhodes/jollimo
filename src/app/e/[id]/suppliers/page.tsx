import { loadEvent } from "@/lib/events";
import { seatLabel, seatLabelLower } from "@/lib/seats";
import { appUrl, mailConfigured } from "@/lib/mail";
import { fmt } from "@/lib/money";
import { defaultBrief, sponsorBrief } from "@/lib/briefs";
import { longDate, shortDate } from "@/lib/dates";
import { PageTitle, Note, Notice, SeatTag } from "@/components/ui";
import { addSupplier, removeSupplier, saveSupplier, sendBrief } from "../actions";

export default async function Suppliers({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { id } = await params;
  const { err } = await searchParams;
  const b = await loadEvent(id);
  const cur = b.event.currency;
  const sponsorshipOn = b.seats.some((s) => s.key === "sponsorship" && s.mode !== "off");
  const suppliers = b.suppliers.filter((s) => s.kind !== "sponsor");
  const sponsors = b.suppliers.filter((s) => s.kind === "sponsor");

  // What actually happened to the last brief we tried to send them. briefSentAt only
  // records success, so on its own a failed attempt looks identical to no attempt.
  const lastBriefStatus = (email: string): string | null => {
    const mine = b.messages
      .filter((m) => m.kind === "brief" && m.toEmail === email.toLowerCase())
      .sort((a, z) => a.createdAt.localeCompare(z.createdAt));
    return mine.length ? mine[mine.length - 1].status : null;
  };

  return (
    <div className="flex flex-col gap-10">
      <PageTitle eyebrow={`${seatLabel(b.seats, "ops")}, ${seatLabelLower(b.seats, "catering")} and ${seatLabelLower(b.seats, "sponsorship")}`} title={sponsorshipOn ? "Suppliers and sponsors" : "Suppliers"} />
      {/* The quote stays on this page. It is not pushed into the money page, and nothing here may
          say that it is: the figure you agree is put there by hand, against the role it belongs to.
          Paying suppliers is not something Jollimo does — see "Not doing, and why" in the README.
          This note used to claim the quote became the agreed figure on the money page, which it
          never did, because there is no link between a supplier and a money line at all. */}
      <Note lead="Add them. I send the brief. They reply here.">
        Two quotes for anything that costs real money. The brief is written for you, you add their email, and they reply on a link that lands here. Nothing lives in your inbox. When you have picked one, tick chosen: they are the ones who turn up on the day page, with what they are bringing. Their price stays here beside their reply &mdash; put the figure you agree on the money page yourself, against the role it belongs to, so the budget and the report stay right.
      </Note>

      {err === "send" ? (
        <Notice>That brief did not send, so it is not marked as sent. Check the address, then try again.</Notice>
      ) : err === "nomail" ? (
        <Notice>Email is not connected on this server, so the brief was written and logged under Messages but not sent. Copy the reply link to them yourself for now.</Notice>
      ) : null}

      <div className="grid md:grid-cols-12 gap-10">
        <div className="md:col-span-8 flex flex-col gap-6">
          {suppliers.length === 0 ? <p className="text-muted">No suppliers yet. Add one on the right. Caterer, venue, hire company, cake, photographer, band.</p> : null}
          {sponsorshipOn ? <h2 className="display-md text-2xl">Suppliers</h2> : null}
          {[...suppliers, ...(sponsorshipOn ? [null] : []), ...sponsors].map((s, idx) => s === null ? (
            <div key="sponsors-head" className="flex flex-col gap-2 pt-6">
              <h2 className="display-md text-2xl">Sponsors</h2>
              <p className="text-sm text-muted">{sponsors.length === 0 ? "Nobody asked yet. Add a business on the right and pick Sponsor. The letter asks for a prize, a voucher or a contribution, and tells them what they get back." : `${sponsors.filter((x) => x.repliedAt).length} of ${sponsors.length} have replied.`}</p>
            </div>
          ) : (
            <details key={s.id ?? idx} className="card" open={!s.repliedAt && !s.briefSentAt}>
              <summary className="cursor-pointer flex flex-wrap justify-between gap-3 items-baseline">
                <span className="flex flex-col">
                  <span className="text-lg font-medium">{s.name}{s.chosen ? <span className="text-accent"> · {s.kind === "sponsor" ? "confirmed" : "chosen"}</span> : null}</span>
                  <span className="text-sm text-muted">{s.forWhat || "no note"} · <SeatTag seat={s.seatKey} label={seatLabel(b.seats, s.seatKey)} /></span>
                </span>
                <span className="text-sm font-medium">
                  {(() => {
                    const st = lastBriefStatus(s.email);
                    const failed = st === "failed" || st === "bounced";
                    if (s.repliedAt) return `Replied ${shortDate(s.repliedAt.slice(0, 10))}${s.quote != null ? `, ${fmt(s.quote, cur)}` : ""}`;
                    if (failed) return <span className="text-accent">Brief did not send</span>;
                    if (s.briefSentAt) return `Brief sent ${shortDate(s.briefSentAt.slice(0, 10))}, waiting`;
                    return "Brief not sent";
                  })()}
                </span>
              </summary>
              <div className="mt-5 flex flex-col gap-5">
                {s.replyText ? (
                  <div className="note" style={{ borderLeftColor: "#161616" }}>
                    <strong style={{ color: "#161616" }}>{s.name} replied</strong> {s.replyText}
                  </div>
                ) : null}
                <form action={saveSupplier.bind(null, id)} className="flex flex-col gap-3">
                  <input type="hidden" name="id" value={s.id} />
                  <div className="grid sm:grid-cols-2 gap-3">
                    <input name="name" className="field" defaultValue={s.name} readOnly={b.readOnly} />
                    <input name="email" type="email" className="field" defaultValue={s.email} placeholder="Email" readOnly={b.readOnly} />
                    <input name="forWhat" className="field" defaultValue={s.forWhat} placeholder="For what" readOnly={b.readOnly} />
                    <select name="seat" className="field" defaultValue={s.seatKey} disabled={b.readOnly}>
                      {b.seats.filter((x) => x.mode !== "off").map((x) => (
                        <option key={x.key} value={x.key}>{seatLabel(b.seats, x.key)}</option>
                      ))}
                    </select>
                  </div>
                  <label className="label">{s.kind === "sponsor" ? "The ask" : "The brief"}</label>
                  <textarea name="brief" className="field" defaultValue={s.briefText} readOnly={b.readOnly || Boolean(s.briefSentAt)} rows={5} />
                  <div className="grid sm:grid-cols-[1fr_auto] gap-3 items-center">
                    <label className="flex items-center gap-2 text-sm">{s.kind === "sponsor" ? "Worth" : "Quote"} <input name="quote" className="field num sm:w-40" defaultValue={s.quote ?? ""} placeholder={cur} inputMode="decimal" readOnly={b.readOnly} /></label>
                    <label className="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" name="chosen" className="w-5 h-5" defaultChecked={s.chosen} disabled={b.readOnly} /> {s.kind === "sponsor" ? "Confirmed" : "Chosen"}</label>
                  </div>
                  {!b.readOnly ? (
                    <div className="flex flex-wrap gap-2">
                      <button className="btn btn-sm btn-solid" type="submit">Save</button>
                      <button className="btn btn-sm btn-accent" type="submit" formAction={sendBrief.bind(null, id, s.id)}>{s.briefSentAt ? "Send it again" : s.kind === "sponsor" ? "Send the ask" : "Send the brief"}</button>
                      <button className="btn btn-sm" type="submit" formAction={removeSupplier.bind(null, id, s.id)}>Remove</button>
                    </div>
                  ) : null}
                </form>
                <p className="text-xs text-muted break-all">Reply link. {appUrl()}/r/{s.token}</p>
              </div>
            </details>
          ))}
        </div>

        <div className="md:col-span-4 flex flex-col gap-6">
          {!b.readOnly ? (
            <form action={addSupplier.bind(null, id)} className="card flex flex-col gap-3">
              <span className="eyebrow">Add a supplier{sponsorshipOn ? " or sponsor" : ""}</span>
              {sponsorshipOn ? (
                <select name="kind" className="field" defaultValue="supplier">
                  <option value="supplier">Supplier. We buy from them</option>
                  <option value="sponsor">Sponsor. They give us something</option>
                </select>
              ) : null}
              <input name="name" className="field" placeholder="Their name or business" required />
              <input name="email" type="email" className="field" placeholder="Email" />
              <input name="forWhat" className="field" placeholder={sponsorshipOn ? "For what. Catering for 40, or a raffle prize" : "For what. Catering for 40, say"} />
              <select name="seat" className="field" defaultValue="ops">
                {b.seats.filter((x) => x.mode !== "off").map((x) => (
                  <option key={x.key} value={x.key}>{seatLabel(b.seats, x.key)}</option>
                ))}
              </select>
              <details>
                <summary className="text-sm cursor-pointer">Change what the letter says</summary>
                <p className="help mt-2">Leave this alone and the letter is written for you, one way for a supplier and another for a sponsor.</p>
                <textarea name="brief" className="field mt-2" rows={6} placeholder={sponsorshipOn ? sponsorBrief(b.event.name, longDate(b.event.date), b.event.place, b.event.headcount, b.event.purpose, "") : defaultBrief(b.event.name, longDate(b.event.date), b.event.place, b.event.headcount, "")} />
              </details>
              <button className="btn btn-solid" type="submit">Add</button>
            </form>
          ) : null}
          {!mailConfigured() ? (
            <Notice>Email is not connected yet, so briefs are written and logged under Messages but not sent. Copy the reply link to them yourself for now.</Notice>
          ) : null}
        </div>
      </div>
    </div>
  );
}
