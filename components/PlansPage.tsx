"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, List, Plus, Search } from "lucide-react";
import { addMonths, formatMonth, todayISO } from "@/lib/dates";
import { useApp } from "@/lib/store";
import { getMember, getPrimaryRole } from "@/lib/permissions";
import { EventFormModal } from "./EventFormModal";
import { CalendarSurface } from "./CalendarSurface";
import { ListSurface } from "./ListSurface";
import { EventPeek } from "./EventPeek";

type View = "calendar" | "list";
type Timeframe = "upcoming" | "all" | "past";

export function PlansPage() {
  const { state, currentProfile, mode } = useApp();
  const [view, setView] = useState<View>("calendar");
  const [viewReady, setViewReady] = useState(false);
  const [timeframe, setTimeframe] = useState<Timeframe>("upcoming");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [month, setMonth] = useState(new Date());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("jollimo.view");
      const mobile = window.matchMedia("(max-width: 760px)").matches;
      if (saved === "calendar" || saved === "list") setView(saved);
      else setView(mobile ? "list" : "calendar");
    } catch {
      setView("calendar");
    }
    setViewReady(true);
  }, []);

  useEffect(() => {
    if (!viewReady) return;
    try { window.localStorage.setItem("jollimo.view", view); } catch { /* no-op */ }
  }, [view, viewReady]);

  useEffect(() => {
    const onNew = () => setNewOpen(true);
    window.addEventListener("jollimo:new-event", onNew);
    return () => window.removeEventListener("jollimo:new-event", onNew);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") !== "1") return;
    setNewOpen(true);
    const url = new URL(window.location.href);
    url.searchParams.delete("new");
    window.history.replaceState({}, "", url.pathname + url.search);
  }, []);

  const memberEventIds = useMemo(
    () => new Set(state.members.filter((member) => member.profileId === currentProfile.id).map((member) => member.eventId)),
    [state.members, currentProfile.id],
  );

  const baseEvents = useMemo(
    () => state.events.filter((event) => event.status === "active" && memberEventIds.has(event.id)),
    [state.events, memberEventIds],
  );

  const roleOptions = useMemo(() => {
    const names = new Set<string>();
    baseEvents.forEach((event) => {
      const member = getMember(state, event.id, currentProfile.id);
      const role = member ? getPrimaryRole(state, member) : undefined;
      if (role) names.add(role.name);
    });
    return [...names].sort();
  }, [baseEvents, state, currentProfile.id]);

  const visibleEvents = useMemo(() => {
    const today = todayISO();
    const filtered = baseEvents.filter((event) => {
      if (timeframe === "upcoming" && event.endDate < today) return false;
      if (timeframe === "past" && event.endDate >= today) return false;
      if (roleFilter !== "all") {
        const member = getMember(state, event.id, currentProfile.id);
        const role = member ? getPrimaryRole(state, member) : undefined;
        if (role?.name !== roleFilter) return false;
      }
      if (query.trim()) {
        const haystack = `${event.title} ${event.location} ${event.summary}`.toLowerCase();
        if (!haystack.includes(query.trim().toLowerCase())) return false;
      }
      return true;
    });
    return filtered.sort((a, b) => a.startDate.localeCompare(b.startDate));
  }, [baseEvents, timeframe, query, roleFilter, state, currentProfile.id]);

  useEffect(() => {
    if (roleFilter !== "all" && !roleOptions.includes(roleFilter)) setRoleFilter("all");
  }, [roleFilter, roleOptions]);

  const selected = visibleEvents.find((event) => event.id === selectedId) ?? null;

  useEffect(() => {
    if (selectedId && visibleEvents.some((event) => event.id === selectedId)) return;
    setSelectedId(visibleEvents[0]?.id ?? null);
  }, [visibleEvents, selectedId]);

  const today = todayISO();
  const upcomingCount = baseEvents.filter((event) => event.endDate >= today).length;
  const hostingCount = baseEvents.filter((event) => event.ownerId === currentProfile.id).length;
  const openCount = state.responsibilities.filter((responsibility) => {
    const event = state.events.find((item) => item.id === responsibility.eventId);
    return event && memberEventIds.has(event.id) && responsibility.status !== "done";
  }).length;

  function chooseView(next: View) {
    setView(next);
  }

  function currentMonthLabel() {
    if (view === "list") return "All plans";
    return formatMonth(month);
  }

  function shiftMonth(amount: number) {
    setMonth((value) => addMonths(value, amount));
  }

  return (
    <main className="page">
      <header className="home-head">
        <div>
          <p className="eyebrow">Your plans · {new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long" })}</p>
          <h1 className="display">Everything you’re <em>planning.</em></h1>
          <p className="page-lede">One calm place for the dates, the people and the work in between. Open a plan to see who owns what.</p>
        </div>
        <div className="home-actions">
          <button type="button" className="btn btn-primary" onClick={() => setNewOpen(true)}>
            <Plus className="icon" /> New event
          </button>
        </div>
      </header>

      <div className="home-stats" aria-label="Workspace summary">
        <div><strong>{upcomingCount}</strong><span>upcoming {upcomingCount === 1 ? "plan" : "plans"}</span></div>
        <div><strong>{hostingCount}</strong><span>you’re hosting</span></div>
        <div><strong>{openCount}</strong><span>open {openCount === 1 ? "responsibility" : "responsibilities"}</span></div>
        <div className="home-profile-note"><span className="role-dot" style={{ "--dot": "#D9A441" } as React.CSSProperties} /> Viewing as <strong>{currentProfile.name}</strong></div>
      </div>

      <div className="home-toolbar">
        <label className="search-field">
          <Search className="icon" />
          <span className="sr-only">Search plans</span>
          <input
            type="search"
            placeholder="Search titles, places, notes…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <div className="segmented" role="group" aria-label="Timeframe">
          <button type="button" className={timeframe === "upcoming" ? "is-active" : ""} onClick={() => setTimeframe("upcoming")}>Upcoming</button>
          <button type="button" className={timeframe === "all" ? "is-active" : ""} onClick={() => setTimeframe("all")}>All</button>
          <button type="button" className={timeframe === "past" ? "is-active" : ""} onClick={() => setTimeframe("past")}>Past</button>
        </div>
        <select className="filter-select" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} aria-label="Filter by your role">
          <option value="all">All roles</option>
          {roleOptions.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        <span className="toolbar-spacer" />
        <span className="count-label">{visibleEvents.length} {visibleEvents.length === 1 ? "plan" : "plans"}</span>
      </div>

      <div className="home-grid">
        <section className="surface-card" aria-label="Plans surface">
          <div className="surface-head">
            <div className="month-nav">
              {view === "calendar" ? (
                <>
                  <button type="button" className="icon-btn icon-btn-sm" onClick={() => shiftMonth(-1)} aria-label="Previous month">
                    <ChevronLeft className="icon" />
                  </button>
                  <strong>{currentMonthLabel()}</strong>
                  <button type="button" className="icon-btn icon-btn-sm" onClick={() => shiftMonth(1)} aria-label="Next month">
                    <ChevronRight className="icon" />
                  </button>
                  <button type="button" className="today-btn" onClick={() => setMonth(new Date())}>Today</button>
                </>
              ) : <strong>{currentMonthLabel()}</strong>}
            </div>
            <div className="segmented" role="group" aria-label="View">
              <button type="button" className={view === "calendar" ? "is-active" : ""} onClick={() => chooseView("calendar")} aria-pressed={view === "calendar"}>
                <CalendarDays className="icon" style={{ width: 12, height: 12, display: "inline", marginRight: 4 }} /> Calendar
              </button>
              <button type="button" className={view === "list" ? "is-active" : ""} onClick={() => chooseView("list")} aria-pressed={view === "list"}>
                <List className="icon" style={{ width: 12, height: 12, display: "inline", marginRight: 4 }} /> List
              </button>
            </div>
          </div>

          {baseEvents.length === 0 ? (
            <div className="empty-state">
              <h2>Nothing on the calendar yet.</h2>
              <p>Create your first event. A solo plan is just as welcome as a group one.</p>
              <button type="button" className="btn btn-primary" onClick={() => setNewOpen(true)}><Plus className="icon" /> Create an event</button>
            </div>
          ) : visibleEvents.length === 0 ? (
            <div className="empty-state">
              <h2>No plans match that.</h2>
              <p>Try another timeframe or search term. Your plans are still there.</p>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => { setQuery(""); setTimeframe("all"); setRoleFilter("all"); }}>Clear filters</button>
            </div>
          ) : view === "calendar" ? (
            <div className="cal-wrap">
              <CalendarSurface
                events={visibleEvents}
                month={month}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
            </div>
          ) : (
            <ListSurface events={visibleEvents} selectedId={selectedId} onSelect={setSelectedId} />
          )}
        </section>

        <EventPeek event={selected} />
      </div>

      {/* ONLY IN THE DEMO. This banner used to render whatever the mode was, so a signed-in person was told
          "Local demo" on their own plans — the single most confusing thing the app could say. If there is no
          mode check here, there is no reason to trust the rest of the line. */}
      {mode === "local" ? (
        <p className="demo-note">
          <span className="demo-pill"><span className="demo-dot" /> Local demo</span>
          This workspace is stored in this browser — it is an example, not your account.{" "}
          <a href="/signin">Sign in</a> to open your own plans, or switch profiles from the avatar menu to read
          this one through another organiser’s permissions.
        </p>
      ) : null}

      <EventFormModal open={newOpen} onClose={() => setNewOpen(false)} />
    </main>
  );
}
