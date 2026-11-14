"use client";

import { Archive, CalendarPlus, Download, Pencil, RotateCcw, Share2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { buildIcs } from "@/lib/ics";
import { eventAddress, slugify } from "@/lib/urls";
import { getCapabilities } from "@/lib/permissions";
import type { JollimoEvent } from "@/lib/types";
import { useToast } from "../ToastProvider";

function normalise(value: string): string {
  return value.toLowerCase().replace(/[‘`'"]/g, "").replace(/\s+/g, " ").trim();
}

export function SettingsTab({
  event,
  onEdit,
}: {
  event: JollimoEvent;
  onEdit: () => void;
}) {
  const { state, currentProfile, archiveEvent, restoreEvent, deleteEvent, updateEventSlug, setEventPublic } = useApp();
  const [address, setAddress] = useState(event.slug || slugify(event.title));
  const [savingAddress, setSavingAddress] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [savingShare, setSavingShare] = useState(false);
  const { notify } = useToast();
  const router = useRouter();
  const caps = getCapabilities(state, event.id, currentProfile.id);
  const owner = state.profiles.find((profile) => profile.id === event.ownerId);

  /**
   * The plan as a calendar file, built here rather than fetched.
   *
   * A server route would need the session, and the session lives in localStorage — which an anchor click does not send.
   * Building it in the browser also means it works on a phone with no signal, which is when somebody is most likely to
   * want the day in their calendar.
   */
  function downloadCalendar() {
    const ics = buildIcs({
      slug: event.slug,
      title: event.title,
      summary: event.summary ?? null,
      location: event.location ?? null,
      startDate: event.startDate,
      endDate: event.endDate ?? event.startDate,
      startTime: event.startTime ?? null,
      endTime: event.endTime ?? null,
      timeZone: event.timezone,
      allDay: event.allDay,
      tasks: state.tasks
        .filter((task) => task.eventId === event.id)
        .map((task) => {
          const member = state.members.find((item) => item.id === task.ownerMemberId);
          const profile = member ? state.profiles.find((item) => item.id === member.profileId) : undefined;
          return {
            title: task.title,
            startsAt: task.startsAt,
            endsAt: task.endsAt,
            kind: task.kind,
            owner: profile?.name ?? null,
          };
        }),
    });
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${event.slug}.ics`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    notify("Calendar file downloaded.");
  }

  function exportJson() {
    if (!caps.has("export_event")) {
      notify("You do not have permission to export this event.", "error");
      return;
    }
    const packet = {
      exportedAt: new Date().toISOString(),
      event,
      roles: state.roles.filter((role) => role.eventId === event.id),
      members: state.members
        .filter((member) => member.eventId === event.id)
        .map((member) => ({ ...member, profile: state.profiles.find((profile) => profile.id === member.profileId) })),
      responsibilities: state.responsibilities.filter((item) => item.eventId === event.id),
      activities: state.activities.filter((item) => item.eventId === event.id),
    };
    const blob = new Blob([JSON.stringify(packet, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${event.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "jollimo-event"}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    notify("Event exported as JSON.");
  }

  async function archive() {
    const wasArchived = event.status === "archived";
    if (!window.confirm(wasArchived ? "Restore this event to your plans?" : "Archive this event? It will leave the surface but stay searchable in the demo data.")) return;
    const result = await (wasArchived ? restoreEvent(event.id) : archiveEvent(event.id));
    if (!result.ok) notify(result.error, "error");
    else notify(wasArchived ? "Event restored." : "Event archived.");
  }

  async function remove() {
    if (event.ownerId !== currentProfile.id) {
      notify("Only the owner can delete this event.", "error");
      return;
    }
    // No prompt here: the page asked already, and asked in a way that can actually be answered.
    const result = await deleteEvent(event.id);
    if (!result.ok) {
      notify(result.error, "error");
      return;
    }
    notify("Event deleted.");
    router.push("/");
  }

  return (
    <div className="stack">
      {/* THE ADDRESS. A plan is /e/christmas rather than /e/29124c4e-0591-…, and the person who owns it chooses
          the word. Changing it here never breaks an old link: the uuid keeps resolving, and the field shows what
          will be saved before it is saved. */}
      <section className="card">
        <div className="card-head">
          <div><p className="micro">Address</p><h2>Where this plan lives.</h2></div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(eventAddress(event));
                notify("Address copied.");
              } catch {
                notify("Your browser would not let the clipboard be written.", "error");
              }
            }}
          >
            Copy link
          </button>
        </div>
        <div className="settings-row" style={{ alignItems: "flex-end", gap: 10, flexWrap: "wrap" }}>
          <label className="field" style={{ flex: "1 1 260px", margin: 0 }}>
            <span>jollimo.com/e/</span>
            <input
              className="input"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              onBlur={() => setAddress(slugify(address))}
              placeholder={slugify(event.title) || "address"}
              disabled={!caps.has("edit_event")}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
            />
          </label>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={savingAddress || !address || address === event.slug}
            onClick={async () => {
              setSavingAddress(true);
              const result = await updateEventSlug(event.id, address);
              setSavingAddress(false);
              if (!result.ok) {
                notify(result.error, "error");
                return;
              }
              setAddress(slugify(address));
              notify("Address updated. Old links still work.");
            }}
          >
            {savingAddress ? "Saving…" : "Save address"}
          </button>
        </div>
        <p className="form-hint" style={{ marginTop: 8 }}>
          Assigned from the title when the plan was made. Change it and this becomes the link people use — the
          previous address keeps resolving, and reaching an old link never lands on nothing.
        </p>
      </section>

      {/* SHARING. The reason people send a plan to anybody is so that the anybody can read it — and until now that
          meant creating an account and losing the page. A plan can now be readable by link, and the card is
          explicit about what that does and does not expose. */}
      <section className="card">
        <div className="card-head">
          <div><p className="micro">Sharing</p><h2>Anyone with the link can read it.</h2></div>
          <span className={`tag ${event.publicRead ? "tag-gold" : ""}`}>{event.publicRead ? "Shared" : "Private"}</span>
        </div>
        <div className="settings-row">
          <div className="settings-copy">
            <strong>Read-only link</strong>
            <span>
              {event.publicRead
                ? "Anybody with the link can see the plan, its people and the work. They cannot change anything, and no email address is ever shown."
                : "The plan is private. Turn this on to let somebody read it without an account — an older relative, a client, a co-host who refuses to sign up for things."}
            </span>
          </div>
          <button
            type="button"
            className={`btn ${event.publicRead ? "btn-outline" : "btn-primary"} btn-sm`}
            disabled={!caps.has("edit_event") || savingShare}
            onClick={async () => {
              setSavingShare(true);
              const result = await setEventPublic(event.id, !event.publicRead);
              setSavingShare(false);
              if (!result.ok) {
                notify(result.error, "error");
                return;
              }
              notify(event.publicRead ? "Sharing stopped. The link stops working now." : "Shared. Anybody with the link can read it.");
            }}
          >
            <Share2 className="icon" /> {savingShare ? "Saving…" : event.publicRead ? "Stop sharing" : "Share read-only"}
          </button>
        </div>
        {event.publicRead ? (
          <div className="settings-row">
            <div className="settings-copy">
              <strong>The link</strong>
              <span className="mono-copy">{eventAddress({ id: event.id, slug: event.slug }).replace(/\/e\//, "/p/")}</span>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(eventAddress({ id: event.id, slug: event.slug }).replace(/\/e\//, "/p/"));
                    notify("Link copied.");
                  } catch {
                    notify("Your browser would not let the clipboard be written.", "error");
                  }
                }}
              >
                Copy link
              </button>
              <Link className="btn btn-ghost btn-sm" href={`/p/${event.slug || event.id}`} target="_blank">
                Open
              </Link>
            </div>
          </div>
        ) : null}
      </section>

      <section className="card">
        <div className="card-head">
          <div><p className="micro">Details</p><h2>Dates, place and owner.</h2></div>
          {caps.has("edit_event") ? <button type="button" className="btn btn-outline btn-sm" onClick={onEdit}><Pencil className="icon" /> Edit plan</button> : null}
        </div>
        <div className="settings-list">
          <div className="settings-row"><div className="settings-copy"><strong>Date shape</strong><span>{event.dateMode === "range" ? "Date range" : "Single date"} · {event.allDay ? "All day" : `${event.startTime}–${event.endTime}`}</span></div><span className="tag">{event.timezone.replace("_", " ")}</span></div>
          <div className="settings-row"><div className="settings-copy"><strong>Owner</strong><span>{owner?.name ?? "Unknown"} · {owner?.email ?? ""}</span></div><span className="tag tag-gold">Owner</span></div>
          <div className="settings-row"><div className="settings-copy"><strong>Visibility</strong><span>Invite-only. Only organisers on this event can open it.</span></div><span className="tag">Private</span></div>
        </div>
      </section>

      <section className="card">
        <div className="card-head"><div><p className="micro">Price</p><h2>Free while it is in beta.</h2></div><span className="tag tag-gold">£0</span></div>
        <p>No card, no tiers to compare, no trial that expires. When paid plans arrive you will be told before anything is charged.</p>
        <div className="settings-row" style={{ marginTop: 8 }}>
          <div className="settings-copy"><strong>Payment</strong><span>Nothing to pay. Card details are not collected in the beta.</span></div>
          <Link className="btn btn-outline btn-sm" href="/billing">View billing</Link>
        </div>
      </section>

      <section className="card">
        <div className="card-head"><div><p className="micro">Data</p><h2>Take the plan with you.</h2></div></div>
        <p>Download the plan, its roles, people, work and history as one JSON file. Email addresses are included, so keep it private.</p>
        <button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 12 }} onClick={exportJson} disabled={!caps.has("export_event")}><Download className="icon" /> Export this plan (JSON)</button>
        {/* THE CALENDAR IS THE OTHER HALF OF "TAKE IT WITH YOU" — and the half people actually use. */}
        <p style={{ marginTop: 18 }}>
          Or add it to your calendar: the date, the place, and everything with a time. One file every calendar app
          understands, and it updates nothing else — it is a copy, not a subscription.
        </p>
        {/* Built in the browser rather than fetched: Supabase keeps its session in localStorage, which an anchor click
            does not send, so a server route would refuse the very person looking at the plan. */}
        <button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 12 }} onClick={downloadCalendar}>
          <CalendarPlus className="icon" /> Add to calendar (.ics)
        </button>
      </section>

      <section className="card danger-zone">
        <div className="card-head"><div><p className="micro">Danger zone</p><h2>Archive or remove.</h2></div></div>
        <div className="settings-row">
          <div className="settings-copy"><strong>{event.status === "archived" ? "Restore this event" : "Archive this event"}</strong><span>{event.status === "archived" ? "Bring it back to your plans." : "It leaves the surface but remains in the local data."}</span></div>
          <button type="button" className="btn btn-outline btn-sm" onClick={archive} disabled={!caps.has("edit_event")}>{event.status === "archived" ? <RotateCcw className="icon" /> : <Archive className="icon" />} {event.status === "archived" ? "Restore" : "Archive"}</button>
        </div>
        <div className="settings-row">
          <div className="settings-copy">
            <strong>Delete this event</strong>
            <span>
              {event.ownerId === currentProfile.id
                ? "Permanent. Roles, people, responsibilities and activity go with it."
                : `Only the owner can delete this plan. ${owner?.name ?? "The owner"} owns it.`}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => { setConfirming(true); setTyped(""); }}
            disabled={event.ownerId !== currentProfile.id || confirming}
          >
            <Trash2 className="icon" /> Delete
          </button>
        </div>

        {/* A WINDOW PROMPT WAS THE WRONG DOOR.
            Deleting asked for the exact title in a browser prompt, and the exact title contains a typographic
            apostrophe: "Mum’s 70th" cannot be typed on most keyboards, so the check could never be satisfied.
            A blocked prompt returns nothing at all, and either way the button looked broken rather than careful.
            This asks in the page, ignores case, spacing and which apostrophe somebody used, and says what is
            about to happen before it happens. */}
        {confirming ? (
          <div className="delete-confirm">
            <p className="micro">Type the plan’s name to confirm</p>
            <div className="delete-confirm-row">
              <input
                className="input"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={event.title}
                aria-label={`Type ${event.title} to confirm deletion`}
                autoFocus
              />
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={normalise(typed) !== normalise(event.title)}
                onClick={async () => {
                  setConfirming(false);
                  await remove();
                }}
              >
                Delete for ever
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirming(false)}>
                Keep it
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
