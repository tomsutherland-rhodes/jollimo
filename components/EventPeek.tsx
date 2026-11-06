"use client";

import Link from "next/link";
import { eventHref } from "@/lib/urls";
import { ArrowRight, CalendarDays, MapPin, Users } from "lucide-react";
import { useApp } from "@/lib/store";
import { formatRange } from "@/lib/dates";
import { getMember, getPrimaryRole } from "@/lib/permissions";
import type { JollimoEvent } from "@/lib/types";
import { AvatarStack } from "./Avatar";
import { RolePill } from "./RolePill";

export function EventPeek({ event }: { event: JollimoEvent | null }) {
  const { state, currentProfile } = useApp();
  if (!event) {
    return (
      <aside className="peek" aria-label="Event preview">
        <div className="peek-empty">
          <strong>Pick a plan.</strong>
          <p>Choose an event in the calendar or list to see the people and the next thing.</p>
        </div>
      </aside>
    );
  }
  const members = state.members.filter((member) => member.eventId === event.id);
  const profiles = members.map((member) => state.profiles.find((profile) => profile.id === member.profileId)).filter(Boolean);
  const currentMember = getMember(state, event.id, currentProfile.id);
  const currentRole = currentMember ? getPrimaryRole(state, currentMember) : undefined;
  const tasks = state.responsibilities
    .filter((item) => item.eventId === event.id && item.status !== "done")
    .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"))
    .slice(0, 3);

  return (
    <aside className="peek" aria-label="Event preview">
      <div className="peek-kicker">
        <span className="micro">Event peek</span>
        <span className="peek-date">{formatRange(event)}</span>
      </div>
      <h2 className="peek-title">{event.title}</h2>
      <div className="peek-meta">
        {currentRole ? <RolePill role={currentRole} /> : <span className="tag tag-muted">Not a member</span>}
        <span className="tag">{event.startDate === event.endDate ? "Single date" : "Date range"}</span>
      </div>
      <div className="peek-people">
        <AvatarStack profiles={profiles.filter((profile) => profile !== undefined) as NonNullable<typeof profiles[number]>[]} max={4} />
        <span>{members.length} organiser{members.length === 1 ? "" : "s"}</span>
      </div>
      <div className="peek-divider" />
      <p className="peek-label">Next up</p>
      {tasks.length ? tasks.map((task) => {
        const member = state.members.find((item) => item.id === task.assigneeMemberId);
        const profile = state.profiles.find((item) => item.id === member?.profileId);
        return (
          <div className="peek-task" key={task.id}>
            <span className={`status-dot status-${task.status}`} />
            <span>{task.title}</span>
            <em>{profile?.name.split(" ")[0] ?? "Unassigned"}</em>
          </div>
        );
      }) : <p style={{ fontSize: 14, color: "var(--muted)" }}>Nothing open. Nicely done.</p>}
      <Link className="btn btn-outline btn-sm btn-block" href={eventHref(event)}>
        Open event <ArrowRight className="icon" />
      </Link>
      <div style={{ display: "flex", gap: 7, marginTop: 12, flexWrap: "wrap" }}>
        {event.location ? <span className="tag tag-muted"><MapPin className="icon" style={{ width: 10, height: 10, marginRight: 3 }} />{event.location}</span> : null}
        <span className="tag tag-muted"><Users className="icon" style={{ width: 10, height: 10, marginRight: 3 }} />{members.length}</span>
        <span className="tag tag-muted"><CalendarDays className="icon" style={{ width: 10, height: 10, marginRight: 3 }} />{event.timezone.split("/")[1]?.replace("_", " ")}</span>
      </div>
    </aside>
  );
}
