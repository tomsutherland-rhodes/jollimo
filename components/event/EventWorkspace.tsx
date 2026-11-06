"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays, Clock, UserRound, ListChecks, Settings, Users } from "lucide-react";
import { getMember, getEventMembers, getMemberRoles } from "@/lib/permissions";
import { useApp } from "@/lib/store";
import type { EventMember, EventRole, JollimoEvent, Responsibility } from "@/lib/types";
import { EventFormModal } from "../EventFormModal";
import { InviteModal } from "./InviteModal";
import { MemberRolesModal } from "./MemberRolesModal";
import { ResponsibilityModal } from "./ResponsibilityModal";
import { RoleModal } from "./RoleModal";
import { ActivityTab } from "./ActivityTab";
import { EventHero } from "./EventHero";
import { DayTab } from "./DayTab";
import { GuestsTab } from "./GuestsTab";
import { OverviewTab } from "./OverviewTab";
import { PeopleTab } from "./PeopleTab";
import { ResponsibilitiesTab } from "./ResponsibilitiesTab";
import { SettingsTab } from "./SettingsTab";

type Tab = "overview" | "day" | "guests" | "people" | "responsibilities" | "activity" | "settings";

export function EventWorkspace({ eventId }: { eventId: string }) {
  const { state, currentProfile, currentEvent } = useApp();
  const event = currentEvent(eventId);
  const currentMember = event ? getMember(state, event.id, currentProfile.id) : undefined;
  const [tab, setTab] = useState<Tab>("overview");
  const [editOpen, setEditOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<EventRole | undefined>(undefined);
  const [memberRoles, setMemberRoles] = useState<EventMember | null>(null);
  const [responsibilityOpen, setResponsibilityOpen] = useState(false);
  const [editingResponsibility, setEditingResponsibility] = useState<Responsibility | undefined>(undefined);

  useEffect(() => {
    if (!event) return;
    const previous = document.title;
    document.title = `${event.title} — Jollimo`;
    return () => { document.title = previous; };
  }, [event]);

  if (!event) {
    return (
      <main className="page">
        <div className="not-found">
          <p className="eyebrow">Not found</p>
          <h1>That plan isn’t here.</h1>
          <p>It may have been deleted, or the link may be wrong.</p>
          <Link className="btn btn-primary btn-sm" href="/">Back to your plans</Link>
        </div>
      </main>
    );
  }

  if (!currentMember) {
    return (
      <main className="page">
        <div className="not-found">
          <p className="eyebrow">Private plan</p>
          <h1>You don’t have access.</h1>
          <p>You’re viewing as {currentProfile.name}. Switch profile from the avatar menu, or ask the owner for a role.</p>
          <Link className="btn btn-primary btn-sm" href="/">Back to your plans</Link>
        </div>
      </main>
    );
  }

  function openNewRole() {
    setEditingRole(undefined);
    setRoleOpen(true);
  }

  function openRole(role: EventRole) {
    setEditingRole(role);
    setRoleOpen(true);
  }

  function openNewResponsibility() {
    setEditingResponsibility(undefined);
    setResponsibilityOpen(true);
  }

  function openResponsibility(task: Responsibility) {
    setEditingResponsibility(task);
    setResponsibilityOpen(true);
  }

  const memberCount = getEventMembers(state, event.id).length;
  const workCount = state.responsibilities.filter((item) => item.eventId === event.id && item.status !== "done").length;
  const guestCount = state.guests.filter((guest) => guest.eventId === event.id).reduce((n, guest) => n + guest.partySize, 0);

  return (
    <main className="page">
      <Link className="back-link" href="/"><ArrowLeft className="icon" /> All plans</Link>
      <EventHero event={event} onInvite={() => setInviteOpen(true)} onEdit={() => setEditOpen(true)} />
      <div className="tabs" role="tablist" aria-label="Event workspace">
        <button type="button" role="tab" aria-selected={tab === "overview"} className={`tab${tab === "overview" ? " is-active" : ""}`} onClick={() => setTab("overview")}><CalendarDays className="icon" style={{ width: 12, height: 12, display: "inline", marginRight: 5 }} />Overview</button>
        <button type="button" role="tab" aria-selected={tab === "day"} className={`tab${tab === "day" ? " is-active" : ""}`} onClick={() => setTab("day")}><Clock className="icon" style={{ width: 12, height: 12, display: "inline", marginRight: 5 }} />The day</button>
        <button type="button" role="tab" aria-selected={tab === "guests"} className={`tab${tab === "guests" ? " is-active" : ""}`} onClick={() => setTab("guests")}><UserRound className="icon" style={{ width: 12, height: 12, display: "inline", marginRight: 5 }} />Guests <span className="tab-badge">{guestCount}</span></button>
        <button type="button" role="tab" aria-selected={tab === "people"} className={`tab${tab === "people" ? " is-active" : ""}`} onClick={() => setTab("people")}><Users className="icon" style={{ width: 12, height: 12, display: "inline", marginRight: 5 }} />People &amp; roles <span className="tab-badge">{memberCount}</span></button>
        <button type="button" role="tab" aria-selected={tab === "responsibilities"} className={`tab${tab === "responsibilities" ? " is-active" : ""}`} onClick={() => setTab("responsibilities")}><ListChecks className="icon" style={{ width: 12, height: 12, display: "inline", marginRight: 5 }} />Responsibilities <span className="tab-badge">{workCount}</span></button>
        <button type="button" role="tab" aria-selected={tab === "activity"} className={`tab${tab === "activity" ? " is-active" : ""}`} onClick={() => setTab("activity")}>Activity</button>
        <button type="button" role="tab" aria-selected={tab === "settings"} className={`tab${tab === "settings" ? " is-active" : ""}`} onClick={() => setTab("settings")}><Settings className="icon" style={{ width: 12, height: 12, display: "inline", marginRight: 5 }} />Settings</button>
      </div>

      {tab === "overview" ? <OverviewTab event={event} onInvite={() => setInviteOpen(true)} onEdit={() => setEditOpen(true)} onOpenPeople={() => setTab("people")} onOpenResponsibilities={() => setTab("responsibilities")} /> : null}
      {tab === "day" ? <DayTab event={event as JollimoEvent} /> : null}
      {tab === "guests" ? <GuestsTab event={event as JollimoEvent} /> : null}
      {tab === "people" ? <PeopleTab event={event} onInvite={() => setInviteOpen(true)} onEditMember={setMemberRoles} onNewRole={openNewRole} onEditRole={openRole} /> : null}
      {tab === "responsibilities" ? <ResponsibilitiesTab event={event} onNew={openNewResponsibility} onEdit={openResponsibility} /> : null}
      {tab === "activity" ? <ActivityTab event={event} /> : null}
      {tab === "settings" ? <SettingsTab event={event} onEdit={() => setEditOpen(true)} /> : null}

      <EventFormModal open={editOpen} onClose={() => setEditOpen(false)} event={event as JollimoEvent} />
      <InviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} eventId={event.id} />
      <RoleModal open={roleOpen} onClose={() => { setRoleOpen(false); setEditingRole(undefined); }} eventId={event.id} role={editingRole} />
      <MemberRolesModal open={Boolean(memberRoles)} onClose={() => setMemberRoles(null)} member={memberRoles} />
      <ResponsibilityModal open={responsibilityOpen} onClose={() => { setResponsibilityOpen(false); setEditingResponsibility(undefined); }} event={event} responsibility={editingResponsibility} />
    </main>
  );
}
