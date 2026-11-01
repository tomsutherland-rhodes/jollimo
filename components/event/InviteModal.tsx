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

  useEffect(() => {
    if (!open) return;
    setName("");
    setEmail("");
    setRoleId(roles[0]?.id ?? "");
    setError("");
  }, [open, roles]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const result = await addMember(eventId, { name, email, roleId });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    notify(result.invited ? "Invitation sent. It appears in the plan once accepted." : "Organiser added. In this demo, no email is sent.");
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title="Invite an organiser" description="Give them one clear role. You can add more roles later.">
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
    </Modal>
  );
}
