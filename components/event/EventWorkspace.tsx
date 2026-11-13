"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays, Clock, ListChecks, Settings, Users } from "lucide-react";
import { getCapabilities, getMember } from "@/lib/permissions";
import { useApp } from "@/lib/store";
import type { EventMember, EventRole, JollimoEvent, Responsibility } from "@/lib/types";
import { EventFormModal } from "../EventFormModal";
import { InviteModal } from "./InviteModal";
import { MemberRolesModal } from "./MemberRolesModal";
import { ResponsibilityModal } from "./ResponsibilityModal";
import { RoleModal } from "./RoleModal";
import { TimeTab } from "./TimeTab";
import { EventHero } from "./EventHero";
import { PeopleTab } from "./PeopleTab";
import { PlanTab } from "./PlanTab";
import { ArcRail } from "./ArcRail";
import { computeArc, currentStep, planHealth, yourNext } from "@/lib/arc";
import { todayISO } from "@/lib/dates";
import { ResponsibilitiesTab } from "./ResponsibilitiesTab";
import { SettingsTab } from "./SettingsTab";

// FIVE DOORS, NOT SEVEN.
//
// The plan used to have seven tabs of equal weight, the first of which summarised the other six — so a newcomer read
// the plan twice and still could not see where to act. Activity is now part of the plan's face; the guest list is a
// section of People rather than a navigation item of its own; and "Responsibilities" is called what it is, work.
//
// The badges are gone with it: "Guests 0", "People 3", "Responsibilities 3" were numbers with no unit on a tab that
// already had a word, and every count that matters is now stated with its unit on the screen it belongs to.
export type Tab = "plan" | "work" | "day" | "people" | "settings";

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "plan", label: "Plan", icon: <CalendarDays className="icon" /> },
  { id: "work", label: "Work", icon: <ListChecks className="icon" /> },
  { id: "day", label: "Day", icon: <Clock className="icon" /> },
  { id: "people", label: "People", icon: <Users className="icon" /> },
  { id: "settings", label: "Settings", icon: <Settings className="icon" /> },
];

export function EventWorkspace({ eventId }: { eventId: string }) {
  const { state, currentProfile, currentEvent } = useApp();
  const event = currentEvent(eventId);
  const currentMember = event ? getMember(state, event.id, currentProfile.id) : undefined;
  const [tab, setTab] = useState<Tab>("plan");
  const [editOpen, setEditOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<EventRole | undefined>(undefined);
  const [memberRoles, setMemberRoles] = useState<EventMember | null>(null);
  const [responsibilityOpen, setResponsibilityOpen] = useState(false);
  const [arcReady, setArcReady] = useState(false);
  const [editingResponsibility, setEditingResponsibility] = useState<Responsibility | undefined>(undefined);

  // Commands from the palette, without a page reload: the palette and the plan surface talk through two events so a
  // command can move the page it is already on.
  useEffect(() => {
    function onTab(event: Event) {
      const tab = (event as CustomEvent<{ tab?: Tab }>).detail?.tab;
      if (tab) setTab(tab);
    }
    function onNewJob() {
      setTab("work");
      setEditingResponsibility(undefined);
      setResponsibilityOpen(true);
    }
    window.addEventListener("jollimo:goto-tab", onTab as EventListener);
    window.addEventListener("jollimo:new-job", onNewJob);
    return () => {
      window.removeEventListener("jollimo:goto-tab", onTab as EventListener);
      window.removeEventListener("jollimo:new-job", onNewJob);
    };
  }, []);
  // Deep links into a section: /e/<plan>?tab=work, and ?new=job opens the add dialog. The command palette and any
  // shared link can therefore land somebody in the right place rather than at the top of the plan.
  useEffect(() => {
    if (!event || arcReady) return;
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("tab");
    if (requested && ["plan", "work", "day", "people", "settings"].includes(requested)) setTab(requested as Tab);
    if (params.get("new") === "job") setResponsibilityOpen(true);
    setArcReady(true);
  }, [event, arcReady]);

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

  // Everything the rail and the "for you" strip need, computed from state — nothing stored, so nothing drifts.
  const today = todayISO();
  const arcSteps = computeArc(state, event, today);
  const health = planHealth(state, event, today);
  const mine = yourNext(state, event, currentProfile.id, today);

  return (
    <main className="page">
      <Link className="back-link" href="/"><ArrowLeft className="icon" /> All plans</Link>
      <EventHero event={event} onInvite={() => setInviteOpen(true)} onEdit={() => setEditOpen(true)} />
      <ArcRail
        steps={arcSteps}
        health={health}
        canInvite={getCapabilities(state, event.id, currentProfile.id).has("manage_people")}
        canEdit={getCapabilities(state, event.id, currentProfile.id).has("edit_event")}
        onGo={(target) => {
          if (target === "plan") setEditOpen(true);
          else if (target === "people") setInviteOpen(true);
          else setTab(target);
        }}
      />
      <div className="tabs" role="tablist" aria-label="Plan sections">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`tab${tab === item.id ? " is-active" : ""}`}
            onClick={() => setTab(item.id)}
          >
            <span className="tab-icon">{item.icon}</span>
            {item.label}
          </button>
        ))}
      </div>

      {tab === "plan" ? (
        <PlanTab
          event={event}
          onInvite={() => setInviteOpen(true)}
          onEdit={() => setEditOpen(true)}
          onAddWork={openNewResponsibility}
          onOpenWork={() => setTab("work")}
          onOpenPeople={() => setTab("people")}
          onOpenDay={() => setTab("day")}
          mine={mine}
        />
      ) : null}
      {tab === "work" ? <ResponsibilitiesTab event={event} onNew={openNewResponsibility} onEdit={openResponsibility} /> : null}
      {tab === "day" ? <TimeTab event={event as JollimoEvent} /> : null}
      {tab === "people" ? (
        <PeopleTab
          event={event}
          onInvite={() => setInviteOpen(true)}
          onEditMember={setMemberRoles}
          onNewRole={openNewRole}
          onEditRole={openRole}
        />
      ) : null}
      {tab === "settings" ? <SettingsTab event={event} onEdit={() => setEditOpen(true)} /> : null}

      <EventFormModal open={editOpen} onClose={() => setEditOpen(false)} event={event as JollimoEvent} />
      <InviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} eventId={event.id} />
      <RoleModal open={roleOpen} onClose={() => { setRoleOpen(false); setEditingRole(undefined); }} eventId={event.id} role={editingRole} />
      <MemberRolesModal open={Boolean(memberRoles)} onClose={() => setMemberRoles(null)} member={memberRoles} />
      <ResponsibilityModal open={responsibilityOpen} onClose={() => { setResponsibilityOpen(false); setEditingResponsibility(undefined); }} event={event} responsibility={editingResponsibility} />
    </main>
  );
}
