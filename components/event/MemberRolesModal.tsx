"use client";

import { useEffect, useMemo, useState } from "react";
import { getRoles } from "@/lib/permissions";
import { useApp } from "@/lib/store";
import type { EventMember } from "@/lib/types";
import { Modal } from "../Modal";
import { RolePill } from "../RolePill";
import { useToast } from "../ToastProvider";

export function MemberRolesModal({
  open,
  onClose,
  member,
}: {
  open: boolean;
  onClose: () => void;
  member: EventMember | null;
}) {
  const { state, updateMemberRoles } = useApp();
  const { notify } = useToast();
  const roles = useMemo(() => (member ? getRoles(state, member.eventId) : []), [state, member]);
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [primary, setPrimary] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !member) return;
    setRoleIds(member.roleIds);
    setPrimary(member.primaryRoleId);
    setError("");
  }, [open, member]);

  if (!member) return null;
  const memberId = member.id;
  const event = state.events.find((item) => item.id === memberId);
  const isOwner = event?.ownerId === member.profileId;
  const profile = state.profiles.find((item) => item.id === member.profileId);

  function toggle(roleId: string, isOwnerRole: boolean) {
    if (isOwner && isOwnerRole) return;
    setRoleIds((current) => {
      const next = current.includes(roleId) ? current.filter((id) => id !== roleId) : [...current, roleId];
      if (!next.includes(primary)) setPrimary(next[0] ?? "");
      return next;
    });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const result = await updateMemberRoles(memberId, roleIds, primary);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    notify("Role access updated.");
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title={`Roles for ${profile?.name ?? "organiser"}`} description="Permissions are the union of every role. One role is shown as the primary.">
      <form className="form-stack" onSubmit={submit}>
        {error ? <div className="form-error" role="alert">{error}</div> : null}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {roles.map((role) => {
            const selected = roleIds.includes(role.id);
            return (
              <label key={role.id} className="check-row" style={{ border: "1px solid var(--line)", borderRadius: 8, padding: "9px 10px", background: selected ? "var(--olive-100)" : "var(--paper)", alignItems: "center" }}>
                <input
                  type="checkbox"
                  checked={selected}
                  disabled={role.isOwner}
                  onChange={() => toggle(role.id, role.isOwner)}
                />
                <RolePill role={role} />
                <span style={{ marginLeft: "auto", fontSize: 8.5 }}>{role.capabilities.length} permissions</span>
              </label>
            );
          })}
        </div>
        <label className="field">
          <span>Primary role</span>
          <select className="select" value={primary} onChange={(e) => setPrimary(e.target.value)}>
            {roles.filter((role) => roleIds.includes(role.id)).map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
          </select>
        </label>
        <p className="form-hint">The owner keeps the Owner role. Transfer ownership from the People tab instead of assigning it directly.</p>
        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={!roleIds.length}>Save roles</button>
        </div>
      </form>
    </Modal>
  );
}
