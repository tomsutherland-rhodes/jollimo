// PRIVATE MESSAGES — one thread per (section, reader, steward), both directions, audited.
import * as store from "./store.mjs";
import { screenEnriched } from "./moderation.mjs";
import { modelEnabled } from "./moderation-qwen.mjs";
import { logEvent } from "./events.mjs";

const enc = encodeURIComponent;
const threadFilter = (sectionId, readerId, stewardId) =>
  `section_id=eq.${enc(sectionId)}&reader_id=eq.${enc(readerId)}&steward_id=eq.${enc(stewardId)}`;

export async function peopleFor(account) {
  if (account.role === "teacher") {
    const sections = await store.restCall(`/sections?teacher_id=eq.${enc(account.id)}&select=id,name`).catch(() => []);
    const ids = sections.map((section) => section.id);
    if (!ids.length) return [];
    const memberships = await store.restCall(`/section_memberships?section_id=in.(${ids.join(",")})&ended_at=is.null&select=section_id,account_id`).catch(() => []);
    const accountIds = [...new Set(memberships.map((row) => row.account_id))];
    const readers = accountIds.length ? await store.restCall(`/accounts?id=in.(${accountIds.join(",")})&role=eq.pupil&select=id,pen_name,code_sealed&order=pen_name`).catch(() => []) : [];
    const byId = new Map(readers.map((reader) => [reader.id, reader]));
    const seen = new Set();
    return memberships
      .filter((row) => byId.has(row.account_id))
      .filter((row) => { const key = `${row.section_id}|${row.account_id}`; if (seen.has(key)) return false; seen.add(key); return true; })
      .map((row) => {
        const reader = byId.get(row.account_id);
        const section = sections.find((item) => item.id === row.section_id);
        return {
          sectionId: row.section_id, sectionName: section?.name || "",
          accountId: reader.id, name: reader.pen_name || "a reader", code: "",
          role: "reader",
        };
      });
  }
  const memberships = await store.restCall(`/section_memberships?account_id=eq.${enc(account.id)}&ended_at=is.null&select=section_id`).catch(() => []);
  const sectionIds = memberships.map((row) => row.section_id);
  if (!sectionIds.length) return [];
  const sections = await store.restCall(`/sections?id=in.(${sectionIds.join(",")})&select=id,name,teacher_id`).catch(() => []);
  const teacherIds = [...new Set(sections.map((section) => section.teacher_id).filter(Boolean))];
  const teachers = teacherIds.length ? await store.restCall(`/accounts?id=in.(${teacherIds.join(",")})&select=id,pen_name&limit=100`).catch(() => []) : [];
  const byId = new Map(teachers.map((teacher) => [teacher.id, teacher]));
  return sections.map((section) => ({
    sectionId: section.id, sectionName: section.name,
    accountId: section.teacher_id, name: byId.get(section.teacher_id)?.pen_name || "your steward", code: "",
    role: "steward",
  }));
}

export const messagesIn = (sectionId, readerId, stewardId, limit = 300) =>
  store.restCall(`/messages?${threadFilter(sectionId, readerId, stewardId)}&select=*&order=created_at&limit=${limit}`).catch(() => []);

export async function lastMessages(account) {
  const column = account.role === "teacher" ? "steward_id" : "reader_id";
  const rows = await store.restCall(`/messages?${column}=eq.${enc(account.id)}&held=eq.false&select=section_id,reader_id,steward_id,body,created_at,read_at,sender_id&order=created_at.desc&limit=400`).catch(() => []);
  const latest = new Map();
  for (const row of rows) {
    const key = `${row.section_id}|${row.reader_id}|${row.steward_id}`;
    if (!latest.has(key)) latest.set(key, row);
  }
  return latest;
}

export async function unreadCount(account) {
  const column = account.role === "teacher" ? "steward_id" : "reader_id";
  const rows = await store.restCall(`/messages?${column}=eq.${enc(account.id)}&held=eq.false&sender_id=neq.${enc(account.id)}&read_at=is.null&select=id&limit=500`).catch(() => []);
  return rows.length;
}

export async function sendMessage({ from, sectionId, readerId, stewardId, body, noteId = null, quote = "", pasteMeta = null }) {
  const text = String(body || "").trim().slice(0, 2000);
  if (!text) return { ok: false, error: "Write something first." };
  if (from.id !== readerId && from.id !== stewardId) return { ok: false, error: "That thread is not yours." };
  const audit = await screenEnriched(text);
  // Fail closed: no Qwen result means no message. Rules alone are not enough for private messages.
  if (!modelEnabled() || audit.source !== "rules+qwen") {
    await logEvent({ kind: "moderation-paused", accountId: from.id, meta: { reason: modelEnabled() ? "qwen-unavailable" : "qwen-disabled" } }).catch(() => {});
    return { ok: false, paused: true, error: "Messaging is paused while moderation is unavailable. Nothing was sent." };
  }
  const categories = Array.isArray(audit.categories) ? audit.categories : [];
  // These categories stop the message from reaching the other person; self-harm is delivered urgently instead.
  const STOP = new Set(["threat", "abuse", "hate", "sexual", "personal_info"]);
  const held = categories.some((category) => STOP.has(category));
  const rows = await store.restCall("/messages", {
    method: "POST",
    body: {
      section_id: sectionId, reader_id: readerId, steward_id: stewardId, sender_id: from.id,
      body: text,
      note_id: noteId || null,
      quote: String(quote || "").slice(0, 300),
      categories,
      urgent: Boolean(audit.urgent),
      audit_source: audit.source || "rules",
      audit: { rationale: audit.rationale || "", score: audit.score || 0, guidance: audit.guidance || [] },
      held,
      paste_meta: pasteMeta,
    },
    prefer: "return=representation",
  });
  if (categories.includes("self_harm") || audit.urgent) {
    const { alertSafeguard } = await import("./review.mjs");
    const target = from.role === "teacher"
      ? `/messages?reader=${enc(readerId)}&section=${enc(sectionId)}`
      : `/messages?with=${enc(stewardId)}&section=${enc(sectionId)}`;
    await alertSafeguard({
      accountId: from.id,
      categories,
      urgent: audit.urgent,
      sectionId,
      targetUrl: target,
      preview: "Urgent safeguarding concern in a private message — open the thread now.",
    }).catch(() => {});
  }
  return { ok: true, message: rows[0], held };
}

export async function markRead({ sectionId, readerId, stewardId, viewerId }) {
  await store.restCall(`/messages?${threadFilter(sectionId, readerId, stewardId)}&sender_id=neq.${enc(viewerId)}&held=eq.false&read_at=is.null`, {
    method: "PATCH",
    body: { read_at: new Date().toISOString() },
  }).catch(() => {});
}

export async function allThreads(limit = 500) {
  const rows = await store.restCall(`/messages?select=*&order=created_at.desc&limit=${limit}`).catch(() => []);
  const threads = new Map();
  for (const row of rows) {
    const key = `${row.section_id}|${row.reader_id}|${row.steward_id}`;
    const entry = threads.get(key) || { sectionId: row.section_id, readerId: row.reader_id, stewardId: row.steward_id, messages: [], urgent: false };
    entry.messages.push(row);
    if (row.urgent) entry.urgent = true;
    threads.set(key, entry);
  }
  for (const entry of threads.values()) entry.messages.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const accountIds = [...new Set([...threads.values()].flatMap((entry) => [entry.readerId, entry.stewardId]))];
  const accounts = accountIds.length ? await store.restAll(`/accounts?id=in.(${accountIds.join(",")})&select=id,pen_name&limit=1000`).catch(() => []) : [];
  const names = new Map(accounts.map((account) => [account.id, account.pen_name || "unnamed"]));
  return [...threads.values()].map((entry) => ({
    ...entry,
    readerName: names.get(entry.readerId) || "reader",
    stewardName: names.get(entry.stewardId) || "steward",
  })).sort((a, b) => new Date(b.messages.at(-1)?.created_at || 0) - new Date(a.messages.at(-1)?.created_at || 0));
}
