import Link from "next/link";
import { loadEvent, personName, STAGE_LABEL } from "@/lib/events";
import { catalogue, SEATS, isCoreSeat, seatDescription } from "@/lib/knowledge";
import { committeeTitle } from "@/lib/committee";
import { seatJob, seatLabel, seatRank, seatShort } from "@/lib/seats";
import { dueLabel } from "@/lib/dates";
import { SEAT_KEYS, SEAT_MODES, type SeatKey, type SeatMode } from "@/lib/types";
import { PageTitle, Note, Why } from "@/components/ui";
import { CopyJoinLink } from "@/components/CopyJoinLink";
import { SaveBar } from "@/components/SaveBar";
import { Submit } from "@/components/Submit";
import { AutoSaveForm } from "@/components/AutoSaveForm";
import { addSeat, allocateStep, clearSeatJobs, fillSeat, leaveSeat, makeJoinLink, removeSeat, restoreSeat, saveSeats, setPersonAdmin } from "../actions";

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

function RoleRow({ s, b, id, canEdit, sure, giving, usualSeat }: { s: Bundle["seats"][number]; b: Bundle; id: string; canEdit: boolean; sure: string | null; giving: boolean; usualSeat: Map<string, SeatKey> }) {
  const d = seatDescription(s.key);
  const role = seatLabel(b.seats, s.key);
  const base = `/e/${id}`;
  const holders = s.personIds.map((pid) => {
    const p = b.people.find((x) => x.id === pid);
    return { id: pid, name: personName(b.people, pid), email: p?.email ?? "", phone: p?.phone ?? "", admin: p?.isAdmin === true };
  });
  const mine = b.steps.filter((x) => x.seatKey === s.key && !x.done);
  // What this row is really about. One of Jollimo's ten is its own job; a role the committee made up
  // is a person, and if they said which job that person is doing then that job's work is this row's
  // work — otherwise a seat called Daniel would be offered the whole catalogue and none of the money.
  const really = isCoreSeat(s.key) ? s.key : (s.basedOn ?? null);
  // Jobs that are on this role but were not meant to be: the template puts them somewhere else. Worth
  // saying out loud, because in two years nobody will remember why the chair booked the toilets.
  const movedHere = b.steps.filter((x) => x.seatKey === s.key).filter((x) => {
    const usually = usualSeat.get(x.title);
    return usually && usually !== s.key && usually !== really;
  });
  // What this role could be given. First the jobs that belong to it and are sitting with somebody
  // else, which is the common case, then everything else on the event so that any move is possible.
  const elsewhere = b.steps.filter((x) => x.seatKey !== s.key && !x.done);
  const shouldBeHere = elsewhere.filter((x) => usualSeat.get(x.title) === really);
  const rest = elsewhere.filter((x) => usualSeat.get(x.title) !== really);
  // Late is the same test the to-do list uses, so the two pages cannot disagree.
  const late = mine.filter((x) => b.toGo >= 0 && x.dueDay > b.toGo).length;
  const off = s.mode === "off";
  // The ten briefs talk about venues, doors, floats and running orders, which is not what a trip or
  // a retreat is. On those two kinds of event the sheet keeps quiet about the job — unless the
  // committee has written a brief of its own, because their words are theirs, and hiding those
  // would be worse than the noise this is avoiding.
  //
  // A role the committee made up keeps quiet only when there is nothing of Jollimo's behind it at
  // all: one that stands in for a job has that job's words to show, and hiding them would be hiding
  // the reason they said what it stands in for.
  const quietAboutTheJob = !s.brief && (b.event.type === "trip" || b.event.type === "retreat" || (!isCoreSeat(s.key) && !s.basedOn));

  return (
    <tr id={`role-${s.key}`} className={`border-t border-rule align-top ${off ? "opacity-60" : ""}`}>
      <td className="py-5 pr-6">
        <div className="flex flex-col">
          {canEdit ? (
            <input
              form="seats"
              name={`name-${s.key}`}
              className="display-md -mx-2 w-full rounded-lg border border-transparent bg-transparent px-2 py-1 text-xl text-ink outline-none transition-colors hover:border-rule focus:border-ink focus:bg-paper"
              defaultValue={s.name ?? ""}
              placeholder={d.name || "What this role is called"}
              maxLength={40}
              aria-label={`What you call the ${role} role`}
            />
          ) : (
            <span className="display-md px-2 py-1 text-xl">{role}</span>
          )}
          {/* The one line under the name, editable in place like the name itself. The box starts
              empty with Jollimo's line as its placeholder, so clearing it is how you hand the words
              back rather than having to remember what they were. */}
          {canEdit ? (
            <input
              form="seats"
              name={`short-${s.key}`}
              className="-mx-2 mt-1 w-full rounded-lg border border-transparent bg-transparent px-2 py-1 text-xs text-muted outline-none transition-colors hover:border-rule focus:border-ink focus:bg-paper focus:text-ink"
              defaultValue={s.short ?? ""}
              placeholder={seatShort(b.seats, s.key, b.event.type)}
              maxLength={60}
              aria-label={`The one line under ${role}`}
            />
          ) : (
            <span className="mt-1 text-xs text-muted">{seatShort(b.seats, s.key, b.event.type)}</span>
          )}
          {quietAboutTheJob ? null : (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs text-muted hover:text-ink">What the job is</summary>
              <p className="mt-2 max-w-md text-sm text-ink-soft">{seatJob(b.seats, s.key, b.event.type)}</p>
              <p className="mt-2 text-xs text-muted">{s.brief ? "In your committee's words." : "Jollimo's words for this role."}</p>
            </details>
          )}
          <Link href={`${base}/seats/${s.key}`} className="mt-2 text-xs text-muted underline underline-offset-4 hover:text-ink">
            Your role brief
          </Link>
          {/* The brief is read here and written there, so the way to write it is on the row rather
              than one page away with no signpost. */}
          {canEdit ? (
            <Link href={`${base}/seats/${s.key}?edit=1#brief`} className="mt-1 text-xs text-muted underline underline-offset-4 hover:text-ink">
              {s.brief ? "Change the brief" : "Write your own brief"}
            </Link>
          ) : null}
          {/* What a role of their own is really for. One of Jollimo's ten is its own job and has
              nothing to say here; a row called Daniel can be the money job, and then the money's
              jobs, brief and one line under the name are this row's, while the name stays theirs. */}
          {canEdit && !isCoreSeat(s.key) ? (
            <div className="mt-3 flex flex-col gap-1">
              <label className="text-xs text-muted" htmlFor={`based-${s.key}`}>Really the job of</label>
              <select
                id={`based-${s.key}`}
                form="seats"
                name={`based-${s.key}`}
                className="field text-sm"
                defaultValue={s.basedOn ?? ""}
                aria-label={`Which of Jollimo's jobs ${role} really is`}
              >
                <option value="">Nothing of Jollimo&apos;s: it is theirs</option>
                {SEAT_KEYS.map((k) => (
                  <option key={k} value={k}>{SEATS[k].name}</option>
                ))}
              </select>
            </div>
          ) : null}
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
                  <span className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                    {h.email ? <CopyJoinLink who={h.name} action={makeJoinLink.bind(null, id, h.id)} /> : null}
                    <form action={leaveSeat.bind(null, id, s.key, h.id)}>
                      <button className="btn btn-sm" type="submit" aria-label={`Take ${h.name} out of the ${role} role`}>
                        Remove
                      </button>
                    </form>
                    {/* The owner's own powers, handed to one person, for this event only. */}
                    <form action={setPersonAdmin}>
                      <input type="hidden" name="event" value={id} />
                      <input type="hidden" name="person" value={h.id} />
                      <input type="hidden" name="admin" value={h.admin ? "" : "on"} />
                      <Submit className="text-xs text-muted underline underline-offset-4" busy="Saving&hellip;">
                        {h.admin ? "Their own role only" : "Let them run it"}
                      </Submit>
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
              aria-label={`Is ${role} needed for this event?`}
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
        {/* A role that has become a person — the treasurer's seat is really Daniel — should not still
            be asking Jollimo's questions about floats and reports underneath his name. One press takes
            them all off, and every one of them waits under "not doing". */}
        {canEdit && mine.length > 0 ? (
          <details className="mt-3 text-xs">
            <summary className="cursor-pointer text-muted hover:text-ink">
              Leave out its {mine.length} job{mine.length === 1 ? "" : "s"}
            </summary>
            <form action={clearSeatJobs} className="mt-2 flex flex-col gap-2">
              <input type="hidden" name="event" value={id} />
              <input type="hidden" name="key" value={s.key} />
              <p className="text-muted">Everything Jollimo put on this role comes off the to-do list and out of the calendar. It waits under &ldquo;not doing&rdquo;, so any of it can be brought back.</p>
              <Submit className="btn btn-sm self-start" busy="Leaving them out&hellip;">Leave them out</Submit>
            </form>
          </details>
        ) : null}
        {/* Deleting a role is for the roles this committee simply does not have. Setting one to Not
            needed is the reversible way to say the same thing, so this asks twice and says plainly
            what goes with it. */}
        {/* scroll={false} keeps you on the row you pressed rather than throwing you to the top of the
            sheet, and the anchor does the same when the page is loaded fresh. Confirming does not
            navigate at all, so nothing moves at that point either. */}
        {canEdit ? (
          sure === s.key ? (
            <div className="mt-3 flex flex-col gap-2">
              <p className="text-xs text-late">
                Delete {role} from this event? Its open jobs go with it. Jobs already ticked off stay.{" "}
                {isCoreSeat(s.key) ? "You can put the role back from the bottom of this page." : "This role is yours, so there is nothing to put back."}
              </p>
              <span className="flex flex-wrap items-center gap-3">
                <form action={removeSeat}>
                  <input type="hidden" name="event" value={id} />
                  <input type="hidden" name="key" value={s.key} />
                  <Submit className="btn btn-sm" busy="Deleting&hellip;">Yes, delete it</Submit>
                </form>
                <Link href={`${base}/seats#role-${s.key}`} scroll={false} className="text-xs underline underline-offset-4">Keep it</Link>
              </span>
            </div>
          ) : (
            <Link
              href={`${base}/seats?sure=${s.key}#role-${s.key}`}
              scroll={false}
              className="mt-3 inline-block text-xs text-muted underline underline-offset-4 hover:text-ink"
            >
              Delete this role
            </Link>
          )
        ) : null}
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
        {movedHere.length > 0 ? (
          <span className="mt-1 block text-xs text-muted">
            {movedHere.length === 1 ? "One job moved here" : `${movedHere.length} jobs moved here`}: {movedHere.map((x) => x.title).join(", ")}
          </span>
        ) : null}
        {/* Special allocation, on the row of the role it is going to. Choosing a job gives it to this
            role there and then: the templates are a starting point, and this is where you argue with
            them. A moved job keeps its identity, so it can be handed back from the other row.

            The list itself only appears when somebody asks for this row's (see the link below), and
            it holds this event's own work rather than the whole catalogue. Every option used to be
            rendered on every row, which put half a megabyte of markup on a page for the sake of a
            job nobody had moved yet. The catalogue is a search away at the bottom of the sheet. */}
        {canEdit ? (
          giving ? (
            <div className="mt-3 flex flex-col gap-2">
              <AutoSaveForm action={allocateStep} className="flex flex-col gap-2">
                <input type="hidden" name="event" value={id} />
                <input type="hidden" name="seat" value={s.key} />
                <select name="step" className="field text-sm" defaultValue="" aria-label={`Give a job to ${seatLabel(b.seats, s.key)}`}>
                  <option value="">Give a job to this role&hellip;</option>
                  {shouldBeHere.length > 0 ? (
                    <optgroup label="Should be this role's, and is not">
                      {shouldBeHere.map((x) => (
                        <option key={x.id} value={`move|${x.id}`}>
                          {x.title} &middot; now on {seatLabel(b.seats, x.seatKey)}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                  {rest.length > 0 ? (
                    <optgroup label="Anything else on this event">
                      {rest.map((x) => (
                        <option key={x.id} value={`move|${x.id}`}>
                          {x.title} &middot; {seatLabel(b.seats, x.seatKey)} &middot; {dueLabel(x.dueDay, b.event.date)}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                </select>
                <span className="flex items-center gap-3">
                  <button className="btn btn-sm" type="submit">Give it</button>
                  <Link href={`${base}/seats#role-${s.key}`} scroll={false} className="text-xs underline underline-offset-4">Never mind</Link>
                </span>
              </AutoSaveForm>
            </div>
          ) : (
            <Link
              href={`${base}/seats?give=${s.key}#role-${s.key}`}
              scroll={false}
              className="mt-3 inline-block text-xs text-muted underline underline-offset-4 hover:text-ink"
            >
              Give a job to this role
            </Link>
          )
        ) : null}
      </td>
    </tr>
  );
}

export default async function Seats({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ find?: string; sure?: string; give?: string }> }) {
  const { id } = await params;
  const { find, sure, give } = await searchParams;
  const b = await loadEvent(id);
  const canEdit = !b.readOnly && b.isOwner;
  // Every job Jollimo knows, and which role each usually belongs to. Read once for the page: the list
  // is the same for every row, and building it ten times would be silly.
  const cat = catalogue(b.event.type, { ticketingOff: Boolean(b.event.ticketingOff) });
  const usualSeat = new Map(cat.mine.map((t) => [t.title, t.seat] as const));
  const term = (find ?? "").trim().toLowerCase();
  const found = term.length < 2 ? [] : cat.others.filter((t) => `${t.title} ${t.note}`.toLowerCase().includes(term)).slice(0, 12);
  const held = b.seats.filter((s) => s.mode === "in_house" && s.personIds.length > 0).length;
  const inPlay = b.seats.filter((s) => s.mode !== "off").length;
  // In play first, in the order the roles are written everywhere else, then the ones this event is
  // not using. A role the committee made up sits after Jollimo's ten.
  const rows = [...b.seats].sort(
    (x, y) => Number(x.mode === "off") - Number(y.mode === "off") || seatRank(x.key) - seatRank(y.key),
  );
  const unused = b.seats.length - inPlay;
  // The ten are Jollimo's. A committee can delete the ones it does not have, and this is what is
  // missing, so that putting one back is one press rather than a support request.
  const missing = SEAT_KEYS.filter((k) => !b.seats.some((s) => s.key === k));

  return (
    <div className="flex flex-col gap-8">
      <PageTitle eyebrow={committeeTitle(b.event)} title="Roles" />
      <Note lead={held === 0 ? "You are in every seat. Hand some over." : `You have handed over ${held} of ${inPlay}.`}>
        Every event starts with the same ten roles, whether it is a party for twelve or a fair for five hundred. Until you hand one over, you are sitting in it. That is fine for a small do.
        For anything bigger, {held === 0 ? "start handing them over" : `you have handed over ${held} of ${inPlay}`}. A role can have more than one person in it &mdash; two people on catering at a braai is normal.
        Rename any of them to what your committee calls it, set the ones this event does not need to Not needed, give a job to a different role with the dropdown on its row, or delete a role this committee simply does not have. Nothing here is fixed.
        If your committee thinks in people rather than jobs, add a role of your own at the bottom: it is blank on purpose, with no jobs of Jollimo&apos;s underneath it.
      </Note>

      {/* One form for the sheet, with the bar inside it so the bar can see the save in the air. The
          fields live in the table below and belong to it by its id, so they can be inside table
          cells, where a form element cannot go. */}
      {canEdit ? (
        <form id="seats" action={saveSeats.bind(null, id)}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <SaveBar />
            <Why label="Renaming a role">
              Type what your committee calls it and it changes everywhere the role is named: the to-do list, the budget, the running order, the day page, the briefs, and the invitation email.
              Leave the box empty to go back to Jollimo&apos;s name for it. Changes save together, so change as many rows as you like and press Save once.
            </Why>
          </div>
        </form>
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
              <RoleRow key={s.key} s={s} b={b} id={id} canEdit={canEdit} sure={sure ?? null} giving={give === s.key} usualSeat={usualSeat} />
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

      {/* The ten are functions. A committee that thinks in people — the treasurer's seat is really
          Daniel, and he does the tickets too — needs a role that is blank on purpose rather than one
          of Jollimo's jobs with somebody's name typed over the top. */}
      {canEdit ? (
        <details className="card flex flex-col gap-3">
          <summary className="cursor-pointer text-sm font-medium">Add a role of your own</summary>
          <p className="mt-3 text-sm text-muted">
            Jollimo&apos;s ten are jobs: chair, treasurer, programme. If your committee thinks in people instead &mdash; Daniel does the money and the tickets &mdash; make a role that is blank on purpose. It has a
            name, a line under it and a brief you write, and none of Jollimo&apos;s jobs underneath it. Give it jobs from its row whenever you want to.
            If it really is one of the ten &mdash; Daniel is the money, with a name on it &mdash; say so below and it gets that job&apos;s words and jobs as its starting point, under your name for it.
          </p>
          <form action={addSeat} className="mt-3 flex max-w-md flex-col gap-3">
            <input type="hidden" name="event" value={id} />
            <input name="name" className="field" placeholder="What you call them, or what they do" maxLength={40} required />
            <input name="short" className="field" placeholder="One line under it, if you want one" maxLength={60} />
            <select name="based" className="field" defaultValue="" aria-label="Which of Jollimo's jobs this role really is">
              <option value="">Nothing of Jollimo&apos;s: a role of their own</option>
              {SEAT_KEYS.map((k) => (
                <option key={k} value={k}>{SEATS[k].name}</option>
              ))}
            </select>
            <textarea name="brief" className="field min-h-[6rem]" placeholder="What this role is for, in your own words" maxLength={2000} />
            <Submit className="btn btn-sm btn-solid self-start" busy="Adding&hellip;">Add the role</Submit>
          </form>
        </details>
      ) : null}

      {/* The roles this event does not have, whether they were deleted or never used. */}
      {canEdit && missing.length > 0 ? (
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2 text-sm text-muted">
          <span className="eyebrow">Roles this event does not have</span>
          {missing.map((key) => (
            <span key={key} className="flex items-baseline gap-2">
              <span>{SEATS[key].name}</span>
              <form action={restoreSeat} className="inline">
                <input type="hidden" name="event" value={id} />
                <input type="hidden" name="key" value={key} />
                <button className="underline underline-offset-4" type="submit">put it back</button>
              </form>
            </span>
          ))}
        </div>
      ) : null}

      {/* The escape hatch. The templates cover most of it and this is the rest, so nobody has to
          start their event again because it is not like the others. */}
      {canEdit ? (
        <details className="card flex flex-col gap-3">
          <summary className="cursor-pointer text-sm font-medium">Looking for a job that is not on this sheet?</summary>
          <p className="mt-3 text-sm text-muted">
            The templates cover most of it, and this is all of it: every job Jollimo knows, from every kind of event. Search for one and give it to whoever should have it. If it is not here
            either, add it yourself on the to-do list and it is yours.
          </p>
          <form className="mt-3 flex flex-wrap gap-2">
            <input name="find" className="field" defaultValue={find ?? ""} placeholder="tickets, toilets, first aid, licences, parking&hellip;" aria-label="Search every job Jollimo knows" />
            <button className="btn btn-sm" type="submit">Search</button>
          </form>
          {term.length >= 2 ? (
            <div className="mt-3 rule-top">
              {found.length === 0 ? <p className="py-3 text-sm text-muted">Nothing by that name. Add it on the to-do list and it is yours.</p> : null}
              {found.map((t) => (
                <form key={t.title} action={allocateStep} className="flex flex-wrap items-baseline gap-x-3 gap-y-2 py-3 border-b border-rule text-sm">
                  <input type="hidden" name="event" value={id} />
                  <input type="hidden" name="step" value={`add|${t.title}`} />
                  <span className="min-w-[14rem] flex-1">
                    <span className="font-medium">{t.title}</span>
                    <span className="block text-xs text-muted">
                      {STAGE_LABEL[t.stage].name} &middot; usually {seatLabel(b.seats, t.seat)}
                    </span>
                  </span>
                  <select name="seat" className="field text-sm" aria-label={`Whose job ${t.title} should be`}>
                    {b.seats.filter((x) => x.mode !== "off").map((x) => (
                      <option key={x.key} value={x.key}>{seatLabel(b.seats, x.key)}</option>
                    ))}
                  </select>
                  <button className="btn btn-sm" type="submit">Add it</button>
                </form>
              ))}
            </div>
          ) : null}
        </details>
      ) : null}

      <Why label="What happens when I add someone">
        They get an email from Jollimo with the job in plain words and a link. They press it and they are in, with no password and nothing to set up. If the email does not arrive, or they
        would rather you sent it, press Copy join link beside their name and send it yourself by WeChat, WhatsApp or a text. A link works once, so press again for a fresh one.
      </Why>
    </div>
  );
}
