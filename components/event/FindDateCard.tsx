"use client";

import { useMemo, useState } from "react";
import { CalendarPlus, Link2, Trash2 } from "lucide-react";
import { getCapabilities, whoCan } from "@/lib/permissions";
import { useApp } from "@/lib/store";
import type { JollimoEvent } from "@/lib/types";
import { GuardedAction } from "./GuardedAction";
import { useToast } from "../ToastProvider";

// FINDING THE DATE.
//
// The first job of any group event is agreeing when it is, and it is done in a group chat that loses the answers. This
// card is the same conversation with a shape: add two or four candidate dates, send one link, and watch the yeses
// arrive. When one date is clearly ahead, "Use this date" settles the plan on it.
function dayLabel(value: string) {
  return new Date(`${value}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function FindDateCard({ event }: { event: JollimoEvent }) {
  const { state, currentProfile, createDateOption, deleteDateOption, setCollectingDates, applyDateOption } = useApp();
  const { notify } = useToast();
  const caps = getCapabilities(state, event.id, currentProfile.id);
  const canManage = caps.has("manage_people");

  const options = state.dateOptions.filter((option) => option.eventId === event.id);
  const votes = state.dateVotes;
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const tallied = useMemo(
    () =>
      options
        .map((option) => {
          const mine = votes.filter((vote) => vote.optionId === option.id);
          return {
            ...option,
            yes: mine.filter((vote) => vote.answer === "yes").length,
            maybe: mine.filter((vote) => vote.answer === "maybe").length,
            no: mine.filter((vote) => vote.answer === "no").length,
            answers: mine.length,
          };
        })
        .sort((a, b) => b.yes - a.yes || a.no - b.no),
    [options, votes],
  );

  const pollLink = typeof window !== "undefined" ? `${window.location.origin}/p/${event.slug}/dates` : `/p/${event.slug}/dates`;

  async function add() {
    if (!date) {
      notify("Pick a date for this option.", "error");
      return;
    }
    setBusy(true);
    const result = await createDateOption(event.id, date, date, note);
    setBusy(false);
    if (!result.ok) {
      notify(result.error, "error");
      return;
    }
    setDate("");
    setNote("");
    notify("Date added. Send the link and the answers come in.");
  }

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <p className="micro">Finding the date</p>
          <h2>
            {tallied.length
              ? `${tallied.length} ${tallied.length === 1 ? "date" : "dates"} · best has ${tallied[0].yes} yes${tallied[0].yes === 1 ? "" : "es"}`
              : "No dates suggested yet."}
          </h2>
        </div>
        <GuardedAction
          allowed={canManage}
          why={`Only ${whoCan(state, event.id, "manage_people")} can run the date poll.`}
          onClick={async () => {
            const result = await setCollectingDates(event.id, !event.collectingDates);
            if (!result.ok) notify(result.error, "error");
            else notify(event.collectingDates ? "Poll closed. The answers are kept." : "Poll open — send the link.");
          }}
          className="btn btn-outline btn-sm"
        >
          <Link2 className="icon" /> {event.collectingDates ? "Close the poll" : "Open the poll"}
        </GuardedAction>
      </div>

      <p className="form-hint" style={{ marginTop: 0 }}>
        {event.collectingDates
          ? "The poll is open: anybody with the link can say which dates they can do. No account needed."
          : "Open the poll, send one link, and stop counting yeses in a group chat."}
      </p>

      {event.collectingDates ? (
        <div className="find-date-link">
          <input className="input" readOnly value={pollLink} aria-label="Date poll link" onFocus={(e) => e.currentTarget.select()} />
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(pollLink);
                notify("Poll link copied.");
              } catch {
                notify("Your browser would not let the clipboard be written.", "error");
              }
            }}
          >
            Copy link
          </button>
        </div>
      ) : null}

      {tallied.length ? (
        <ul className="find-date-list">
          {tallied.map((option) => (
            <li key={option.id}>
              <div className="find-date-when">
                <strong>{dayLabel(option.startsOn)}</strong>
                {option.note ? <span>{option.note}</span> : null}
              </div>
              <div className="poll-tally" aria-label={`${option.yes} yes, ${option.maybe} maybe, ${option.no} no`}>
                <span>{option.yes} yes</span>
                <span>{option.maybe} maybe</span>
                <span>{option.no} no</span>
              </div>
              <div className="find-date-actions">
                <GuardedAction
                  allowed={caps.has("edit_event")}
                  why={`Only ${whoCan(state, event.id, "edit_event")} can set the plan's dates.`}
                  onClick={async () => {
                    const result = await applyDateOption(event.id, option.startsOn, option.endsOn);
                    if (!result.ok) notify(result.error, "error");
                    else notify(`The plan is now on ${dayLabel(option.startsOn)}.`);
                  }}
                  className="btn btn-ghost btn-sm"
                >
                  Use this date
                </GuardedAction>
                {canManage ? (
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm"
                    aria-label={`Remove ${dayLabel(option.startsOn)}`}
                    onClick={async () => {
                      const result = await deleteDateOption(option.id);
                      if (!result.ok) notify(result.error, "error");
                    }}
                  >
                    <Trash2 className="icon" />
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {canManage ? (
        <div className="find-date-add">
          <label className="field">
            <span>Another date</span>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">
            <span>Note</span>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional — e.g. the Saturday" />
          </label>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void add()} disabled={busy} style={{ alignSelf: "end" }}>
            <CalendarPlus className="icon" /> Add date
          </button>
        </div>
      ) : null}
    </section>
  );
}
