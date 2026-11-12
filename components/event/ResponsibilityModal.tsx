"use client";

import { useEffect, useMemo, useState } from "react";
import { getEventMembers } from "@/lib/permissions";
import { useApp } from "@/lib/store";
import { OFFSET_CHOICES, offsetLabel } from "@/lib/due";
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
  const [dueOffset, setDueOffset] = useState<string>("");
  const [status, setStatus] = useState<ResponsibilityStatus>("open");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setTitle(responsibility?.title ?? "");
    setNotes(responsibility?.notes ?? "");
    setAssignee(responsibility?.assigneeMemberId ?? members[0]?.id ?? "");
    setDueDate(responsibility?.dueDate ?? "");
    setDueOffset(responsibility?.dueOffsetDays != null ? String(responsibility.dueOffsetDays) : "");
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
    const input = {
      title,
      notes,
      assigneeMemberId: assignee,
      dueDate: dueOffset !== "" ? "" : dueDate,
      dueOffsetDays: dueOffset !== "" ? Number(dueOffset) : null,
      status,
    };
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
            <span>When it is due</span>
            {/* A deadline is usually a distance from the day, not a date: "book the restaurant two weeks before".
                Keeping the distance means the plan survives a date change — the date is derived, never stored. */}
            <select
              className="select"
              value={dueOffset}
              onChange={(e) => setDueOffset(e.target.value)}
              aria-label="Due relative to the day, or a fixed date"
            >
              {OFFSET_CHOICES.map((choice) => (
                <option key={String(choice.value)} value={choice.value === null ? "" : String(choice.value)}>
                  {choice.label}
                </option>
              ))}
            </select>
            {dueOffset === "" ? (
              <input
                className="input"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                style={{ marginTop: 6 }}
                aria-label="Fixed due date"
              />
            ) : (
              <p className="form-hint" style={{ marginTop: 6 }}>
                Moves with the plan: {offsetLabel(Number(dueOffset))}, whatever the dates become.
              </p>
            )}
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
