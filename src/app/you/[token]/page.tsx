import type { Metadata } from "next";
import "@/components/planner/planner.css";
import { getStore } from "@/lib/store";
import { toPlannerEvent } from "@/lib/events";
import { computeBudget } from "@/lib/planner/budget";
import { storedPlan, tripFor } from "@/lib/planner/fromEvent";
import { readPressToken } from "@/lib/planner/press";
import { isPlaceholderName } from "@/lib/planner/names";
import { rolesHeldBy } from "@/lib/planner/roles";
import { rosterFor, scopeFor } from "@/lib/planner/sets";
import { scopedIds } from "@/lib/planner/money";
import { blockSlot, rowName } from "@/lib/planner/blocks";
import type { ParticipantSet, TripDay, TripItem } from "@/lib/planner/types";
import { answerBlock } from "./actions";
import { plural } from "@/lib/planner/summary";

// Whoever this link is for, and the one question it asks them.
//
// This page is deliberately OUTSIDE the app: no session, no tabs, no plan to browse, no money beyond
// the person's own figure. It exists because "who's in" has to be served by the person, and the people
// coming are not going to make an account to answer a question about a holiday. The token in the
// address is the whole of the authorisation — see press.ts for what it does and does not grant.
//
// ?as=proxy is the same page answering on somebody's behalf: the person hands that link to whoever they
// like, and every answer given through it is recorded as a proxy's, so the plan can hold "Sage is out"
// and "Sage's answer came from somebody else" as two different facts.

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string }>; searchParams: Promise<{ as?: string; err?: string }> };

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const identity = readPressToken(token);
  if (!identity) return { title: "This link is not ours" };

  const store = await getStore();
  const row = await store.findOne("events", { id: identity.eventId });
  return { title: row ? `Your answers · ${toPlannerEvent(row).name}` : "Your answers" };
}

const ERRORS: Record<string, string> = {
  moved:
    "The plan was rearranged while this page was open, so nothing was recorded — the thing you answered about is not where it was. Look again and press once more.",
  "no-block": "That is not on the plan any more, so nothing was recorded.",
};

export default async function YouPage({ params, searchParams }: Params) {
  const { token } = await params;
  const { as, err } = await searchParams;
  const identity = readPressToken(token);

  const frame = (body: React.ReactNode) => (
    <div className="pl-wrap" style={{ maxWidth: "46rem", paddingTop: "2.6rem", paddingBottom: "5rem" }}>{body}</div>
  );

  if (!identity) {
    return frame(
      <>
        <h1 className="display text-4xl mb-3">This link is not ours</h1>
        <p className="text-ink-soft">
          It may have been cut short by whatever it was sent through, or it may belong to an older
          version of the plan. Ask whoever sent it to send it again.
        </p>
      </>,
    );
  }

  const store = await getStore();
  const row = await store.findOne("events", { id: identity.eventId });
  if (!row) {
    return frame(
      <>
        <h1 className="display text-4xl mb-3">This trip has gone</h1>
        <p className="text-ink-soft">The event this link was for is not here any more.</p>
      </>,
    );
  }

  const event = toPlannerEvent(row);
  const pack = storedPlan(event);
  // THE ROSTER, NOT THE STORED ARRAY — the same lookup the People page makes when it mints the link.
  // A plan written before participants existed keeps its people in friends/you, and rosterFor() is what
  // turns those into the ids the links are signed for; reading `pack.participants` meant every link on
  // an older event opened on "You are not on this trip", because the page was looking in a list that
  // had never been written.
  const person = rosterFor(pack).find((p) => p.id === identity.participantId);
  if (!person) {
    return frame(
      <>
        <h1 className="display text-4xl mb-3">You are not on this trip</h1>
        <p className="text-ink-soft">
          This link was for somebody on the trip, and the list has changed since it was made. Ask
          whoever sent it to add you again.
        </p>
      </>,
    );
  }

  const trip = tripFor(event);
  const scope = scopeFor(pack);
  const budget = computeBudget(trip);
  const byProxy = as === "proxy";
  const proxyHref = `/you/${token}?as=proxy`;
  const mine = budget.byParticipant[person.id] ?? 0;

  /** One press of one answer. A form each, so a single press does one thing and works with no script. */
  const Press = ({
    day,
    where,
    index,
    id,
    label,
    answer,
  }: {
    day: number;
    where: "item" | "lodging";
    index: number;
    id: string;
    label: string;
    answer: "in" | "out";
  }) => (
    <form action={answerBlock} style={{ display: "inline" }}>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="by" value={byProxy ? "proxy" : "self"} />
      <input type="hidden" name="day" value={day} />
      <input type="hidden" name="where" value={where} />
      <input type="hidden" name="index" value={index} />
      <input type="hidden" name="block" value={id} />
      <input type="hidden" name="answer" value={answer} />
      <button
        className={`btn btn-sm${answer === "in" ? " btn-accent" : ""}`}
        type="submit"
        style={{ minHeight: 40 }}
        aria-label={`${answer === "in" ? "I am in on" : "I am out of"} ${label}`}
      >
        {answer === "in" ? "I'm in" : "I'm out"}
      </button>
    </form>
  );

  /** One thing on the plan, as it looks to this one person. */
  const Line = ({
    day,
    where,
    index,
    item,
    lodging,
  }: {
    day: number;
    where: "item" | "lodging";
    index: number;
    item?: TripItem;
    lodging?: TripDay["lodging"];
  }) => {
    const answers = (item ?? lodging)?.answers;
    const theirAnswer = answers?.[person.id];
    const label = item?.label ?? `Sleeping at ${lodging?.place ?? "somewhere"}`;
    const proposed = scopedIds(scope, (item ?? lodging)?.participants);
    const cost = Number(item?.cost ?? lodging?.cost) || 0;
    // Only items carry an id; a room is addressed by its day. See withAnswer().
    const id = item?.id ?? "";
    const when = item ? item.time || rowName(blockSlot(item)) : "Sleep";
    const others = Object.entries(answers ?? {}).filter(([who]) => who !== person.id);

    return (
      <li
        className="flex flex-wrap items-baseline gap-3"
        style={{ padding: "0.55rem 0", borderTop: "1px solid var(--color-rule)" }}
      >
        <span className="text-sm text-muted" style={{ minWidth: "3.6rem" }}>
          {when}
        </span>
        <span style={{ fontWeight: 650 }}>{label}</span>
        {cost ? <span className="text-sm text-muted">{trip.money(cost)}</span> : null}
        {others.length ? (
          <span className="text-sm text-muted">
            {others.length} {others.length === 1 ? "other has" : "others have"} answered
          </span>
        ) : null}

        <span className="ml-auto flex gap-2 items-center">
          {theirAnswer ? (
            <>
              <span className="text-sm" style={{ fontWeight: 650 }}>
                You&apos;re {theirAnswer.in ? "in" : "out"}
                {theirAnswer.by === "proxy" ? ", answered for you" : ""}
              </span>
              <Press
                day={day}
                where={where}
                index={index}
                id={id}
                label={label}
                answer={theirAnswer.in ? "out" : "in"}
              />
            </>
          ) : proposed.includes(person.id) ? (
            <>
              <Press day={day} where={where} index={index} id={id} label={label} answer="in" />
              <Press day={day} where={where} index={index} id={id} label={label} answer="out" />
            </>
          ) : (
            // Not theirs to answer — but the model runs both ways, so somebody can put themselves IN
            // on something nobody proposed them for. The organiser sees it rather than it happening
            // silently to the money.
            <Press day={day} where={where} index={index} id={id} label={label} answer="in" />
          )}
        </span>
      </li>
    );
  };

  // Everything on the trip, split three ways: theirs to answer, theirs already answered, and the rest.
  const days = (pack.days ?? []).map((day, index) => ({ day, index }));
  const onIt = (set: ParticipantSet | undefined) => scopedIds(scope, set).includes(person.id);
  const theirs = days.flatMap(({ day, index }) => [
    ...(day.items ?? [])
      .map((item, j) => ({ index, j, where: "item" as const, item, lodging: undefined, day }))
      .filter(({ item }) => onIt(item.participants)),
    ...(day.lodging && onIt(day.lodging.participants)
      ? [{ index, j: 0, where: "lodging" as const, item: undefined, lodging: day.lodging, day }]
      : []),
  ]);
  const waiting = theirs.filter(({ item, lodging }) => !(item ?? lodging)?.answers?.[person.id]);
  const answered = theirs.filter(({ item, lodging }) => (item ?? lodging)?.answers?.[person.id]);
  const elsewhere = days.flatMap(({ day, index }) =>
    (day.items ?? [])
      .map((item, j) => ({ index, j, item }))
      .filter(({ item }) => !onIt(item.participants)),
  );
  // What the plan says this person is looking after — a different question from what they are in on.
  const lookingAfter = days.flatMap(({ day, index }) =>
    (day.items ?? []).map((item, j) => ({ item, j, index, day })).filter(({ item }) => item.owner === person.id),
  );
  // And the areas they are on: one person, one area, for the whole event. A role nobody knows they
  // have is not a role, so this is the first thing the page says after their own number — above what
  // they are looking after, because an area is bigger than a block and they were told neither.
  const onWhat = rolesHeldBy(pack, person.id);

  return frame(
    <>
      <p className="eyebrow text-accent">{event.name}</p>
      <h1 className="display text-4xl mb-3">{byProxy ? `Answering for ${person.name}` : `Hello ${person.name}`}</h1>

      {/* THE ONE PLACE A PLACEHOLDER NAME LEAVES THE BUILDING. Inside the app "You" is whoever is
          reading; on a link that was handed to somebody else it means the link is theirs, not this
          reader's. Sending the host's own link to a guest is a thing that happens — the People page
          offers one link per person and they all look alike — and the guest is the one who finds out. */}
      {isPlaceholderName(person.name) ? (
        <p className="text-sm text-late mb-3" style={{ maxWidth: "36rem" }}>
          This link answers for <strong>{person.name}</strong>. If that is not your name, it is somebody
          else&apos;s link — ask whoever sent it for the one with your own name on it.
        </p>
      ) : null}
      <p className="text-lg text-ink-soft mb-2" style={{ maxWidth: "36rem" }}>
        {byProxy ? (
          <>
            This link is {person.name}&apos;s. Anything pressed here is recorded against {person.name},
            and the plan will say that somebody else answered — which is the point of being handed it
            rather than borrowing their account.
          </>
        ) : (
          <>
            You are on <strong>{event.name}</strong>, {plural(trip.totalDays, "day")} from{" "}
            {trip.fmt(trip.startDate, "long")}. Everything shared is divided between the people on it,
            so what you are in on decides what you pay.
          </>
        )}
      </p>

      <p className="mb-6">
        <strong data-figure="mine" style={{ fontSize: "1.3rem" }}>{trip.money(mine)}</strong>{" "}
        <span className="text-muted">
          is what you are in for so far
          {waiting.length ? `, with ${waiting.length} still to answer` : ""}.
        </span>
      </p>

      {err && ERRORS[err] ? (
        <p className="card mb-6" style={{ borderColor: "var(--color-accent)" }}>
          {ERRORS[err]}
        </p>
      ) : null}

      {/* WHAT THEY ARE ON. A role nobody knows they have is not a role: the person it names is told,
          on the page they were already sent, before anything else is asked of them. Read-only like
          the rest of this half of the page — who is answerable for an area is the organiser's call,
          and handing it back is a conversation rather than a button. */}
      {onWhat.length ? (
        <p className="card mb-6" data-on-what style={{ borderColor: "var(--color-accent)" }}>
          <strong>
            {onWhat.length === 1 ? `You're on ${onWhat[0]}` : `You're on ${onWhat.slice(0, -1).join(", ")} and ${onWhat[onWhat.length - 1]}`}
          </strong>
          <span className="text-muted">
            {" "}
            — {onWhat.length === 1 ? "that is your area" : "those are your areas"} for {event.name}, so
            it is you people ask. Nothing else changes: what you are in for is below, and being on an
            area moves no figure.
          </span>
        </p>
      ) : null}

      {/* The other thing this page is for: what this person has taken on. Being in on something and
          being the one who sorts it out are different jobs, and the plan keeps both — so the person
          doing the sorting is told, on the page they were already sent. Read-only: who looks after what
          is the organiser's call, and handing it back is a conversation rather than a button. */}
      {lookingAfter.length ? (
        <section className="card mb-6" id="looking-after">
          <h2 className="display-md text-2xl mb-2">
            You&apos;re looking after {lookingAfter.length === 1 ? "one thing" : `${lookingAfter.length} things`}
          </h2>
          <p className="text-ink-soft mb-2" style={{ maxWidth: "36rem" }}>
            These are yours to sort out — booking it, bringing it, or chasing it. Everybody else is
            still in on them, and this changes nobody&apos;s money.
          </p>
          <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
            {lookingAfter.map(({ item, j, index, day }) => (
              <li
                key={`${index}-${j}`}
                className="flex flex-wrap items-baseline gap-3"
                style={{ padding: "0.5rem 0", borderTop: "1px solid var(--color-rule)" }}
              >
                <span className="text-sm text-muted" style={{ minWidth: "3.6rem" }}>
                  {item.time || rowName(blockSlot(item))}
                </span>
                <span style={{ fontWeight: 650 }}>{item.label}</span>
                <span className="text-sm text-muted">
                  Day {index + 1} · {day.title}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* What is theirs to answer. This is the ask the page exists for. */}
      <section className="mb-6">
        <h2 className="display-md text-2xl mb-1">
          {waiting.length ? `${waiting.length} things to answer` : "Nothing waiting on you"}
        </h2>
        <p className="text-muted mb-4" style={{ maxWidth: "36rem" }}>
          {waiting.length
            ? "These are the things the plan has you down for. Saying out takes you off it, and the money follows."
            : "You have answered everything the plan has you down for. Anything you want to change is below."}
        </p>

        {days.map(({ day, index }) => {
          const rows = waiting.filter((t) => t.index === index);
          if (!rows.length) return null;

          return (
            <div className="card mb-3" key={index} id={`day-${index + 1}`}>
              <div className="pl-card-head">
                <h3 style={{ margin: 0, fontSize: "1.05rem" }}>
                  Day {index + 1} · {day.title}
                </h3>
                <span className="pl-badge">{trip.fmt(trip.dateForDay(index + 1), "medium")}</span>
              </div>
              <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
                {rows.map(({ item, j, where, lodging }) => (
                  <Line
                    key={`${where}-${j}`}
                    day={index}
                    where={where}
                    index={j}
                    item={item}
                    lodging={lodging}
                  />
                ))}
              </ul>
            </div>
          );
        })}

        {answered.length ? (
          <details className="pl-change">
            <summary>What you have already answered ({answered.length})</summary>
            <ul style={{ margin: "0.8rem 0 0", padding: 0, listStyle: "none" }}>
              {answered.map(({ item, j, where, index, lodging }) => (
                <Line key={`${where}-${index}-${j}`} day={index} where={where} index={j} item={item} lodging={lodging} />
              ))}
            </ul>
          </details>
        ) : null}
      </section>

      {/* The rest of the trip, so somebody can put themselves IN as well as out. */}
      {elsewhere.length ? (
        <details className="pl-change mb-6">
          <summary>{elsewhere.length} things on the trip you are not on — say if you want in</summary>
          <ul style={{ margin: "0.8rem 0 0", padding: 0, listStyle: "none" }}>
            {elsewhere.map(({ item, j, index }) => (
              <Line key={`${index}-${j}`} day={index} where="item" index={j} item={item} />
            ))}
          </ul>
        </details>
      ) : null}

      {/* Handing it over. The link IS the proxy: it answers, and it opens nothing else. */}
      <section className="card">
        <h2 className="display-md text-2xl mb-2">If you would rather somebody else answered</h2>
        <p className="text-ink-soft mb-3" style={{ maxWidth: "36rem" }}>
          Send them this link and they can answer for you. Every answer they give is marked as theirs,
          and it answers only: it cannot open the plan, read anybody else&apos;s money, or change
          anything else.
        </p>
        <p className="text-sm" style={{ wordBreak: "break-all" }}>
          <code>{proxyHref}</code>
        </p>
      </section>
    </>,
  );
}

