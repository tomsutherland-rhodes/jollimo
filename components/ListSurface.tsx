"use client";

import { formatDateBlock, formatMonth, formatRange } from "@/lib/dates";
import { getMember, getPrimaryRole } from "@/lib/permissions";
import { useApp } from "@/lib/store";
import type { JollimoEvent } from "@/lib/types";
import { AvatarStack } from "./Avatar";
import { RolePill } from "./RolePill";

export function ListSurface({
  events,
  selectedId,
  onSelect,
}: {
  events: JollimoEvent[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const { state, currentProfile } = useApp();
  const sorted = [...events].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const groups = new Map<string, JollimoEvent[]>();
  sorted.forEach((event) => {
    const key = event.startDate.slice(0, 7);
    const group = groups.get(key) ?? [];
    group.push(event);
    groups.set(key, group);
  });

  if (!sorted.length) {
    return <div className="list-empty"><strong>No plans here.</strong>Try a different filter, or create something new.</div>;
  }

  return (
    <div className="list-wrap">
      <div className="list-head" aria-hidden="true">
        <span>Date</span><span>Event</span><span>Your role</span><span>People</span><span>Next up</span>
      </div>
      {[...groups.entries()].map(([key, group]) => {
        const date = new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1, 12);
        return (
          <div key={key}>
            <div className="list-group">{formatMonth(date)}</div>
            {group.map((event) => {
              const dateBlock = formatDateBlock(event.startDate);
              const member = getMember(state, event.id, currentProfile.id);
              const role = member ? getPrimaryRole(state, member) : undefined;
              const members = state.members.filter((item) => item.eventId === event.id);
              const profiles = members.map((item) => state.profiles.find((profile) => profile.id === item.profileId)).filter((profile) => profile !== undefined);
              const next = state.responsibilities
                .filter((item) => item.eventId === event.id && item.status !== "done")
                .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"))[0];
              return (
                <button
                  key={event.id}
                  type="button"
                  className={`list-row${selectedId === event.id ? " is-selected" : ""}`}
                  onClick={() => onSelect(event.id)}
                >
                  <span className="list-date"><strong>{dateBlock.day}</strong><span>{dateBlock.month} · {dateBlock.weekday}</span></span>
                  <span className="list-event">
                    <strong>{event.title}</strong>
                    <span>{formatRange(event)}</span>
                  </span>
                  <span>{role ? <RolePill role={role} /> : <span className="tag tag-muted">No access</span>}</span>
                  <span className="list-people">
                    <AvatarStack profiles={profiles as NonNullable<typeof profiles[number]>[]} max={3} />
                  </span>
                  <span className="list-next">{next ? next.title : "All clear"}</span>
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
