"use client";

import { Crown, LockKeyhole, Mail, Pencil, Plus, Trash2, UserCog, UserPlus, X } from "lucide-react";
import { getCapabilities, getEventMembers, getMemberRoles, getPrimaryRole, getRoles, whoCan } from "@/lib/permissions";
import { useApp } from "@/lib/store";
import type { EventMember, EventRole, JollimoEvent } from "@/lib/types";
import { Avatar } from "../Avatar";
import { RolePill } from "../RolePill";
import { GuardedAction, WhyLine } from "./GuardedAction";
import { GuestsTab } from "./GuestsTab";
import { InviteLinkCard } from "./InviteLinkCard";
import { useToast } from "../ToastProvider";

export function PeopleTab({
  event,
  onInvite,
  onEditMember,
  onNewRole,
  onEditRole,
}: {
  event: JollimoEvent;
  onInvite: () => void;
  onEditMember: (member: EventMember) => void;
  onNewRole: () => void;
  onEditRole: (role: EventRole) => void;
}) {
  const { state, currentProfile, removeMember, transferOwnership, revokeInvitation } = useApp();
  const { notify } = useToast();
  const caps = getCapabilities(state, event.id, currentProfile.id);
  const canManagePeople = caps.has("manage_people");
  const canManageRoles = caps.has("manage_roles");
  const members = getEventMembers(state, event.id).sort((a, b) => {
    if (a.profileId === event.ownerId) return -1;
    if (b.profileId === event.ownerId) return 1;
    const aName = state.profiles.find((profile) => profile.id === a.profileId)?.name ?? "";
    const bName = state.profiles.find((profile) => profile.id === b.profileId)?.name ?? "";
    return aName.localeCompare(bName);
  });
  const roles = getRoles(state, event.id);
  const pending = (state.invitations ?? []).filter((invitation) =>
    invitation.eventId === event.id
    && !invitation.acceptedAt
    && !invitation.revokedAt
    && new Date(invitation.expiresAt).getTime() > Date.now(),
  );
  const isOwner = event.ownerId === currentProfile.id;

  async function remove(member: EventMember) {
    const profile = state.profiles.find((item) => item.id === member.profileId);
    if (!window.confirm(`Remove ${profile?.name ?? "this organiser"} from the event?`)) return;
    const result = await removeMember(member.id);
    if (!result.ok) {
      notify(result.error, "error");
      return;
    }
    notify("Organiser removed.");
  }

  async function makeOwner(member: EventMember) {
    const profile = state.profiles.find((item) => item.id === member.profileId);
    if (!window.confirm(`Make ${profile?.name ?? "this organiser"} the owner? You will become a co-organiser.`)) return;
    const result = await transferOwnership(event.id, member.id);
    if (!result.ok) {
      notify(result.error, "error");
      return;
    }
    notify("Ownership transferred.");
  }

  async function revoke(invitationId: string, email: string) {
    if (!window.confirm(`Revoke the invitation for ${email}?`)) return;
    const result = await revokeInvitation(invitationId, event.id);
    if (!result.ok) {
      notify(result.error, "error");
      return;
    }
    notify("Invitation revoked.");
  }

  return (
    <div className="stack">
      <section className="card">
        <div className="card-head">
          <div><p className="micro">Organisers</p><h2>{members.length} of 10 · {Math.max(0, 10 - members.length)} places left.</h2></div>
          <GuardedAction
            allowed={canManagePeople}
            why={`Only ${whoCan(state, event.id, "manage_people")} can invite organisers.`}
            onClick={onInvite}
            className="btn btn-primary btn-sm"
          >
            <UserPlus className="icon" /> Invite an organiser
          </GuardedAction>
        </div>
        <div>
          {members.map((member) => {
            const profile = state.profiles.find((item) => item.id === member.profileId);
            if (!profile) return null;
            const memberRoles = getMemberRoles(state, member);
            const primary = getPrimaryRole(state, member);
            const owner = event.ownerId === member.profileId;
            return (
              <div className="member-row" key={member.id}>
                <Avatar profile={profile} size="lg" />
                <div className="member-copy">
                  <strong>{profile.name} {owner ? <span className="tag tag-gold"><Crown className="icon" style={{ width: 9, height: 9, marginRight: 3 }} /> Owner</span> : null}</strong>
                  <span>{profile.email}{member.status === "invited" ? " · Invited" : ""}</span>
                </div>
                <div className="member-roles">
                  {memberRoles.slice(0, 2).map((role) => <RolePill key={role.id} role={role} />)}
                  {memberRoles.length > 2 ? <span className="tag tag-muted">+{memberRoles.length - 2}</span> : null}
                </div>
                <div className="member-actions">
                  {canManagePeople ? (
                    <button type="button" className="icon-btn icon-btn-sm" onClick={() => onEditMember(member)} aria-label={`Edit roles for ${profile.name}`} title="Edit roles">
                      <UserCog className="icon" />
                    </button>
                  ) : null}
                  {isOwner && !owner ? (
                    <button type="button" className="icon-btn icon-btn-sm" onClick={() => makeOwner(member)} aria-label={`Make ${profile.name} owner`} title="Make owner">
                      <Crown className="icon" />
                    </button>
                  ) : null}
                  {canManagePeople && !owner ? (
                    <button type="button" className="icon-btn icon-btn-sm" onClick={() => remove(member)} aria-label={`Remove ${profile.name}`} title="Remove organiser" style={{ color: "var(--terra)" }}>
                      <Trash2 className="icon" />
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
        <WhyLine show={!canManagePeople}>
          Only {whoCan(state, event.id, "manage_people")} can change who is on this plan.
        </WhyLine>
        <p className="form-hint" style={{ marginTop: 11 }}>Up to 10 organisers including the owner. Removing someone with open responsibilities is blocked until their work is reassigned.</p>
      </section>

      {pending.length ? (
        <section className="card">
          <div className="card-head">
            <div><p className="micro">Invitations</p><h2>{pending.length} waiting to be accepted.</h2></div>
          </div>
          <div className="pending-list">
            {pending.map((invitation) => {
              const role = roles.find((item) => item.id === invitation.roleId);
              return (
                <div className="pending-row" key={invitation.id}>
                  <span className="pending-icon"><Mail className="icon" /></span>
                  <div className="pending-copy">
                    <strong>{invitation.email}</strong>
                    <span>{role?.name ?? "No role"} · expires {new Date(invitation.expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
                  </div>
                  <span className="tag">Invited</span>
                  {canManagePeople ? <button type="button" className="icon-btn icon-btn-sm" onClick={() => revoke(invitation.id, invitation.email)} aria-label={`Revoke invitation for ${invitation.email}`}><X className="icon" /></button> : null}
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="card">
        <div className="card-head">
          <div><p className="micro">Roles</p><h2>{roles.length} roles, {roles.reduce((total, role) => total + role.capabilities.length, 0)} permissions between them.</h2></div>
          <GuardedAction
            allowed={canManageRoles}
            why={`Only ${whoCan(state, event.id, "manage_roles")} can change roles.`}
            onClick={onNewRole}
            className="btn btn-outline btn-sm"
          >
            <Plus className="icon" /> New role
          </GuardedAction>
        </div>
        <div className="role-grid">
          {roles.map((role) => (
            <article className="role-card" key={role.id}>
              <div className="role-card-top">
                <RolePill role={role} />
                {role.isOwner ? <span className="tag tag-muted"><LockKeyhole className="icon" style={{ width: 9, height: 9, marginRight: 3 }} /> Fixed</span> : null}
              </div>
              <p>{role.description || "No description yet."}</p>
              <div className="cap-tags">
                {role.capabilities.slice(0, 3).map((capability) => {
                  const label = capability === "view_event" ? "View" : capability === "edit_event" ? "Edit" : capability === "manage_people" ? "People" : capability === "manage_roles" ? "Roles" : capability === "manage_responsibilities" ? "Work" : capability === "update_own" ? "Own work" : capability === "comment" ? "Comment" : capability === "export_event" ? "Export" : "Delete";
                  return <span className="cap-tag" key={capability}>{label}</span>;
                })}
                {role.capabilities.length > 3 ? <span className="cap-tag">+{role.capabilities.length - 3}</span> : null}
              </div>
              {canManageRoles && !role.isOwner ? (
                <div className="role-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => onEditRole(role)}><Pencil className="icon" /> Edit role</button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
        <WhyLine show={!canManageRoles}>
          Only {whoCan(state, event.id, "manage_roles")} can change roles.
        </WhyLine>
        <p className="form-hint" style={{ marginTop: 12 }}>The Owner role cannot be deleted or lose its permissions. Ownership is transferred explicitly from a person’s row.</p>
      </section>

      {/* A guest list and an organiser list are both "who is involved". Splitting them into two navigation items made
          both harder to find, and a guest list is not a mode of the product — it is a section of one screen. */}
      <InviteLinkCard event={event} />

      <GuestsTab event={event} />
    </div>
  );
}
