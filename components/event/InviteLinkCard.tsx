"use client";

import { useMemo, useState } from "react";
import { Link2, Plus, Trash2 } from "lucide-react";
import { getCapabilities, getRoles, whoCan } from "@/lib/permissions";
import { useApp } from "@/lib/store";
import type { JollimoEvent } from "@/lib/types";
import { GuardedAction } from "./GuardedAction";
import { useToast } from "../ToastProvider";

// INVITE BY LINK.
//
// The invitation without the postman. Pick a role, get a link, send it however you already talk to that person. They
// open it, sign in (or make an account in ten seconds), and they are on the plan with that role.
//
// Revocation is immediate and total: a revoked link answers exactly like an unknown one, so somebody removed from a
// plan learns nothing from the link they were sent.
export function InviteLinkCard({ event }: { event: JollimoEvent }) {
  const { state, currentProfile, createInviteLink, revokeInviteLink } = useApp();
  const { notify } = useToast();
  const caps = getCapabilities(state, event.id, currentProfile.id);
  const canManage = caps.has("manage_people");

  const roles = getRoles(state, event.id).filter((role) => !role.isOwner);
  const [roleId, setRoleId] = useState(roles[0]?.id ?? "");
  const [busy, setBusy] = useState(false);

  const links = useMemo(
    () => state.inviteLinks.filter((link) => link.eventId === event.id && !link.revokedAt),
    [state.inviteLinks, event.id],
  );

  function urlFor(token: string) {
    return typeof window === "undefined" ? `/j/${token}` : `${window.location.origin}/j/${token}`;
  }

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <p className="micro">Invite by link</p>
          <h2>{links.length ? `${links.length} active ${links.length === 1 ? "link" : "links"}.` : "No links yet."}</h2>
        </div>
        <GuardedAction
          allowed={canManage && Boolean(roleId)}
          why={`Only ${whoCan(state, event.id, "manage_people")} can make invitation links.`}
          onClick={async () => {
            setBusy(true);
            const result = await createInviteLink(event.id, roleId);
            setBusy(false);
            if (!result.ok) {
              notify(result.error, "error");
              return;
            }
            const token = (result as { link?: string }).link;
            if (token) {
              try {
                await navigator.clipboard.writeText(urlFor(token));
                notify("Invitation link copied. Send it to whoever is helping.");
              } catch {
                notify("Link made. Copy it from the list below.");
              }
            }
          }}
          className="btn btn-primary btn-sm"
        >
          <Plus className="icon" /> {busy ? "Making…" : "New link"}
        </GuardedAction>
      </div>

      <p className="form-hint" style={{ marginTop: 0 }}>
        A link grants one role when it is opened. It works for somebody who does not have an account yet — they make one
        in ten seconds and land on the plan. Revoke it and it stops working immediately.
      </p>

      {canManage ? (
        <label className="field" style={{ marginTop: 10, maxWidth: 320 }}>
          <span>Role this link grants</span>
          <select className="select" value={roleId} onChange={(e) => setRoleId(e.target.value)}>
            {roles.map((role) => (
              <option key={role.id} value={role.id}>{role.name}</option>
            ))}
          </select>
        </label>
      ) : null}

      {links.length ? (
        <ul className="link-list">
          {links.map((link) => {
            const role = roles.find((item) => item.id === link.roleId);
            return (
              <li key={link.id}>
                <div className="link-copy">
                  <strong>{role?.name ?? "Unknown role"}</strong>
                  <span className="mono-copy">{urlFor(link.token)}</span>
                </div>
                <div className="link-actions">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(urlFor(link.token));
                        notify("Link copied.");
                      } catch {
                        notify("Your browser would not let the clipboard be written.", "error");
                      }
                    }}
                  >
                    <Link2 className="icon" /> Copy
                  </button>
                  {canManage ? (
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      aria-label={`Revoke the ${role?.name ?? "role"} link`}
                      onClick={async () => {
                        const result = await revokeInviteLink(link.id);
                        if (!result.ok) notify(result.error, "error");
                        else notify("Link revoked. It stops working now.");
                      }}
                    >
                      <Trash2 className="icon" />
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
