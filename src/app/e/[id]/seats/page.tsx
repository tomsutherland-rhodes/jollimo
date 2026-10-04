import { loadEvent, personName } from "@/lib/events";
import { SEATS } from "@/lib/knowledge";
import { PageTitle, Note, Why } from "@/components/ui";
import { fillSeat, leaveSeat, toggleSeatEnabled } from "../actions";

export default async function Seats({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await loadEvent(id);
  const held = b.seats.filter((s) => s.enabled && s.personIds.length > 0).length;
  const total = b.seats.filter((s) => s.enabled).length;

  return (
    <div className="flex flex-col gap-10">
      <PageTitle eyebrow="The committee" title="Roles" />
      <Note lead={held === 0 ? "You are in every seat. Hand some over." : `You have handed over ${held} of ${total}.`}>
        Every event has the same seats, whether it is a party for twelve or a fair for five hundred. Until you hand one over, you are sitting in it. That is fine for a small do. For anything bigger, {held === 0 ? "start handing them over" : `you have handed over ${held} of ${total}`}. A seat can have more than one person in it. Two people on catering at a braai is normal.
      </Note>

      <div className="grid md:grid-cols-2 gap-6">
        {b.seats.map((s) => {
          const d = SEATS[s.key];
          const holders = s.personIds.map((pid) => ({ id: pid, name: personName(b.people, pid), email: b.people.find((p) => p.id === pid)?.email ?? "" }));
          return (
            <div key={s.key} className={`card flex flex-col gap-4 ${!s.enabled ? "opacity-60" : ""}`}>
              <div className="flex justify-between items-start gap-3">
                <div className="flex flex-col gap-1">
                  <span className="display-md text-2xl">{d.name}</span>
                  <span className="text-sm text-muted">{d.short}</span>
                </div>
                {!b.readOnly && (s.key === "sponsorship" || s.key === "volunteers") ? (
                  <form action={toggleSeatEnabled.bind(null, id, s.key)}>
                    <button className="btn btn-sm" type="submit">{s.enabled ? "Switch off" : "Switch on"}</button>
                  </form>
                ) : null}
              </div>
              <Why label="The job">{d.job}</Why>
              <div className="rule-top">
                {holders.length === 0 ? (
                  <div className="row text-sm"><span className="text-muted">Held by you, {b.session.account.name}, for now</span></div>
                ) : (
                  holders.map((h) => (
                    <div key={h.id} className="row text-sm">
                      <span><span className="font-medium">{h.name}</span>{h.email ? <span className="text-muted"> · {h.email}</span> : null}</span>
                      {!b.readOnly ? (
                        <form action={leaveSeat.bind(null, id, s.key, h.id)}>
                          <button className="btn btn-sm" type="submit">Remove</button>
                        </form>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
              {!b.readOnly && s.enabled ? (
                <form action={fillSeat.bind(null, id)} className="flex flex-col sm:flex-row gap-2">
                  <input type="hidden" name="seat" value={s.key} />
                  <input name="name" className="field" placeholder="Name" required />
                  <input name="email" type="email" className="field" placeholder="Email" />
                  <button className="btn btn-solid" type="submit">Add</button>
                </form>
              ) : null}
            </div>
          );
        })}
      </div>
      <Why label="What happens when I add someone">They get an email from Jollimo with the job in plain words and a link. They sign in with that same email and see this event. No password.</Why>
    </div>
  );
}
