"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { useApp } from "@/lib/store";
import { CAPABILITIES, ROLE_COLORS, type Capability, type EventRole } from "@/lib/types";
import { Modal } from "../Modal";
import { useToast } from "../ToastProvider";

export function RoleModal({
  open,
  onClose,
  eventId,
  role,
}: {
  open: boolean;
  onClose: () => void;
  eventId: string;
  role?: EventRole;
}) {
  const { createRole, updateRole, deleteRole } = useApp();
  const { notify } = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState<string>(ROLE_COLORS[0]);
  const [capabilities, setCapabilities] = useState<Capability[]>(["view_event"]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(role?.name ?? "");
    setDescription(role?.description ?? "");
    setColor(role?.color ?? ROLE_COLORS[0]);
    setCapabilities(role?.capabilities ?? ["view_event"]);
    setError("");
  }, [open, role]);

  function toggle(capability: Capability) {
    setCapabilities((current) =>
      current.includes(capability) ? current.filter((item) => item !== capability) : [...current, capability],
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const input = { name, description, color, capabilities };
    const result = await (role ? updateRole(role.id, input) : createRole(eventId, input));
    if (!result.ok) {
      setError(result.error);
      return;
    }
    notify(role ? "Role updated." : "Role created.");
    onClose();
  }

  async function remove() {
    if (!role) return;
    if (!window.confirm(`Delete the ${role.name} role? This cannot be undone.`)) return;
    const result = await deleteRole(role.id);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    notify("Role deleted.");
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={role ? "Edit role" : "A new role"}
      description="A role is a named bundle of permissions. Keep it clear enough that everyone knows what it can do."
      size="wide"
    >
      <form className="form-stack" onSubmit={submit}>
        {error ? <div className="form-error" role="alert">{error}</div> : null}
        <div className="form-grid">
          <label className="field">
            <span>Role name <em>required</em></span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="e.g. Catering lead" autoFocus />
          </label>
          <div className="field">
            <span>Colour</span>
            <div className="swatches">
              {ROLE_COLORS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`swatch${color === value ? " is-active" : ""}`}
                  style={{ "--sw": value } as React.CSSProperties}
                  onClick={() => setColor(value)}
                  aria-label={`Use ${value}`}
                  aria-pressed={color === value}
                />
              ))}
            </div>
          </div>
          <label className="field span-2">
            <span>Description</span>
            <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={160} placeholder="What does this role own?" />
          </label>
        </div>

        <div className="field">
          <span>Capabilities</span>
          <div className="role-grid" style={{ gap: 4 }}>
            {CAPABILITIES.filter((capability) => capability.id !== "delete_event").map((capability) => (
              <label className="check-row" key={capability.id}>
                <input
                  type="checkbox"
                  checked={capabilities.includes(capability.id)}
                  onChange={() => toggle(capability.id)}
                />
                <span><strong style={{ color: "var(--olive-900)", display: "block", fontSize: 14 }}>{capability.label}</strong><span style={{ fontSize: 13 }}>{capability.description}</span></span>
              </label>
            ))}
          </div>
          <p className="form-hint">Owner-only transfer and delete are never delegated to custom roles.</p>
        </div>

        <div className="form-actions" style={{ justifyContent: "space-between" }}>
          <div>
            {/* The Owner role is fixed: its capabilities are the whole vocabulary, and removing it would leave the
                plan without an accountable person. Ownership moves by transferring the plan, not by deleting a
                role — so the control is not offered, and the sentence says where to go instead. */}
            {role && !role.isOwner ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={remove} style={{ color: "var(--terra)" }}><Trash2 className="icon" /> Delete role</button>
            ) : role?.isOwner ? (
              <p className="form-hint" style={{ margin: 0 }}>The Owner role is fixed. To move ownership, make somebody else the owner from their row in People.</p>
            ) : null}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">{role ? "Save role" : "Create role"}</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
