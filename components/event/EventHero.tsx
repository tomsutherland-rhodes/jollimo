"use client";

import { CalendarDays, Clock3, MapPin, Pencil, UserPlus, Users } from "lucide-react";
import { formatLongDate, formatRange } from "@/lib/dates";
import { getCapabilities, getMember, getMemberRoles, getPrimaryRole, whoCan } from "@/lib/permissions";
import { useApp } from "@/lib/store";
import type { JollimoEvent } from "@/lib/types";
import { AvatarStack } from "../Avatar";
import { RolePill } from "../RolePill";
import { GuardedAction } from "./GuardedAction";

export function EventHero({
  event,
  onInvite,
  onEdit,
}: {
  event: JollimoEvent;
  onInvite: () => void;
  onEdit: () => void;
}) {
  const { state, currentProfile } = useApp();
  const caps = getCapabilities(state, event.id, currentProfile.id);
  const member = getMember(state, event.id, currentProfile.id);
  const roles = member ? getMemberRoles(state, member) : [];
  const primary = member ? getPrimaryRole(state, member) : undefined;
  const members = state.members.filter((item) => item.eventId === event.id);
  const profiles = members
    .map((item) => state.profiles.find((profile) => profile.id === item.profileId))
    .filter((profile): profile is NonNullable<typeof profile> => Boolean(profile));

  return (
    <header className="event-hero">
      <div className="event-hero-top">
        <div>
          <div className="event-kicker">
            {event.status === "archived" ? <span className="tag tag-muted">Archived</span> : null}
            {primary ? <RolePill role={primary} /> : null}
          </div>
          <h1>{event.title}</h1>
          <div className="event-meta">
            <span><CalendarDays className="icon" /> {event.dateMode === "range" ? formatRange(event) : formatLongDate(event.startDate)}</span>
            {event.location ? <span><MapPin className="icon" /> {event.location}</span> : null}
            {/* Numbers carry their unit and their denominator: "3 of 10" told nobody anything. */}
            <span><Users className="icon" /> {members.length} organiser{members.length === 1 ? "" : "s"} (10 max)</span>
            {!event.allDay ? <span><Clock3 className="icon" /> {event.startTime}–{event.endTime}</span> : null}
          </div>
        </div>
        <div className="event-hero-actions">
          <GuardedAction
            allowed={caps.has("manage_people")}
            why={`Only ${whoCan(state, event.id, "manage_people")} can invite organisers.`}
            onClick={onInvite}
            className="btn btn-outline btn-sm"
          >
            <UserPlus className="icon" /> Invite
          </GuardedAction>
          <GuardedAction
            allowed={caps.has("edit_event")}
            why={`Only ${whoCan(state, event.id, "edit_event")} can edit the plan's details.`}
            onClick={onEdit}
            className="btn btn-primary btn-sm"
          >
            <Pencil className="icon" /> Edit plan
          </GuardedAction>
        </div>
      </div>
      <div className="event-people">
        <AvatarStack profiles={profiles} max={5} />
        <span>{roles.length ? roles.map((role) => role.name).join(" · ") : "No role yet"} · one of {members.length} organisers</span>
      </div>
    </header>
  );
}
