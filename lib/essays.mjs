// ESSAYS — a steward's long-form question, stored as a private note.
// The prompt is a root note; each reader's essay is a private child note in the
// same unit. Nothing here enters the shared margin or the class field.

import * as store from "./store.mjs";
import { randomUUID } from "node:crypto";

const enc = encodeURIComponent;
const MAX_BODY = 30000;

export async function promptsFor(sectionIds) {
  if (!sectionIds.length) return [];
  const rows = [];
  for (const sectionId of sectionIds) {
    const found = await store.restCall(
      `/notes?tag=eq.essay_prompt&deleted_at=is.null&unit=like.${enc(`essay::${sectionId}::%`)}&select=id,account_id,unit,body,quote,created_at&order=created_at.desc&limit=100`,
    ).catch(() => []);
    rows.push(...found.map((row) => ({ ...row, sectionId })));
  }
  return rows.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

export async function promptById(id) {
  const rows = await store.restCall(`/notes?id=eq.${enc(id)}&tag=eq.essay_prompt&deleted_at=is.null&select=id,account_id,unit,body,quote,created_at&limit=1`).catch(() => []);
  return rows[0] || null;
}

export async function responsesFor(prompt) {
  return store.restCall(
    `/notes?unit=eq.${enc(prompt.unit)}&tag=in.(essay_draft,essay_submitted)&deleted_at=is.null&select=id,account_id,body,tag,created_at&order=created_at.asc&limit=300`,
  ).catch(() => []);
}

export async function responseFor(accountId, prompt) {
  const rows = await store.restCall(
    `/notes?unit=eq.${enc(prompt.unit)}&account_id=eq.${enc(accountId)}&tag=in.(essay_draft,essay_submitted)&deleted_at=is.null&select=id,account_id,body,tag,created_at&limit=1`,
  ).catch(() => []);
  return rows[0] || null;
}

export async function createPrompt({ sectionId, question, due, teacherId }) {
  const text = String(question || "").trim().slice(0, 1200);
  if (text.length < 3) return { ok: false, error: "Write the essay question first." };
  const id = randomUUID();
  const unit = `essay::${sectionId}::${id}`;
  await store.createNote({
    id,
    account_id: teacherId,
    unit,
    from_word: 0,
    to_word: 0,
    quote: String(due || "").slice(0, 20),
    body: text,
    tag: "essay_prompt",
    shared: false,
  });
  return { ok: true, id, unit };
}

export async function saveResponse({ accountId, prompt, body, status }) {
  const text = String(body || "").slice(0, MAX_BODY);
  if (!text.trim()) return { ok: false, error: "The essay is empty." };
  if (!["draft", "submitted"].includes(status)) return { ok: false, error: "Unknown status." };
  const tag = status === "submitted" ? "essay_submitted" : "essay_draft";
  const existing = await responseFor(accountId, prompt);
  if (existing) {
    await store.restCall(`/notes?id=eq.${enc(existing.id)}`, { method: "PATCH", body: { body: text, tag } });
    return { ok: true, id: existing.id, words: text.split(/\s+/).filter(Boolean).length, status };
  }
  const id = randomUUID();
  await store.createNote({
    id,
    account_id: accountId,
    unit: prompt.unit,
    from_word: 0,
    to_word: 0,
    quote: "",
    body: text,
    tag,
    shared: false,
    parent_id: prompt.id,
    thread_id: prompt.id,
  });
  return { ok: true, id, words: text.split(/\s+/).filter(Boolean).length, status };
}
