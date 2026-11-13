"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, HelpCircle, X } from "lucide-react";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { readableRpcError } from "@/lib/errors";
import { DATE_ANSWER_LABELS, type DateAnswer } from "@/lib/types";

// THREE ANSWERS PER DATE, AND A NAME SO THE ORGANISER KNOWS WHO ANSWERED.
//
// The voter id lives in this browser, which is what lets somebody change their mind without an account: the link is
// the invitation, the browser is the identity, and neither is a login.

interface Option {
  id: string;
  startsOn: string;
  endsOn: string;
  note: string | null;
  yes: number;
  maybe: number;
  no: number;
  mine: DateAnswer | null;
}

function dayLabel(value: string) {
  return new Date(`${value}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

export function DatePollForm({ slug, options }: { slug: string; options: Option[] }) {
  const [voter, setVoter] = useState("");
  const [name, setName] = useState("");
  const [answers, setAnswers] = useState<Record<string, DateAnswer>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const existing = window.localStorage.getItem(`jollimo:voter:${slug}`);
      const generated = existing ?? crypto.randomUUID();
      if (!existing) window.localStorage.setItem(`jollimo:voter:${slug}`, generated);
      setVoter(generated);
      setName(window.localStorage.getItem(`jollimo:voter:${slug}:name`) ?? "");
      const mine: Record<string, DateAnswer> = {};
      for (const option of options) if (option.mine) mine[option.id] = option.mine;
      setAnswers(mine);
    } catch {
      setVoter(crypto.randomUUID());
    }
    setReady(true);
  }, [slug, options]);

  const best = useMemo(() => {
    const scored = options.map((option) => ({ id: option.id, score: option.yes - option.no }));
    scored.sort((a, b) => b.score - a.score);
    return scored[0]?.id ?? null;
  }, [options]);

  async function vote(optionId: string, answer: DateAnswer) {
    setError("");
    if (!name.trim()) {
      setError("Add your name first, so the organiser knows who answered.");
      return;
    }
    setBusy(optionId);
    const supabase = getSupabaseBrowser();
    if (!supabase) {
      setBusy(null);
      setError("This page could not reach the poll. Try again in a moment.");
      return;
    }
    const { data, error: rpcError } = await supabase.rpc("date_vote", {
      p_slug: slug,
      p_option: optionId,
      p_voter: voter,
      p_name: name.trim(),
      p_answer: answer,
    });
    setBusy(null);
    if (rpcError) {
      setError(readableRpcError(rpcError, "Your answer could not be saved."));
      return;
    }
    if (!data) {
      setError("The poll has closed. Ask the organiser to reopen it.");
      return;
    }
    try {
      window.localStorage.setItem(`jollimo:voter:${slug}:name`, name.trim());
    } catch {
      /* storage may be unavailable; the answer is still saved */
    }
    setAnswers((previous) => ({ ...previous, [optionId]: answer }));
  }

  return (
    <section className="card">
      <label className="field" style={{ marginBottom: 4 }}>
        <span>Your name</span>
        <input
          className="input"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="So they know who answered"
          disabled={!ready}
        />
      </label>
      {error ? <div className="form-error" role="alert" style={{ marginTop: 10 }}>{error}</div> : null}

      <ul className="poll-list">
        {options.map((option) => {
          const mine = answers[option.id];
          const yes = option.yes + (mine === "yes" && !option.mine ? 1 : 0);
          const maybe = option.maybe + (mine === "maybe" && !option.mine ? 1 : 0);
          const no = option.no + (mine === "no" && !option.mine ? 1 : 0);
          return (
            <li key={option.id} className={`poll-option${best === option.id ? " is-best" : ""}`}>
              <div className="poll-when">
                <strong>{dayLabel(option.startsOn)}</strong>
                {option.endsOn && option.endsOn !== option.startsOn ? <span>to {dayLabel(option.endsOn)}</span> : null}
                {option.note ? <em>{option.note}</em> : null}
                {best === option.id && option.yes > 0 ? <span className="tag tag-gold">Most yeses</span> : null}
              </div>
              <div className="poll-tally" aria-label={`${yes} can, ${maybe} maybe, ${no} cannot`}>
                <span>{yes} yes</span>
                <span>{maybe} maybe</span>
                <span>{no} no</span>
              </div>
              <div className="poll-answers" role="group" aria-label={`Your answer for ${dayLabel(option.startsOn)}`}>
                {(["yes", "maybe", "no"] as DateAnswer[]).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={`btn btn-sm ${mine === value ? "btn-primary" : "btn-outline"}`}
                    aria-pressed={mine === value}
                    disabled={busy === option.id}
                    onClick={() => void vote(option.id, value)}
                  >
                    {value === "yes" ? <Check className="icon" /> : value === "maybe" ? <HelpCircle className="icon" /> : <X className="icon" />}
                    {DATE_ANSWER_LABELS[value]}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
