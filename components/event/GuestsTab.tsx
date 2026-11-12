"use client";

import { useState } from "react";
import { Plus, Trash2, UserRound } from "lucide-react";
import { useApp } from "@/lib/store";
import type { GuestStatus, JollimoEvent } from "@/lib/types";
import { GUEST_LABELS } from "@/lib/types";
import { getCapabilities, whoCan } from "@/lib/permissions";
import { useToast } from "../ToastProvider";

// THE GUEST LIST.
//
// A dinner for thirty, a fair for forty, a meetup for twenty: the people the event is for had nowhere to live. The
// only people model was organisers, capped at ten — which is the right cap for people who get access to the plan
// and the wrong shape entirely for people who are coming to it.
//
// A guest is a line: a name, how many heads, what they cannot eat, and whether they are coming. No account, no
// email needed, no cap.

const STATUS_ORDER: GuestStatus[] = ["confirmed", "invited", "maybe", "declined"];

export function GuestsTab({ event }: { event: JollimoEvent }) {
  const { state, currentProfile, createGuest, updateGuest, deleteGuest } = useApp();
  const { notify } = useToast();
  const caps = getCapabilities(state, event.id, currentProfile.id);
  const canManage = caps.has("manage_people");

  const guests = state.guests.filter((guest) => guest.eventId === event.id);
  const heads = guests.reduce((total, guest) => total + (guest.status === "declined" ? 0 : guest.partySize), 0);
  const coming = guests.filter((guest) => guest.status === "confirmed");
  const maybe = guests.filter((guest) => guest.status === "maybe");
  const declined = guests.filter((guest) => guest.status === "declined");
  const invited = guests.filter((guest) => guest.status === "invited");

  const [name, setName] = useState("");
  const [partySize, setPartySize] = useState(1);
  const [dietary, setDietary] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function add(formEvent: React.FormEvent) {
    formEvent.preventDefault();
    setError("");
    if (!name.trim()) {
      setError("A name is the least a guest needs.");
      return;
    }
    setBusy(true);
    const result = await createGuest(event.id, {
      name,
      status: "invited",
      partySize,
      dietary,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setName("");
    setPartySize(1);
    setDietary("");
    notify(`${name.trim()} added.`);
  }

  return (
    <div className="stack">
      <section className="card">
        <div className="card-head">
          <div>
            <p className="micro">Guests</p>
            <h2>{guests.length ? `${heads} ${heads === 1 ? "person" : "people"}${coming.length ? `, ${coming.reduce((n, g) => n + g.partySize, 0)} coming` : ""}.` : "No guest list yet."}</h2>
          </div>
          <div className="guest-tally">
            <span className="tag tag-gold">{coming.reduce((n, g) => n + g.partySize, 0)} coming</span>
            <span className="tag">{invited.reduce((n, g) => n + g.partySize, 0)} invited</span>
            {maybe.length ? <span className="tag">{maybe.reduce((n, g) => n + g.partySize, 0)} maybe</span> : null}
            {declined.length ? <span className="tag">{declined.reduce((n, g) => n + g.partySize, 0)} can’t</span> : null}
          </div>
        </div>
        <p className="form-hint" style={{ marginTop: 0 }}>
          Guests never sign in and never see the plan — this is the list the organisers keep. It has no cap; the ten
          organiser limit is about access, not about people coming.
        </p>

        {canManage ? (
          <form className="guest-add" onSubmit={add}>
            {error ? <div className="form-error" role="alert">{error}</div> : null}
            <div className="guest-add-row">
              <label className="field" style={{ flex: "2 1 220px" }}>
                <span>Name</span>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Aunt Rosemary" />
              </label>
              <label className="field" style={{ flex: "0 0 110px" }}>
                <span>Heads</span>
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={50}
                  value={partySize}
                  onChange={(e) => setPartySize(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                />
              </label>
              <label className="field" style={{ flex: "2 1 200px" }}>
                <span>Anything they cannot eat</span>
                <input className="input" value={dietary} onChange={(e) => setDietary(e.target.value)} placeholder="Optional" />
              </label>
              <button type="submit" className="btn btn-primary" disabled={busy} style={{ alignSelf: "end" }}>
                <Plus className="icon" /> {busy ? "Adding…" : "Add guest"}
              </button>
            </div>
          </form>
        ) : (
          /* Never invite an action the viewer cannot take. This was the worst screen in the product: "Who is coming?
             Nobody yet. Add the first name" with no form and no reason — which reads as broken, not restricted. */
          <p className="form-hint" style={{ marginTop: 4 }}>
            Only {whoCan(state, event.id, "manage_people")} can change the guest list. You can still read it.
          </p>
        )}

        {guests.length === 0 ? (
          <p className="form-hint" style={{ marginTop: 14 }}>
            Nobody is on the list yet. Guests are added here as they are invited or as they answer; the count sorts
            itself out.
          </p>
        ) : (
          <ul className="guest-list">
            {[...guests]
              .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.name.localeCompare(b.name))
              .map((guest) => (
                <li key={guest.id} className={`guest-row is-${guest.status}`}>
                  <span className="guest-name">
                    <UserRound className="icon" />
                    <span>
                      <strong>{guest.name}</strong>
                      <em>
                        {guest.partySize} {guest.partySize === 1 ? "head" : "heads"}
                        {guest.dietary ? ` · ${guest.dietary}` : ""}
                        {guest.notes ? ` · ${guest.notes}` : ""}
                      </em>
                    </span>
                  </span>
                  <span className="guest-status">
                    {(["confirmed", "maybe", "declined"] as GuestStatus[]).map((option) => (
                      <button
                        key={option}
                        type="button"
                        className={`btn btn-ghost btn-sm${guest.status === option ? " is-on" : ""}`}
                        disabled={!canManage}
                        aria-pressed={guest.status === option}
                        onClick={async () => {
                          const result = await updateGuest(guest.id, { status: option });
                          if (!result.ok) notify(result.error, "error");
                        }}
                      >
                        {GUEST_LABELS[option]}
                      </button>
                    ))}
                    {/* The RSVP link is the whole point of a guest row: send it, and the answer comes back by itself. */}
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={!canManage}
                      onClick={async () => {
                        const link = `${window.location.origin}/r/${guest.token}`;
                        try {
                          await navigator.clipboard.writeText(link);
                          notify(`RSVP link for ${guest.name} copied.`);
                        } catch {
                          notify("Your browser would not let the clipboard be written.", "error");
                        }
                      }}
                      aria-label={`Copy the RSVP link for ${guest.name}`}
                    >
                      RSVP link
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      aria-label={`Remove ${guest.name}`}
                      disabled={!canManage}
                      onClick={async () => {
                        const result = await deleteGuest(guest.id);
                        if (!result.ok) notify(result.error, "error");
                      }}
                    >
                      <Trash2 className="icon" />
                    </button>
                  </span>
                </li>
              ))}
          </ul>
        )}
      </section>
    </div>
  );
}
