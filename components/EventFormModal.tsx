"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { useApp, type EventInput } from "@/lib/store";
import { todayISO } from "@/lib/dates";
import { ACCENTS, type JollimoEvent } from "@/lib/types";
import { TEMPLATES } from "@/lib/templates";
import { Modal } from "./Modal";
import { useToast } from "./ToastProvider";

const TIMEZONES = [
  "Europe/London",
  "Europe/Lisbon",
  "Europe/Paris",
  "Asia/Singapore",
  "America/New_York",
  "America/Los_Angeles",
];

function inputFromEvent(event?: JollimoEvent, timezone = "Europe/London"): EventInput {
  return {
    title: event?.title ?? "",
    summary: event?.summary ?? "",
    location: event?.location ?? "",
    dateMode: event?.dateMode ?? "single",
    startDate: event?.startDate ?? todayISO(),
    endDate: event?.endDate ?? todayISO(),
    startTime: event?.startTime || "18:00",
    endTime: event?.endTime || "22:00",
    allDay: event?.allDay ?? true,
    timezone: event?.timezone ?? timezone,
    accent: event?.accent ?? ACCENTS[0],
  };
}

export function EventFormModal({
  open,
  onClose,
  event,
}: {
  open: boolean;
  onClose: () => void;
  event?: JollimoEvent;
}) {
  const { createEvent, updateEvent, applyTemplate, currentProfile } = useApp();
  const { notify } = useToast();
  const router = useRouter();
  const [form, setForm] = useState<EventInput>(() => inputFromEvent(event, currentProfile.timezone));
  const [templateId, setTemplateId] = useState("blank");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(inputFromEvent(event, currentProfile.timezone));
    setError("");
    setSaving(false);
  }, [open, event, currentProfile.timezone]);

  function update<K extends keyof EventInput>(key: K, value: EventInput[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  async function submit(formEvent: React.FormEvent) {
    formEvent.preventDefault();
    setError("");
    setSaving(true);
    if (event) {
      const result = await updateEvent(event.id, form);
      if (!result.ok) {
        setError(result.error);
        setSaving(false);
        return;
      }
      notify("Plan updated.");
      onClose();
      setSaving(false);
      return;
    }
    if (!form.title.trim()) {
      setError("Give the plan a title.");
      setSaving(false);
      return;
    }
    if (form.dateMode === "range" && form.endDate < form.startDate) {
      setError("The end date must be on or after the start date.");
      setSaving(false);
      return;
    }
    if (!form.allDay && form.dateMode === "single" && form.endTime <= form.startTime) {
      setError("The end time must be after the start time.");
      setSaving(false);
      return;
    }
    // With a template, the workspace is reloaded once after both writes rather than twice.
    const result = await createEvent(form, { reload: templateId === "blank" });
    if (!result.ok || !result.id) {
      setError(result.ok ? "The plan could not be opened." : result.error);
      setSaving(false);
      return;
    }
    if (templateId !== "blank") {
      const applied = await applyTemplate(result.id, templateId);
      if (!applied.ok) notify(applied.error, "error");
    }
    notify("Plan created.");
    onClose();
    router.push(`/e/${result.id}`);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={event ? "Edit this plan" : "A new plan"}
      description={event ? "Change the shape of the plan. Everyone will see the update." : "Start with the date shape. You can add people and roles next."}
      size="wide"
    >
      <form className="form-stack" onSubmit={submit}>
        {error ? <div className="form-error" role="alert">{error}</div> : null}

        {/* A blank plan is the hardest screen in the product. These carry the roles and the jobs a plan of this kind
            always needs, each dated from the day — so the list arrives in the right order, and a date change moves
            all of it. */}
        {event ? null : (
          <fieldset className="template-picker">
            <legend>Start from</legend>
            <div className="template-grid">
              {TEMPLATES.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  className={`template-option${templateId === template.id ? " is-active" : ""}`}
                  aria-pressed={templateId === template.id}
                  onClick={() => {
                    setTemplateId(template.id);
                    // A template's jobs are dated from the plan's first day, so applying one to a plan dated today
                    // produces a list that is entirely overdue. Nudge the date forward when the person has not chosen
                    // one yet — the date is the first thing they would set anyway.
                    if (template.jobs.length && (!form.startDate || form.startDate === todayISO())) {
                      const later = new Date(`${todayISO()}T00:00:00Z`);
                      later.setUTCDate(later.getUTCDate() + 56);
                      const iso = later.toISOString().slice(0, 10);
                      setForm((previous) => ({ ...previous, startDate: iso, endDate: iso }));
                    }
                  }}
                >
                  <strong>{template.name}</strong>
                  <span>{template.blurb}</span>
                  {template.jobs.length > 0 ? (
                    <em>
                      {template.roles.length} roles · {template.jobs.length} jobs, dated from the day
                    </em>
                  ) : (
                    <em>Nothing but the plan</em>
                  )}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <div className="form-grid">
          <label className="field span-2">
            <span>Plan name <em>required</em></span>
            <input
              className="input"
              value={form.title}
              onChange={(e) => update("title", e.target.value)}
              placeholder="e.g. Mum’s 70th"
              autoFocus
              maxLength={80}
            />
          </label>
          <label className="field span-2">
            <span>One-line summary</span>
            <input
              className="input"
              value={form.summary}
              onChange={(e) => update("summary", e.target.value)}
              placeholder="What is this plan for?"
              maxLength={180}
            />
          </label>
          <label className="field span-2">
            <span>Location</span>
            <input
              className="input"
              value={form.location}
              onChange={(e) => update("location", e.target.value)}
              placeholder="A place, an address, or “to be decided”"
              maxLength={120}
            />
          </label>
        </div>

        <div className="field">
          <span>Date shape</span>
          <div className="segmented-control" role="group" aria-label="Date shape">
            <button
              type="button"
              className={form.dateMode === "single" ? "is-active" : ""}
              onClick={() => update("dateMode", "single")}
            >
              Single date
            </button>
            <button
              type="button"
              className={form.dateMode === "range" ? "is-active" : ""}
              onClick={() => update("dateMode", "range")}
            >
              Date range
            </button>
          </div>
        </div>

        <div className="form-grid">
          <label className="field">
            <span>{form.dateMode === "range" ? "Start date" : "Date"} <em>required</em></span>
            <input
              className="input"
              type="date"
              value={form.startDate}
              onChange={(e) => {
                update("startDate", e.target.value);
                if (form.dateMode === "single" || !form.endDate || form.endDate < e.target.value) {
                  update("endDate", e.target.value);
                }
              }}
            />
          </label>
          {form.dateMode === "range" ? (
            <label className="field">
              <span>End date <em>required</em></span>
              <input
                className="input"
                type="date"
                min={form.startDate}
                value={form.endDate}
                onChange={(e) => update("endDate", e.target.value)}
              />
            </label>
          ) : (
            <label className="field">
              <span>Timezone</span>
              <select className="select" value={form.timezone} onChange={(e) => update("timezone", e.target.value)}>
                {TIMEZONES.map((zone) => <option key={zone} value={zone}>{zone.replace("_", " ")}</option>)}
              </select>
            </label>
          )}
        </div>

        {form.dateMode === "range" ? (
          <label className="field">
            <span>Timezone</span>
            <select className="select" value={form.timezone} onChange={(e) => update("timezone", e.target.value)}>
              {TIMEZONES.map((zone) => <option key={zone} value={zone}>{zone.replace("_", " ")}</option>)}
            </select>
          </label>
        ) : null}

        <label className="check-row" style={{ padding: 0 }}>
          <input type="checkbox" checked={form.allDay} onChange={(e) => update("allDay", e.target.checked)} />
          <span>All day. Turn this off to add start and end times.</span>
        </label>

        {!form.allDay ? (
          <div className="form-grid">
            <label className="field">
              <span>Start time</span>
              <input className="input" type="time" value={form.startTime} onChange={(e) => update("startTime", e.target.value)} />
            </label>
            <label className="field">
              <span>End time</span>
              <input className="input" type="time" value={form.endTime} onChange={(e) => update("endTime", e.target.value)} />
            </label>
          </div>
        ) : null}

        <div className="field">
          <span>Accent</span>
          <div className="swatches">
            {ACCENTS.map((accent) => (
              <button
                key={accent}
                type="button"
                className={`swatch${form.accent === accent ? " is-active" : ""}`}
                style={{ "--sw": accent } as React.CSSProperties}
                onClick={() => update("accent", accent)}
                aria-label={`Use ${accent} as the plan accent`}
                aria-pressed={form.accent === accent}
              />
            ))}
          </div>
        </div>

        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <CalendarDays className="icon" />
            {saving
              ? templateId !== "blank" && !event
                ? "Building your plan…"
                : "Saving…"
              : event
                ? "Save changes"
                : "Create plan"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
