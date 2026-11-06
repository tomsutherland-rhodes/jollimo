"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Search } from "lucide-react";
import { getRoles, getMember } from "@/lib/permissions";
import { useApp } from "@/lib/store";
import { formatRange, todayISO } from "@/lib/dates";
import { eventHref } from "@/lib/urls";
import { Avatar } from "./Avatar";

// EVERY PLAN, AS A LIST.
//
// The calendar is the right surface for arranging things, and the wrong one for answering "what have I got on?"
// — a month grid only shows the month you are looking at, and an event that spans two of them appears twice.
//
// This is the flat reading: one row per plan, every plan, sorted by when it starts, with the facts somebody
// scanning actually wants — when it is, who is on it, how much work is still open. Reached from the header, so it
// is one click from anywhere, and it survives being printed.

type Timeframe = "upcoming" | "all" | "past";

export function AllPlansList() {
  const { state, currentProfile } = useApp();
  const [timeframe, setTimeframe] = useState<Timeframe>("all");
  const [query, setQuery] = useState("");

  const today = todayISO();

  const rows = useMemo(() => {
    const mine = state.members.filter((member) => member.profileId === currentProfile.id).map((member) => member.eventId);
    const visible = state.events.filter((event) => event.ownerId === currentProfile.id || mine.includes(event.id));

    return visible
      .filter((event) => {
        if (timeframe === "upcoming") return event.endDate >= today;
        if (timeframe === "past") return event.endDate < today;
        return true;
      })
      .filter((event) => {
        const needle = query.trim().toLowerCase();
        if (!needle) return true;
        return `${event.title} ${event.location} ${event.summary}`.toLowerCase().includes(needle);
      })
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .map((event) => {
        const members = state.members.filter((member) => member.eventId === event.id && member.status === "active");
        const open = state.responsibilities.filter((item) => item.eventId === event.id && item.status !== "done");
        const roles = getRoles(state, event.id);
        const myMember = getMember(state, event.id, currentProfile.id);
        const next = open.slice().sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"))[0];
        return { event, members, open, roles, myMember, next };
      });
  }, [state, currentProfile.id, timeframe, query, today]);

  return (
    <main className="page">
      <div className="all-plans-head">
        <div>
          <p className="eyebrow">Every plan</p>
          <h1 className="display" style={{ fontSize: 46, margin: "4px 0 6px" }}>All of it, in one list.</h1>
          <p className="page-lede">Sorted by when it starts. Past plans are here too — nothing is hidden by a month you are not looking at.</p>
        </div>
        <Link className="btn btn-outline btn-sm" href="/">
          <CalendarDays className="icon" /> Calendar
        </Link>
      </div>

      <div className="all-plans-tools">
        <label className="search-field" style={{ flex: "1 1 260px" }}>
          <Search className="icon" />
          <span className="sr-only">Search plans</span>
          <input
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search titles, places, notes…"
          />
        </label>
        <div className="segmented" role="group" aria-label="Which plans">
          {(["all", "upcoming", "past"] as Timeframe[]).map((option) => (
            <button
              key={option}
              type="button"
              className={timeframe === option ? "is-active" : ""}
              aria-pressed={timeframe === option}
              onClick={() => setTimeframe(option)}
            >
              {option === "all" ? "All" : option === "upcoming" ? "Upcoming" : "Past"}
            </button>
          ))}
        </div>
        <span className="count-label">{rows.length} {rows.length === 1 ? "plan" : "plans"}</span>
      </div>

      {rows.length === 0 ? (
        <div className="card" style={{ marginTop: 18 }}>
          <p className="micro">Nothing here</p>
          <h2 style={{ marginTop: 4 }}>{query ? "No plan matches that." : "No plans in this view."}</h2>
          <p className="page-lede">Try All, or start something new from the calendar.</p>
          <Link className="btn btn-primary btn-sm" href="/" style={{ marginTop: 10 }}>Back to the calendar</Link>
        </div>
      ) : (
        <div className="table-wrap" style={{ marginTop: 18 }}>
          <table className="data-table all-plans-table">
            <thead>
              <tr>
                <th scope="col">Plan</th>
                <th scope="col">When</th>
                <th scope="col">People</th>
                <th scope="col">Open work</th>
                <th scope="col"><span className="sr-only">Open</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ event, members, open, myMember, next }) => {
                const role = myMember ? event.ownerId === currentProfile.id ? "Owner" : "Organiser" : "—";
                return (
                  <tr key={event.id}>
                    <td>
                      <Link className="all-plans-title" href={eventHref(event)}>{event.title}</Link>
                      <span className="all-plans-sub">
                        {event.location || "No place yet"} · {role}
                      </span>
                    </td>
                    <td>
                      <strong>{formatRange(event)}</strong>
                      <span className="all-plans-sub">
                        {event.endDate < today ? "Past" : event.startDate <= today ? "On now" : "Ahead"}
                      </span>
                    </td>
                    <td>
                      <span className="avatar-row">
                        {members.slice(0, 4).map((member) => {
                          const profile = state.profiles.find((item) => item.id === member.profileId);
                          return profile ? <Avatar key={member.id} profile={profile} size="sm" /> : null;
                        })}
                        {members.length > 4 ? <span className="avatar avatar-sm avatar-more">+{members.length - 4}</span> : null}
                      </span>
                      <span className="all-plans-sub">{members.length} {members.length === 1 ? "person" : "people"}</span>
                    </td>
                    <td>
                      <strong>{open.length === 0 ? "All done" : `${open.length} open`}</strong>
                      <span className="all-plans-sub">{next ? next.title : "Nothing outstanding"}</span>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <Link className="btn btn-outline btn-sm" href={eventHref(event)} aria-label={`Open ${event.title}`}>
                        Open <ArrowRight className="icon" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
