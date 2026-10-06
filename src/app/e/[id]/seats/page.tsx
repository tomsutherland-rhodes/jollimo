import Link from "next/link";
import { loadEvent, personName } from "@/lib/events";
import { SEATS } from "@/lib/knowledge";
import { seatLabel } from "@/lib/seats";
import { SEAT_KEYS, SEAT_MODES, type SeatKey, type SeatMode } from "@/lib/types";
import { PageTitle, Note, Why } from "@/components/ui";
import { CopyJoinLink } from "@/components/CopyJoinLink";
import { SaveBar } from "@/components/SaveBar";
import { fillSeat, leaveSeat, makeJoinLink, saveSeats } from "../actions";

// The ten roles as one sheet, the way a committee would draw them on a whiteboard: a name, who is in
// it, where it stands and what is still open, so a row can be read across and the roles compared
// down a column. It saves as a sheet too — change several rows, press Save once.
//
// A role this event is not using stays in the sheet, at the bottom and faded. It used to be taken
// out of the grid and listed underneath instead, which meant the control that switched it off was
// not the control that switched it back on. It is a column now, so it is one control either way.

const MODE_WORD: Record<SeatMode, string> = {
  in_house: "Ours to do",
  outsourced: "Someone else is doing it",
  off: "Not needed",
};

const MODE_DOT: Record<SeatMode, string> = {
  in_house: "bg-accent",
  outsourced: "bg-ink-soft",
  off: "bg-rule",
};

type Bundle = Awaited<ReturnType<typeof loadEvent>>;

function RoleRow({ s, b, id, canEdit }: { s: Bundle["seats"][number]; b: Bundle; id: string; canEdit: boolean }) {
  const d = SEATS[s.key];
  const base = `/e/${id}`;
  const holders = s.personIds.map((pid) => {
    const p = b.people.find((x) => x.id === pid);
    return { id: pid, name: personName(b.people, pid), email: p?.email ?? "", phone: p?.phone ?? "" };
  });
  const mine = b.steps.filter((x) => x.seatKey === s.key && !x.done);
  // Late is the same test the to-do list uses, so the two pages cannot disagree.
  const late = mine.filter((x) => b.toGo >= 0 && x.dueDay > b.toGo).length;
  const off = s.mode === "off";

  return (
    <tr className={`border-t border-rule align-top ${off ? "opacity-60" : ""}`}>
      <td className="py-5 pr-6">
        <div className="flex flex-col">
          {canEdit ? (
            <input
              form="seats"
              name={`name-${s.key}`}
              className="display-md -mx-2 w-full rounded-lg border border-transparent bg-transparent px-2 py-1 text-xl text-ink outline-none transition-colors hover:border-rule focus:border-ink focus:bg-paper"
              defaultValue={s.name ?? ""}
              placeholder={d.name}
              maxLength={40}
              aria-label={`What you call the ${d.name} role`}
            />
          ) : (
            <span className="display-md px-2 py-1 text-xl">{seatLabel(b.seats, s.key)}</span>
          )}
          <span className="mt-1 text-xs text-muted">{d.short}</span>
          <details className="mt-2">
            <summary className="cursor-pointer text-xs text-muted hover:text-ink">What the job is</summary>
            <p className="mt-2 max-w-md text-sm text-ink-soft">{d.job}</p>
          </details>
          <Link href={`${base}/seats/${s.key}`} className="mt-2 text-xs text-muted underline underline-offset-4 hover:text-ink">
            Your role brief
          </Link>
        </div>
      </td>

      <td className="py-5 pr-6">
        {holders.length === 0 ? (
          <span className="text-xs text-muted">{b.isOwner ? `You, ${b.session.account.name}, for now` : `${b.ownerName}, for now`}</span>
        ) : (
          <ul className="flex flex-col gap-3">
            {holders.map((h) => (
              <li key={h.id} className="flex items-start justify-between gap-3">
                <span className="flex min-w-0 flex-col">
                  <span className="font-medium">{h.name}</span>
                  {h.email ? <span className="truncate text-xs text-muted">{h.email}</span> : null}
                  {h.phone ? <span className="text-xs text-muted">{h.phone}</span> : null}
                </span>
                {canEdit ? (
                  <span className="flex shrink-0 items-center gap-2">
                    {h.email ? <CopyJoinLink who={h.name} action={makeJoinLink.bind(null, id, h.id)} /> : null}
                    <form action={leaveSeat.bind(null, id, s.key, h.id)}>
                      <button className="btn btn-sm" type="submit" aria-label={`Take ${h.name} out of the ${d.name} role`}>
                        Remove
                      </button>
                    </form>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {canEdit && s.mode === "in_house" ? (
          <details className="mt-3">
            <summary className="cursor-pointer text-xs text-muted hover:text-ink">Add someone</summary>
            <form action={fillSeat.bind(null, id)} className="mt-2 flex max-w-xs flex-col gap-2">
              <input type="hidden" name="seat" value={s.key} />
              <input name="name" className="field" placeholder="Name" required />
              <input name="email" type="email" className="field" placeholder="Email" />
              <input name="phone" type="tel" className="field" placeholder="Phone" />
              <button className="btn btn-sm btn-solid self-start" type="submit">Add</button>
            </form>
          </details>
        ) : null}
      </td>

      <td className="py-5 pr-6">
        <div className="flex items-center gap-2">
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${MODE_DOT[s.mode]}`} />
          {canEdit ? (
            <select
              form="seats"
              name={`mode-${s.key}`}
              className="field text-sm"
              defaultValue={s.mode}
              aria-label={`Is ${d.name} needed for this event?`}
            >
              {SEAT_MODES.map((m) => (
                <option key={m} value={m}>{MODE_WORD[m]}</option>
              ))}
            </select>
          ) : (
            <span className="text-sm">{MODE_WORD[s.mode]}</span>
          )}
        </div>
        {s.mode === "outsourced" ? <p className="mt-2 text-xs italic text-muted">Someone else&apos;s job, so its steps are off the to-do list. The role stays on the budgets and the lists.</p> : null}
      </td>

      <td className="py-5">
        {s.mode === "outsourced" ? (
          <span className="text-xs text-muted">Not ours to do</span>
        ) : mine.length === 0 ? (
          <span className="text-xs text-muted">Nothing open</span>
        ) : (
          <Link href={`${base}/steps?seat=${s.key}`} className="text-sm underline underline-offset-4">
            <span className="num">{mine.length}</span> open
            {late > 0 ? <span className="text-late"> &middot; {late} late</span> : null}
          </Link>
        )}
      </td>
    </tr>
  );
}

export default async function Seats({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await loadEvent(id);
  const canEdit = !b.readOnly && b.isOwner;
  const held = b.seats.filter((s) => s.mode === "in_house" && s.personIds.length > 0).length;
  const inPlay = b.seats.filter((s) => s.mode !== "off").length;
  // In play first, in the order the roles are written everywhere else, then the ones this event is
  // not using.
  const order = SEAT_KEYS as readonly SeatKey[];
  const rows = [...b.seats].sort(
    (x, y) => Number(x.mode === "off") - Number(y.mode === "off") || order.indexOf(x.key) - order.indexOf(y.key),
  );
  const unused = b.seats.length - inPlay;

  return (
    <div className="flex flex-col gap-8">
      <PageTitle eyebrow="The committee" title="Roles" />
      <Note lead={held === 0 ? "You are in every seat. Hand some over." : `You have handed over ${held} of ${inPlay}.`}>
        Every event has the same ten roles, whether it is a party for twelve or a fair for five hundred. Until you hand one over, you are sitting in it. That is fine for a small do.
        For anything bigger, {held === 0 ? "start handing them over" : `you have handed over ${held} of ${inPlay}`}. A role can have more than one person in it &mdash; two people on catering at a braai is normal.
        Rename any of them to what your committee calls it, and set the ones this event does not need to Not needed.
      </Note>

      {/* One form for the sheet. The fields live in the table below and belong to it by its id, so
          they can be inside table cells, where a form element cannot go. */}
      {canEdit ? <form id="seats" action={saveSeats.bind(null, id)} /> : null}
      {canEdit ? (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <SaveBar />
          <Why label="Renaming a role">
            Type what your committee calls it and it changes everywhere the role is named: the to-do list, the budget, the running order, the day page, the briefs, and the invitation email.
            Leave the box empty to go back to Jollimo&apos;s name for it. Changes save together, so change as many rows as you like and press Save once.
          </Why>
        </div>
      ) : null}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[46rem] border-collapse text-sm">
          <thead>
            <tr>
              <th className="eyebrow pb-3 pr-6 text-left font-medium">Role</th>
              <th className="eyebrow pb-3 pr-6 text-left font-medium">Who is in it</th>
              <th className="eyebrow pb-3 pr-6 text-left font-medium">Where it stands</th>
              <th className="eyebrow pb-3 text-left font-medium">Work</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <RoleRow key={s.key} s={s} b={b} id={id} canEdit={canEdit} />
            ))}
          </tbody>
        </table>
      </div>

      {unused > 0 ? (
        <p className="text-sm text-muted">
          {unused === 1 ? "One role is" : `${unused} roles are`} set to Not needed for this event. They stay at the bottom of the sheet, faded, with their brief and their steps
          kept: set one back to Ours to do and it is in play again, everywhere.
        </p>
      ) : null}

      <Why label="What happens when I add someone">
        They get an email from Jollimo with the job in plain words and a link. They press it and they are in, with no password and nothing to set up. If the email does not arrive, or they
        would rather you sent it, press Copy join link beside their name and send it yourself by WeChat, WhatsApp or a text. A link works once, so press again for a fresh one.
      </Why>
    </div>
  );
}
