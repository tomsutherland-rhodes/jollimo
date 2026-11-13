"use client";

import { useState } from "react";
import { Check, HelpCircle, X } from "lucide-react";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { readableRpcError } from "@/lib/errors";

// ONE QUESTION, THREE ANSWERS.
//
// The whole point of an RSVP link is that it takes ten seconds. So: three buttons, a number of heads, and a line for
// "cannot eat". No fields to fill that nobody asked for, and no account.
export function RsvpForm({
  token,
  name,
  status,
  partySize,
  dietary,
}: {
  token: string;
  name: string;
  status: "invited" | "confirmed" | "declined" | "maybe";
  partySize: number;
  dietary: string;
}) {
  const [answer, setAnswer] = useState<"confirmed" | "declined" | "maybe">(
    status === "confirmed" || status === "declined" || status === "maybe" ? status : "confirmed",
  );
  const [heads, setHeads] = useState(partySize || 1);
  const [notes, setNotes] = useState(dietary);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(status !== "invited");

  async function send(next: "confirmed" | "declined" | "maybe") {
    setError("");
    setBusy(true);
    const supabase = getSupabaseBrowser();
    if (!supabase) {
      setBusy(false);
      setError("This page could not reach the plan. Try again in a moment.");
      return;
    }
    const { data, error: rpcError } = await supabase.rpc("guest_rsvp", {
      p_token: token,
      p_status: next,
      p_party: heads,
      p_dietary: notes,
    });
    setBusy(false);
    if (rpcError) {
      setError(readableRpcError(rpcError, "Your answer could not be saved."));
      return;
    }
    if (!data) {
      setError("This invitation is no longer active. Ask for a new link.");
      return;
    }
    setAnswer(next);
    setSaved(true);
  }

  return (
    <section className="card rsvp-card">
      <p className="micro">Your answer</p>
      <h2>{name}</h2>

      {error ? <div className="form-error" role="alert">{error}</div> : null}

      <div className="rsvp-choices" role="group" aria-label="Are you coming?">
        <button
          type="button"
          className={`btn ${answer === "confirmed" ? "btn-primary" : "btn-outline"}`}
          aria-pressed={answer === "confirmed"}
          onClick={() => void send("confirmed")}
          disabled={busy}
        >
          <Check className="icon" /> I’m coming
        </button>
        <button
          type="button"
          className={`btn ${answer === "maybe" ? "btn-primary" : "btn-outline"}`}
          aria-pressed={answer === "maybe"}
          onClick={() => void send("maybe")}
          disabled={busy}
        >
          <HelpCircle className="icon" /> Maybe
        </button>
        <button
          type="button"
          className={`btn ${answer === "declined" ? "btn-primary" : "btn-outline"}`}
          aria-pressed={answer === "declined"}
          onClick={() => void send("declined")}
          disabled={busy}
        >
          <X className="icon" /> Can’t make it
        </button>
      </div>

      <div className="form-grid" style={{ marginTop: 16 }}>
        <label className="field">
          <span>How many of you</span>
          <input
            className="input"
            type="number"
            min={1}
            max={50}
            value={heads}
            onChange={(event) => setHeads(Math.max(1, Math.min(50, Number(event.target.value) || 1)))}
          />
        </label>
        <label className="field">
          <span>Anything you cannot eat</span>
          <input
            className="input"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Optional, but it helps"
          />
        </label>
      </div>

      <p className="form-hint" style={{ marginTop: 10 }}>
        {saved
          ? "Your answer is saved. Change it whenever you like — this link is yours."
          : "Pick one of the three and it is saved. No account needed."}
      </p>
    </section>
  );
}
