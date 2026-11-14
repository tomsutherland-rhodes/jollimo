"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, MapPin, Pencil, UserPlus, X } from "lucide-react";
import { dueLabel, formatDateBlock, formatRange } from "@/lib/dates";
import { dueDateOf } from "@/lib/due";
import { getCapabilities, getEventMembers, getPrimaryRole, whoCan } from "@/lib/permissions";
import { useApp } from "@/lib/store";
import type { JollimoEvent } from "@/lib/types";
import { Avatar } from "../Avatar";
import { GuardedAction, WhyLine } from "./GuardedAction";
import { FindDateCard } from "./FindDateCard";
import { BudgetCard } from "./BudgetCard";

// THE PLAN'S FACE.
//
// This replaces the old Overview, which was a digest of the other six tabs: "next up" repeated Responsibilities,
// "organisers" repeated People, "recent activity" repeated Activity. A newcomer read the whole plan twice and still
// could not tell where to act.
//
// This screen answers one question — where are we? — in four blocks, each of which leads somewhere rather than
// repeating it: dates and place, the work that is still open, the people involved, and what changed. Every heading
// says what the block is for; the poetry moved into the supporting line or left.
export function PlanTab({
  event,
  onInvite,
  onEdit,
  onAddWork,
  onOpenWork,
  onOpenPeople,
  onOpenDay,
  mine,
}: {
  event: JollimoEvent;
  onInvite: () => void;
  onEdit: () => void;
  onAddWork: () => void;
  onOpenWork: () => void;
  onOpenPeople: () => void;
  onOpenDay: () => void;
  /** The open jobs assigned to the person looking, already sorted by date. */
  mine: Array<{ id: string; title: string; dueDate: string; notes: string; overdue: boolean }>;
}) {
  const { state, currentProfile } = useApp();
  const caps = getCapabilities(state, event.id, currentProfile.id);
  const members = getEventMembers(state, event.id);
  const jobs = state.responsibilities.filter((item) => item.eventId === event.id);
  const done = jobs.filter((item) => item.status === "done").length;
  const open = jobs
    .filter((item) => item.status !== "done")
    .sort((a, b) => (dueDateOf(a, event) || "9999").localeCompare(dueDateOf(b, event) || "9999"));
  const guests = state.guests.filter((guest) => guest.eventId === event.id);
  const heads = guests.reduce((total, guest) => total + (guest.status === "declined" ? 0 : guest.partySize), 0);
  const coming = guests.filter((guest) => guest.status === "confirmed").reduce((total, guest) => total + guest.partySize, 0);
  const activities = state.activities.filter((activity) => activity.eventId === event.id).slice(0, 4);
  const dateBlock = formatDateBlock(event.startDate);
  const membersLeft = Math.max(0, 10 - members.length);

  // First-run guidance, shown once per plan and dismissable. The demo is the best asset this product has and it did
  // not teach: nothing on a plan said "start here".
  const introKey = `jollimo:plan-intro:${event.id}`;
  const [introSeen, setIntroSeen] = useState(true);
  useEffect(() => {
    try {
      setIntroSeen(window.localStorage.getItem(introKey) === "seen");
    } catch {
      setIntroSeen(true);
    }
  }, [introKey]);
  function dismissIntro() {
    try {
      window.localStorage.setItem(introKey, "seen");
    } catch {
      /* storage may be unavailable; the strip simply shows again */
    }
    setIntroSeen(true);
  }
  // Only for somebody who can act on it: advice with dead buttons is worse than no advice.
  const showIntro = !introSeen && event.status !== "archived" && event.ownerId === currentProfile.id && jobs.length === 0 && guests.length === 0;

  return (
    <div className="event-grid">
      <div className="stack">
        {showIntro ? (
          <section className="card intro-card" aria-label="How this plan works">
            <div className="intro-head">
              <p className="micro">Start here</p>
              <button type="button" className="icon-btn icon-btn-sm" onClick={dismissIntro} aria-label="Dismiss this">
                <X className="icon" />
              </button>
            </div>
            <p className="intro-copy">
              A plan has three moving parts: <strong>work</strong> (one owner per job, with a date it is wanted by),
              <strong> people</strong> (organisers who help, and guests who come), and <strong>the day</strong> (what
              happens when). Start with whichever is clearest in your head.
            </p>
            <div className="intro-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={onAddWork}>Add the work</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={onOpenPeople}>Add the people</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={onOpenDay}>Set the day</button>
            </div>
          </section>
        ) : null}

        {/* The plan seen from one seat: what this person should pick up next. A plan that only shows the whole
            picture is a plan everybody reads and nobody acts on. */}
        {mine.length ? (
          <section className="card">
            <div className="card-head">
              <div><p className="micro">For you</p><h2>Your next {mine.length === 1 ? "thing" : `${mine.length} things`}.</h2></div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenWork}>All work <ArrowUpRight className="icon" /></button>
            </div>
            <div className="next-list">
              {mine.map((job) => (
                <div className="next-row" key={job.id}>
                  <span className="status-dot status-open" />
                  <div className="copy"><strong>{job.title}</strong><span>{job.notes || "No notes"}</span></div>
                  {/* yourNext already hands these over with the derived date, so no arithmetic here. */}
                  <span className={`due${job.overdue ? " is-overdue" : ""}`}>{dueLabel(job.dueDate)}</span>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <section className="card">
          <div className="card-head">
            <div>
              <p className="micro">Dates and place</p>
              <h2>{event.dateMode === "range" ? formatRange(event) : dateBlock.month + " " + dateBlock.day}</h2>
            </div>
            {caps.has("edit_event") ? (
              <button type="button" className="icon-btn icon-btn-sm" onClick={onEdit} aria-label="Edit the dates and place">
                <Pencil className="icon" />
              </button>
            ) : null}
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
              <span style={{ fontSize: 14, color: "var(--olive-900)", fontWeight: 650 }}>{formatRange(event)}</span>
              {event.location ? (
                <span style={{ fontSize: 13, color: "var(--muted)", display: "flex", gap: 5, alignItems: "center" }}>
                  <MapPin className="icon" style={{ width: 12, height: 12 }} /> {event.location}
                </span>
              ) : null}
            </div>
          </div>
          <p style={{ marginTop: 17, color: "var(--muted)" }}>
            {event.summary || "No summary yet. A sentence about what this plan is for helps everybody."}
          </p>
          {/* Every number carries its unit and its denominator: "3 of 10" told nobody anything. */}
          <div className="progress-line"><span style={{ width: `${jobs.length ? (done / jobs.length) * 100 : 0}%` }} /></div>
          <div className="progress-meta">
            <span>{jobs.length ? `${done} of ${jobs.length} jobs done` : "No jobs yet"}</span>
            <span>{members.length} of 10 organisers</span>
          </div>
        </section>

        <BudgetCard event={event} />

      <FindDateCard event={event} />

        <section className="card">
          <div className="card-head">
            <div>
              <p className="micro">Open work</p>
              <h2>{open.length ? `${open.length} still open${open.length === 1 ? "" : ""}.` : "Nothing open."}</h2>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenWork}>
              All work <ArrowUpRight className="icon" />
            </button>
          </div>
          {open.length ? (
            <div className="next-list">
              {open.slice(0, 3).map((job) => {
                const assignee = state.members.find((item) => item.id === job.assigneeMemberId);
                const profile = state.profiles.find((item) => item.id === assignee?.profileId);
                return (
                  <div className="next-row" key={job.id}>
                    <span className={`status-dot status-${job.status}`} />
                    <div className="copy">
                      <strong>{job.title}</strong>
                      <span>{profile?.name ?? "Unassigned"}{job.notes ? ` · ${job.notes}` : ""}</span>
                    </div>
                    <span className={`due${dueDateOf(job, event) && dueDateOf(job, event) < new Date().toISOString().slice(0, 10) ? " is-overdue" : ""}`}>
                      {dueLabel(job.dueDate)}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p>The plan is in good shape. Add the next thing when it appears.</p>
          )}
          <GuardedAction
            allowed={caps.has("manage_responsibilities")}
            why={`Only ${whoCan(state, event.id, "manage_responsibilities")} can add work to this plan.`}
            onClick={onAddWork}
            className="btn btn-outline btn-sm"
          >
            Add a job
          </GuardedAction>
          <WhyLine show={!caps.has("manage_responsibilities")}>
            Only {whoCan(state, event.id, "manage_responsibilities")} can add work to this plan.
          </WhyLine>
        </section>
      </div>

      <div className="stack">
        <section className="card">
          <div className="card-head">
            <div>
              <p className="micro">Organisers</p>
              <h2>{members.length} organiser{members.length === 1 ? "" : "s"}.</h2>
            </div>
            <GuardedAction
              allowed={caps.has("manage_people")}
              why={`Only ${whoCan(state, event.id, "manage_people")} can invite organisers.`}
              onClick={onInvite}
              className="icon-btn icon-btn-sm"
              title="Invite an organiser"
            >
              <UserPlus className="icon" />
            </GuardedAction>
          </div>
          <WhyLine show={!caps.has("manage_people")}>
            Only {whoCan(state, event.id, "manage_people")} can invite organisers.
          </WhyLine>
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
          <p className="form-hint" style={{ marginTop: 4 }}>
            {membersLeft ? `${membersLeft} place${membersLeft === 1 ? "" : "s"} left of the ten-organiser limit.` : "The ten-organiser limit is reached."}
          </p>
          <button type="button" className="btn btn-ghost btn-sm" style={{ paddingLeft: 0 }} onClick={onOpenPeople}>
            See everyone <ArrowUpRight className="icon" />
          </button>
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <p className="micro">Guests</p>
              <h2>{guests.length ? `${heads} ${heads === 1 ? "person" : "people"}${coming ? `, ${coming} coming` : ""}.` : "No guest list yet."}</h2>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenPeople}>
              Open <ArrowUpRight className="icon" />
            </button>
          </div>
          <p className="form-hint" style={{ marginTop: 0 }}>
            Guests are the people coming, not the people organising. They never sign in and have no limit; the
            ten-organiser cap is about access.
          </p>
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <p className="micro">Recent changes</p>
              <h2>What changed.</h2>
            </div>
          </div>
          <div className="activity-list">
            {activities.length ? activities.map((activity) => {
              const profile = state.profiles.find((item) => item.id === activity.actorId);
              return (
                <div className="activity-row" key={activity.id}>
                  {profile ? <Avatar profile={profile} size="sm" /> : null}
                  <div className="copy">
                    <p><strong>{profile?.name ?? "Someone"}</strong> {activity.message}</p>
                    <span>{new Date(activity.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
                  </div>
                </div>
              );
            }) : <p>No changes yet. Every edit to this plan is recorded here.</p>}
          </div>
        </section>
      </div>
    </div>
  );
}
