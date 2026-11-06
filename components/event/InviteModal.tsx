"use client";

import { useEffect, useMemo, useState } from "react";
import { Mail, UserPlus } from "lucide-react";
import { getEventMembers, getRoles } from "@/lib/permissions";
import { useApp } from "@/lib/store";
import { Modal } from "../Modal";
import { useToast } from "../ToastProvider";

export function InviteModal({ open, onClose, eventId }: { open: boolean; onClose: () => void; eventId: string }) {
  const { state, addMember, mode } = useApp();
  const { notify } = useToast();
  const roles = useMemo(() => getRoles(state, eventId).filter((role) => !role.isOwner), [state, eventId]);
  const members = getEventMembers(state, eventId);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [roleId, setRoleId] = useState(roles[0]?.id ?? "");
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName("");
    setEmail("");
    setRoleId(roles[0]?.id ?? "");
    setError("");
    setLink("");
    setCopied(false);
  }, [open, roles]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    // Say what is missing before the request goes anywhere. An empty email field used to travel all the way to the
    // route and come back as "Event, email and role are required" — or as nothing at all, which reads as a dead
    // button.
    if (!email.trim()) {
      setError("Add their email address — that is where the invitation goes.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("That does not look like an email address. It needs an @ and a dot.");
      return;
    }
    if (!roleId) {
      setError("Choose a role for them. If none is listed, add one from People & roles first.");
      return;
    }
    // A thrown failure here used to be invisible: the dialog stayed open, said nothing, and the person pressed the
    // button again. Every outcome now says what happened, including the half-success where the invitation exists
    // but the mail did not go.
    let result;
    try {
      result = await addMember(eventId, { name, email, roleId });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Something went wrong while inviting them.");
      return;
    }
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (!result.invited && result.link) {
      // The invitation exists; the postman did not deliver. Keep the dialog open and hand over the link —
      // closing here would leave the person with a toast and no way to act on it.
      setLink(result.link);
      return;
    }
    notify(result.message || (result.invited ? "Invitation sent." : "Organiser added."), result.invited ? "default" : "error");
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title="Invite an organiser" description="Give them one clear role. You can add more roles later.">
      {link ? (
        <div className="form-stack">
          {/* The invitation is made; the email did not go. The link is the invitation, so hand it over rather
              than pretending the attempt failed. */}
          <p className="micro">Invitation ready</p>
          <h3 style={{ margin: "2px 0 4px" }}>Send them this link</h3>
          <p className="form-hint">
            The email could not be sent, but the invitation is live. Copy the link and send it however you like —
            it expires in seven days and works once.
          </p>
          <label className="field">
            <span>Invitation link</span>
            <input className="input" value={link} readOnly onFocus={(e) => e.currentTarget.select()} />
          </label>
          <div className="form-actions">
            <button
              type="button"
              className="btn btn-outline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link);
                  setCopied(true);
                } catch {
                  setError("Your browser would not let the clipboard be written — select the link and copy it.");
                }
              }}
            >
              {copied ? "Copied" : "Copy link"}
            </button>
            <button type="button" className="btn btn-primary" onClick={onClose}>Done</button>
          </div>
        </div>
      ) : (
      <form className="form-stack" onSubmit={submit}>
        {error ? <div className="form-error" role="alert">{error}</div> : null}
        <div className="form-grid">
          <label className="field">
            <span>Name <em>required</em></span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sam Patel" autoFocus />
          </label>
          <label className="field">
            <span>Email <em>required</em></span>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="sam@example.com" />
          </label>
        </div>
        <label className="field">
          <span>Role</span>
          <select className="select" value={roleId} onChange={(e) => setRoleId(e.target.value)}>
            {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
          </select>
        </label>
        <div className="form-hint" style={{ display: "flex", gap: 7, alignItems: "flex-start" }}>
          <Mail className="icon" style={{ width: 13, height: 13, marginTop: 2, flex: "none" }} />
          <span>{mode === "cloud" ? "An email invitation will be sent through Resend. They appear on the plan once they accept." : "Local demo: this adds the organiser immediately and does not send an email."} The {members.length}/10 cap still applies.</span>
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={members.length >= 10}><UserPlus className="icon" /> Add organiser</button>
        </div>
      </form>
      )}
    </Modal>
  );
}
