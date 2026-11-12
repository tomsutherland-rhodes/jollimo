"use client";

import { useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { dueLabel, todayISO } from "@/lib/dates";
import { dueDateOf, offsetLabel } from "@/lib/due";
import { canUpdateResponsibility, getCapabilities, getMember } from "@/lib/permissions";
import { useApp } from "@/lib/store";
import { whoCan } from "@/lib/permissions";
import { RESPONSIBILITY_LABELS, type JollimoEvent, type Responsibility, type ResponsibilityStatus } from "@/lib/types";
import { Avatar } from "../Avatar";
import { GuardedAction } from "./GuardedAction";
import { useToast } from "../ToastProvider";

const ORDER: ResponsibilityStatus[] = ["open", "doing", "blocked", "done"];

export function ResponsibilitiesTab({
  event,
  onNew,
  onEdit,
}: {
  event: JollimoEvent;
  onNew: () => void;
  onEdit: (responsibility: Responsibility) => void;
}) {
  const { state, currentProfile, updateResponsibility, deleteResponsibility } = useApp();
  const { notify } = useToast();
  const [mine, setMine] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | ResponsibilityStatus>("all");
  const caps = getCapabilities(state, event.id, currentProfile.id);
  const currentMember = getMember(state, event.id, currentProfile.id);
  const canManage = caps.has("manage_responsibilities");

  const tasks = useMemo(() => {
    return state.responsibilities
      .filter((task) => task.eventId === event.id)
      .filter((task) => !mine || task.assigneeMemberId === currentMember?.id)
      .filter((task) => statusFilter === "all" || task.status === statusFilter)
      .sort((a, b) => {
        if (a.status !== b.status) return ORDER.indexOf(a.status) - ORDER.indexOf(b.status);
        return (a.dueDate || "9999").localeCompare(b.dueDate || "9999");
      });
  }, [state.responsibilities, event.id, mine, statusFilter, currentMember?.id]);

  const groups = useMemo(() => {
    return ORDER.map((status) => ({
      status,
      items: tasks.filter((task) => task.status === status),
    })).filter((group) => group.items.length > 0);
  }, [tasks]);

  async function quickStatus(task: Responsibility, status: ResponsibilityStatus) {
    const result = await updateResponsibility(task.id, {
      title: task.title,
      notes: task.notes,
      assigneeMemberId: task.assigneeMemberId,
      dueDate: task.dueDate,
      status,
    });
    if (!result.ok) notify(result.error, "error");
  }

  async function remove(task: Responsibility) {
    if (!window.confirm(`Delete “${task.title}”?`)) return;
    const result = await deleteResponsibility(task.id);
    if (!result.ok) {
      notify(result.error, "error");
      return;
    }
    notify("Responsibility deleted.");
  }

  const today = todayISO();
  const openCount = tasks.filter((item) => item.status !== "done").length;

  return (
    <section className="card">
      <div className="card-head">
        <div><p className="micro">Work</p><h2>{openCount ? `${openCount} open` : "Everything done"} of {tasks.length} job{tasks.length === 1 ? "" : "s"}.</h2></div>
        <GuardedAction
          allowed={canManage}
          why={`Only ${whoCan(state, event.id, "manage_responsibilities")} can add work to this plan.`}
          onClick={onNew}
          className="btn btn-primary btn-sm"
        >
          <Plus className="icon" /> Add a job
        </GuardedAction>
      </div>
      <div className="resp-toolbar">
        <div className="segmented" role="group" aria-label="Responsibility scope">
          <button type="button" className={!mine ? "is-active" : ""} onClick={() => setMine(false)}>All</button>
          <button type="button" className={mine ? "is-active" : ""} onClick={() => setMine(true)}>Mine</button>
        </div>
        <select className="status-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as "all" | ResponsibilityStatus)} aria-label="Filter by status">
          <option value="all">All statuses</option>
          {(Object.keys(RESPONSIBILITY_LABELS) as ResponsibilityStatus[]).map((status) => (
            <option key={status} value={status}>{RESPONSIBILITY_LABELS[status]}</option>
          ))}
        </select>
        <span className="count-label" style={{ marginLeft: "auto" }}>{openCount} open of {tasks.length} job{tasks.length === 1 ? "" : "s"}</span>
      </div>

      {groups.length ? groups.map((group) => (
        <div className="resp-group" key={group.status}>
          <div className="resp-group-head">
            <h3><span className={`status-dot status-${group.status}`} style={{ display: "inline-block", marginRight: 6 }} />{RESPONSIBILITY_LABELS[group.status]}</h3>
            <span className="count-label">{group.items.length}</span>
          </div>
          <div className="resp-table">
            {group.items.map((task) => {
              const assignee = state.members.find((member) => member.id === task.assigneeMemberId);
              const profile = state.profiles.find((item) => item.id === assignee?.profileId);
              const canUpdate = canUpdateResponsibility(state, event.id, currentProfile.id, task.assigneeMemberId);
              const due = dueDateOf(task, event);
              const overdue = task.status !== "done" && due && due < today;
              return (
                <div className="resp-row" key={task.id}>
                  <div className="resp-main">
                    <span className={`status-dot status-${task.status}`} />
                    <div><strong>{task.title}</strong>{task.notes ? <span>{task.notes}</span> : null}</div>
                  </div>
                  <div className="resp-assignee">
                    {profile ? <Avatar profile={profile} size="sm" /> : null}
                    <span>{profile?.name.split(" ")[0] ?? "Unassigned"}</span>
                  </div>
                  <span className={`resp-due${overdue ? " is-overdue" : ""}`}>{due ? dueLabel(due) : "No date"}
                      {task.dueOffsetDays != null ? <span className="due-relative">{offsetLabel(task.dueOffsetDays)}</span> : null}</span>
                  <span>{canUpdate ? (
                    <select className="status-select" value={task.status} onChange={(e) => quickStatus(task, e.target.value as ResponsibilityStatus)} aria-label={`Status for ${task.title}`}>
                      {(Object.keys(RESPONSIBILITY_LABELS) as ResponsibilityStatus[]).map((status) => <option key={status} value={status}>{RESPONSIBILITY_LABELS[status]}</option>)}
                    </select>
                  ) : <span className="tag tag-muted">{RESPONSIBILITY_LABELS[task.status]}</span>}</span>
                  <div className="resp-actions">
                    {canManage ? <button type="button" className="icon-btn icon-btn-sm" onClick={() => onEdit(task)} aria-label={`Edit ${task.title}`}><Pencil className="icon" /></button> : null}
                    {canManage ? <button type="button" className="icon-btn icon-btn-sm" onClick={() => remove(task)} aria-label={`Delete ${task.title}`} style={{ color: "var(--terra)" }}><Trash2 className="icon" /></button> : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )) : (
        <div className="resp-empty">
          <p style={{ marginBottom: 10 }}>{mine ? "Nothing assigned to you in this view." : "No responsibilities match this filter."}</p>
          {canManage ? null : <p className="form-hint">Only {whoCan(state, event.id, "manage_responsibilities")} can add work to this plan.</p>}
        </div>
      )}
    </section>
  );
}
