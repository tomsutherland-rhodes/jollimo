"use client";

import { useEffect, useMemo, useState } from "react";
import { getEventMembers } from "@/lib/permissions";
import { useApp } from "@/lib/store";
import { RESPONSIBILITY_LABELS, type JollimoEvent, type Responsibility, type ResponsibilityStatus } from "@/lib/types";
import { Modal } from "../Modal";
import { useToast } from "../ToastProvider";

export function ResponsibilityModal({
  open,
  onClose,
  event,
  responsibility,
}: {
  open: boolean;
  onClose: () => void;
  event: JollimoEvent;
  responsibility?: Responsibility;
}) {
  const { state, createResponsibility, updateResponsibility } = useApp();
  const { notify } = useToast();
  const members = useMemo(() => getEventMembers(state, event.id), [state, event.id]);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [assignee, setAssignee] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [status, setStatus] = useState<ResponsibilityStatus>("open");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setTitle(responsibility?.title ?? "");
    setNotes(responsibility?.notes ?? "");
    setAssignee(responsibility?.assigneeMemberId ?? members[0]?.id ?? "");
    setDueDate(responsibility?.dueDate ?? "");
    setStatus(responsibility?.status ?? "open");
    setError("");
  }, [open, responsibility, members]);

  async function submit(formEvent: React.FormEvent) {
    formEvent.preventDefault();
    setError("");
    // Say what is missing. A submit that does nothing at all reads as a broken button, and people press it again.
    if (!title.trim()) {
      setError("Give it a title — one outcome, in a few words.");
      return;
    }
    if (!assignee) {
      setError("Choose who is on it. Every responsibility has one owner.");
      return;
    }
    const input = { title, notes, assigneeMemberId: assignee, dueDate, status };
    const result = await (responsibility ? updateResponsibility(responsibility.id, input) : createResponsibility(event.id, input));
    if (!result.ok) {
      setError(result.error);
      return;
    }
    notify(responsibility ? "Responsibility updated." : "Responsibility added.");
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={responsibility ? "Edit responsibility" : "A new responsibility"}
      description="One outcome, one owner, one date. Keep it small enough to finish."
    >
      <form className="form-stack" onSubmit={submit}>
        {error ? <div className="form-error" role="alert">{error}</div> : null}
        <label className="field">
          <span>Title <em>required</em></span>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Confirm the room" autoFocus maxLength={120} />
        </label>
        <label className="field">
          <span>Notes</span>
          <textarea className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="The useful detail someone needs to act." maxLength={2000} />
        </label>
        <div className="form-grid">
          <label className="field">
            <span>Owner</span>
            <select className="select" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              {members.map((member) => {
                const profile = state.profiles.find((item) => item.id === member.profileId);
                return <option key={member.id} value={member.id}>{profile?.name ?? "Unknown"}</option>;
              })}
            </select>
          </label>
          <label className="field">
            <span>Due date</span>
            <input className="input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </label>
        </div>
        <label className="field">
          <span>Status</span>
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value as ResponsibilityStatus)}>
            {(Object.keys(RESPONSIBILITY_LABELS) as ResponsibilityStatus[]).map((value) => <option key={value} value={value}>{RESPONSIBILITY_LABELS[value]}</option>)}
          </select>
        </label>
        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">{responsibility ? "Save changes" : "Add responsibility"}</button>
        </div>
      </form>
    </Modal>
  );
}
