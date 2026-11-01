"use client";

import { formatLongDate } from "@/lib/dates";
import { useApp } from "@/lib/store";
import type { JollimoEvent } from "@/lib/types";
import { Avatar } from "../Avatar";

export function ActivityTab({ event }: { event: JollimoEvent }) {
  const { state } = useApp();
  const activities = state.activities
    .filter((activity) => activity.eventId === event.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <section className="card">
      <div className="card-head"><div><p className="micro">Activity</p><h2>A quiet record.</h2></div></div>
      {activities.length ? (
        <div className="activity-list">
          {activities.map((activity) => {
            const profile = state.profiles.find((item) => item.id === activity.actorId);
            const date = new Date(activity.createdAt);
            return (
              <div className="activity-row" key={activity.id}>
                {profile ? <Avatar profile={profile} /> : null}
                <div className="copy">
                  <p><strong>{profile?.name ?? "Someone"}</strong> {activity.message}</p>
                  <span>{formatLongDate(date.toISOString().slice(0, 10))} · {date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>
                </div>
                <span className={`tag ${activity.kind === "people" ? "tag-gold" : activity.kind === "role" ? "" : "tag-muted"}`}>{activity.kind}</span>
              </div>
            );
          })}
        </div>
      ) : <p>No activity yet. The event has just begun.</p>}
    </section>
  );
}
