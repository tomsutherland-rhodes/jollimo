"use client";

import { ArrowUpRight, MapPin, Pencil, UserPlus } from "lucide-react";
import { formatDateBlock, formatRange, dueLabel } from "@/lib/dates";
import { getEventMembers, getPrimaryRole, hasCapability } from "@/lib/permissions";
import { useApp } from "@/lib/store";
import type { JollimoEvent } from "@/lib/types";
import { Avatar } from "../Avatar";

export function OverviewTab({
  event,
  onInvite,
  onEdit,
  onOpenPeople,
  onOpenResponsibilities,
}: {
  event: JollimoEvent;
  onInvite: () => void;
  onEdit: () => void;
  onOpenPeople: () => void;
  onOpenResponsibilities: () => void;
}) {
  const { state, currentProfile } = useApp();
  const members = getEventMembers(state, event.id);
  const tasks = state.responsibilities.filter((item) => item.eventId === event.id);
  const done = tasks.filter((item) => item.status === "done").length;
  const openTasks = tasks
    .filter((item) => item.status !== "done")
    .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"))
    .slice(0, 4);
  const activities = state.activities.filter((activity) => activity.eventId === event.id).slice(0, 4);
  const dateBlock = formatDateBlock(event.startDate);
  const canManagePeople = hasCapability(state, event.id, currentProfile.id, "manage_people");
  const canEdit = hasCapability(state, event.id, currentProfile.id, "edit_event");
  const canManageWork = hasCapability(state, event.id, currentProfile.id, "manage_responsibilities");

  return (
    <div className="event-grid">
      <div className="stack">
        <section className="card">
          <div className="card-head">
            <div>
              <p className="micro">The shape</p>
              <h2>{event.dateMode === "range" ? "A few days, held together." : "One day, well held."}</h2>
            </div>
            {canEdit ? <button type="button" className="icon-btn icon-btn-sm" onClick={onEdit} aria-label="Edit event"><Pencil className="icon" /></button> : null}
          </div>
          <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
            <div className="date-tile">
              <span className="day">{dateBlock.day}</span>
              <span className="copy">
                <strong>{dateBlock.month} · {dateBlock.weekday}</strong>
                <span>{event.allDay ? "All day" : `${event.startTime}–${event.endTime}`}</span>
              </span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              <span className="micro" style={{ margin: 0 }}>{event.timezone.replace("_", " ")}</span>
              <span style={{ fontSize: 11, color: "var(--olive-900)", fontWeight: 650 }}>{formatRange(event)}</span>
              {event.location ? <span style={{ fontSize: 9.5, color: "var(--muted)", display: "flex", gap: 5, alignItems: "center" }}><MapPin className="icon" style={{ width: 12, height: 12 }} /> {event.location}</span> : null}
            </div>
          </div>
          <p style={{ marginTop: 17, color: event.summary ? "var(--muted)" : "var(--muted)", fontStyle: event.summary ? "normal" : "italic" }}>
            {event.summary || "No summary yet. Add a sentence so everyone knows what this plan is for."}
          </p>
          <div className="progress-line"><span style={{ width: `${tasks.length ? (done / tasks.length) * 100 : 0}%` }} /></div>
          <div className="progress-meta"><span>{done} of {tasks.length} responsibilities done</span><span>{members.length} of 10 organisers</span></div>
        </section>

        <section className="card">
          <div className="card-head">
            <div><p className="micro">Next up</p><h2>What needs a hand.</h2></div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenResponsibilities}>All responsibilities <ArrowUpRight className="icon" /></button>
          </div>
          {openTasks.length ? (
            <div className="next-list">
              {openTasks.map((task) => {
                const assignee = state.members.find((item) => item.id === task.assigneeMemberId);
                const profile = state.profiles.find((item) => item.id === assignee?.profileId);
                return (
                  <div className="next-row" key={task.id}>
                    <span className={`status-dot status-${task.status}`} />
                    <div className="copy"><strong>{task.title}</strong><span>{profile?.name ?? "Unassigned"}{task.notes ? ` · ${task.notes}` : ""}</span></div>
                    <span className={`due${task.dueDate && task.dueDate < new Date().toISOString().slice(0, 10) ? " is-overdue" : ""}`}>{dueLabel(task.dueDate)}</span>
                  </div>
                );
              })}
            </div>
          ) : <p>Nothing open. The plan is in good shape.</p>}
          {canManageWork ? <button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 13 }} onClick={onOpenResponsibilities}>Add a responsibility</button> : null}
        </section>
      </div>

      <div className="stack">
        <section className="card">
          <div className="card-head">
            <div><p className="micro">Organisers</p><h2>{members.length} hands.</h2></div>
            {canManagePeople ? <button type="button" className="icon-btn icon-btn-sm" onClick={onInvite} aria-label="Invite an organiser"><UserPlus className="icon" /></button> : null}
          </div>
          <div className="people-mini">
            {members.slice(0, 5).map((member) => {
              const profile = state.profiles.find((item) => item.id === member.profileId);
              const role = getPrimaryRole(state, member);
              if (!profile) return null;
              return (
                <div className="people-mini-row" key={member.id}>
                  <Avatar profile={profile} size="sm" />
                  <span className="copy"><strong>{profile.name}</strong><span>{role?.name ?? "No role"}</span></span>
                  {role ? <span className="role-dot" style={{ "--dot": role.color } as React.CSSProperties} /> : null}
                </div>
              );
            })}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" style={{ paddingLeft: 0 }} onClick={onOpenPeople}>See everyone <ArrowUpRight className="icon" /></button>
        </section>

        <section className="card">
          <div className="card-head"><div><p className="micro">Recent activity</p><h2>What changed.</h2></div></div>
          <div className="activity-list">
            {activities.length ? activities.map((activity) => {
              const profile = state.profiles.find((item) => item.id === activity.actorId);
              return (
                <div className="activity-row" key={activity.id}>
                  {profile ? <Avatar profile={profile} size="sm" /> : null}
                  <div className="copy"><p><strong>{profile?.name ?? "Someone"}</strong> {activity.message}</p><span>{new Date(activity.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span></div>
                </div>
              );
            }) : <p>No activity yet. The first change will appear here.</p>}
          </div>
        </section>
      </div>
    </div>
  );
}
