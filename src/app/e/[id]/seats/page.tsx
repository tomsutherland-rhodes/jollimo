import { loadEvent, personName } from "@/lib/events";
import { SEATS } from "@/lib/knowledge";
import { seatLabel } from "@/lib/seats";
import { SEAT_MODES, type SeatMode } from "@/lib/types";
import { PageTitle, Note, Why } from "@/components/ui";
import { CopyJoinLink } from "@/components/CopyJoinLink";
import { fillSeat, leaveSeat, makeJoinLink, setSeatMode } from "../actions";

// The three states, in words a person would use. "In-house" and "outsourced" are our words.
const MODE_WORD: Record<SeatMode, string> = {
  in_house: "Ours to do",
  outsourced: "Someone else is doing it",
  off: "Not needed",
};

export default async function Seats({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await loadEvent(id);
  const held = b.seats.filter((s) => s.mode === "in_house" && s.personIds.length > 0).length;
  const total = b.seats.filter((s) => s.mode !== "off").length;
  // The pane shows the roles this event actually uses. A role that is switched off is not one of
  // them, so its card goes: see the strip below the grid, which is where it can be brought back.
  const on = b.seats.filter((s) => s.mode !== "off");
  const off = b.seats.filter((s) => s.mode === "off");

  return (
    <div className="flex flex-col gap-10">
      <PageTitle eyebrow="The committee" title="Roles" />
      <Note lead={held === 0 ? "You are in every seat. Hand some over." : `You have handed over ${held} of ${total}.`}>
        Every event has the same seats, whether it is a party for twelve or a fair for five hundred. Until you hand one over, you are sitting in it. That is fine for a small do. For anything bigger, {held === 0 ? "start handing them over" : `you have handed over ${held} of ${total}`}. A seat can have more than one person in it. Two people on catering at a braai is normal. Rename any seat to what your committee calls it, and turn off the ones this event does not need.
      </Note>

      <div className="grid md:grid-cols-2 gap-6">
        {on.map((s) => {
          const d = SEATS[s.key];
          const seatName = seatLabel(b.seats, s.key);
          const holders = s.personIds.map((pid) => {
            const p = b.people.find((x) => x.id === pid);
            return { id: pid, name: personName(b.people, pid), email: p?.email ?? "", phone: p?.phone ?? "" };
          });
          const faded = s.mode === "outsourced" ? "opacity-70" : "";
          return (
            <div key={s.key} className={`card flex flex-col gap-4 ${faded}`}>
              <div className="flex justify-between items-start gap-3">
                <div className="flex flex-col gap-1">
                  <span className="display-md text-2xl">{seatName}</span>
                  <span className="text-sm text-muted">{d.short}</span>
                </div>
                {!b.readOnly && b.isOwner ? (
                  <form action={setSeatMode.bind(null, id, s.key)} className="flex flex-col gap-2 items-stretch">
                    <input
                      name="name"
                      className="field text-sm"
                      defaultValue={s.name ?? ""}
                      placeholder={d.name}
                      maxLength={40}
                      aria-label="What you call this role"
                    />
                    <div className="flex items-center gap-2">
                      <select name="mode" className="field text-sm flex-1" defaultValue={s.mode} aria-label="Is this role on?">
                        {SEAT_MODES.map((m) => (
                          <option key={m} value={m}>{MODE_WORD[m]}</option>
                        ))}
                      </select>
                      <button className="btn btn-sm" type="submit">Save</button>
                    </div>
                  </form>
                ) : null}
              </div>
              {s.mode === "outsourced" ? (
                <div className="text-sm text-muted italic">Someone else is doing this one, so its steps are off the work page. The role stays on the lists.</div>
              ) : null}
              {!b.readOnly && b.isOwner ? (
                <Why label="Renaming a role">Type what your committee calls it and it changes everywhere the role is named: the to-do list, the budget, the running order, the day page, the briefs, and the invitation email. Leave the box empty to go back to Jollimo&apos;s name for it.</Why>
              ) : null}
              <Why label="The job">{d.job}</Why>
              <a href={`/e/${id}/seats/${s.key}`} className="btn btn-sm">View your role brief</a>
              <div className="rule-top">
                {holders.length === 0 ? (
                  <div className="row text-sm"><span className="text-muted">{b.isOwner ? `Held by you, ${b.session.account.name}, for now` : `Held by ${b.ownerName} for now`}</span></div>
                ) : (
                  holders.map((h) => (
                    <div key={h.id} className="row text-sm">
                      <span><span className="font-medium">{h.name}</span>{h.email ? <span className="text-muted"> · {h.email}</span> : null}{h.phone ? <span className="text-muted"> · {h.phone}</span> : null}</span>
                      {!b.readOnly && b.isOwner ? (
                        <span className="flex items-start gap-2">
                          {h.email ? <CopyJoinLink who={h.name} action={makeJoinLink.bind(null, id, h.id)} /> : null}
                          <form action={leaveSeat.bind(null, id, s.key, h.id)}>
                            <button className="btn btn-sm" type="submit">Remove</button>
                          </form>
                        </span>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
              {!b.readOnly && b.isOwner && s.mode === "in_house" ? (
                <form action={fillSeat.bind(null, id)} className="flex flex-col sm:flex-row gap-2">
                  <input type="hidden" name="seat" value={s.key} />
                  <input name="name" className="field" placeholder="Name" required />
                  <input name="email" type="email" className="field" placeholder="Email" />
                  <input name="phone" type="tel" className="field" placeholder="Phone" />
                  <button className="btn btn-solid" type="submit">Add</button>
                </form>
              ) : null}
            </div>
          );
        })}
      </div>
      {/* The roles this event does not use. Gone from the pane above, but not gone for good: a
          switched-off role keeps its name, its brief and its steps, and this is the way back. */}
      {off.length > 0 ? (
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2 text-sm text-muted">
          <span className="eyebrow">Switched off for this event</span>
          {off.map((s) => {
            const stillIn = s.personIds.map((pid) => personName(b.people, pid)).filter(Boolean);
            return (
              <span key={s.key} className="flex items-baseline gap-2">
                <span>{seatLabel(b.seats, s.key)}</span>
                {stillIn.length > 0 ? <span>&mdash; {stillIn.join(", ")} is still in it</span> : null}
                {!b.readOnly && b.isOwner ? (
                  <form action={setSeatMode.bind(null, id, s.key)} className="inline">
                    {/* The name travels with it, so bringing it back does not lose a rename. */}
                    <input type="hidden" name="name" value={s.name ?? ""} />
                    <input type="hidden" name="mode" value="in_house" />
                    <button className="underline underline-offset-4" type="submit">turn it back on</button>
                  </form>
                ) : null}
              </span>
            );
          })}
        </div>
      ) : null}
      <Why label="What happens when I add someone">They get an email from Jollimo with the job in plain words and a link. They press it and they are in, with no password and nothing to set up. If the email does not arrive, or they would rather you sent it, press Copy join link beside their name and send it yourself by WeChat, WhatsApp or a text. A link works once, so press again for a fresh one.</Why>
    </div>
  );
}
