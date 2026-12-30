// THE CLASS ROOM — one room per Club.
//
// Top-level posts are prompts, questions, announcements, and polls. Replies are
// a flat thread beneath a top-level post. Every member may start a post or poll;
// teachers and operators moderate; endorsements remain a teacher signal. The
// old class board and per-book chat are retired UI surfaces, not data sources.

import { randomUUID } from "node:crypto";
import * as store from "./store.mjs";
import { isOperator } from "./operator.mjs";
import { logEvent } from "./events.mjs";
import { notify } from "./notifications.mjs";
import { pasteCue, parsePasteOrigin } from "./paste-origin.mjs";
import { resolveQuoteRange } from "./quote-search.mjs";
import { screenEnriched } from "./moderation.mjs";
import { modelEnabled } from "./moderation-qwen.mjs";

const enc = encodeURIComponent;
const BODY_LIMIT = 4000;
const POLL_QUESTION_LIMIT = 300;
const POLL_OPTION_LIMIT = 120;
const MAX_SEGMENTS = 64;
const MAX_QUOTES = 8;
const CLIENT_ID_RE = /^[A-Za-z0-9._:-]{8,100}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const cleanName = (value) => String(value || "").trim().slice(0, 120);

export function accountName(account) {
  if (!account) return "A reader";
  // A sign-in code is a credential, never a display name. Readers without a
  // pen name appear as an anonymous classmate instead of exposing their code.
  return cleanName(account.pen_name) || "A reader";
}

const memberOf = (account) => ({
  id: account.id,
  name: cleanName(account.name) || accountName(account),
  role: account.role === "teacher" ? "teacher" : "pupil",
});

export function cleanClientId(value) {
  const text = String(value || "").trim();
  return CLIENT_ID_RE.test(text) ? text : randomUUID();
}

export function cleanText(value) {
  return String(value || "")
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n");
}

function appendText(segments, text) {
  if (!text) return;
  const last = segments[segments.length - 1];
  if (last?.type === "text") last.text += text;
  else segments.push({ type: "text", text });
}

export function trimSegments(segments) {
  const out = segments.map((segment) => ({ ...segment }));
  while (out.length && out[0].type === "text") {
    out[0].text = out[0].text.replace(/^\s+/, "");
    if (out[0].text) break;
    out.shift();
  }
  while (out.length && out[out.length - 1].type === "text") {
    out[out.length - 1].text = out[out.length - 1].text.replace(/\s+$/, "");
    if (out[out.length - 1].text) break;
    out.pop();
  }
  return out.filter((segment) => segment.type !== "text" || segment.text);
}

export function segmentsToPlain(segments) {
  return trimSegments(segments || []).map((segment) => {
    if (segment.type === "text") return segment.text || "";
    if (segment.type === "mention") return `@${segment.label || "reader"}`;
    if (segment.type === "quote") return `“${segment.text || ""}”`;
    return "";
  }).join("");
}

/**
 * Validate and canonicalise a composer payload. Mention labels and quote text
 * are resolved here; the browser's labels/text are never trusted.
 */
export async function normalizeSegments(segments, { memberById, resolveQuote = resolveQuoteRange } = {}) {
  if (!Array.isArray(segments)) return { ok: false, error: "That message could not be read." };
  if (segments.length > MAX_SEGMENTS) return { ok: false, error: "That message has too many pieces." };
  const out = [];
  let quotes = 0;
  let mentions = 0;
  for (const raw of segments) {
    if (!raw || typeof raw !== "object") return { ok: false, error: "That message could not be read." };
    if (raw.type === "text") {
      appendText(out, cleanText(raw.text));
    } else if (raw.type === "mention") {
      const id = String(raw.accountId || "");
      const member = memberById?.get(id);
      if (!member) return { ok: false, error: "That person is not in this class." };
      if (mentions >= 20) return { ok: false, error: "That message mentions too many people." };
      mentions += 1;
      out.push({ type: "mention", accountId: id, label: member.name });
    } else if (raw.type === "quote") {
      if (quotes >= MAX_QUOTES) return { ok: false, error: "That message quotes too many passages." };
      const startWord = raw.startWord ?? raw.start;
      const endWord = raw.endWord ?? raw.end;
      const quote = await resolveQuote({
        unitKey: String(raw.unitKey || ""),
        startWord,
        endWord,
      });
      if (!quote) return { ok: false, error: "That quotation is no longer available. Choose it again." };
      quotes += 1;
      out.push({ ...quote, type: "quote" });
    } else {
      return { ok: false, error: "That message could not be read." };
    }
  }
  const clean = trimSegments(out);
  const body = segmentsToPlain(clean);
  if (!body) return { ok: false, error: "Write something first." };
  if (body.length > BODY_LIMIT) return { ok: false, error: "That message is too long." };
  return { ok: true, segments: clean, body };
}

export function validatePollInput({ question, options }) {
  const body = cleanText(question).trim();
  if (body.length < 3) return { ok: false, error: "Write the poll question first." };
  if (body.length > POLL_QUESTION_LIMIT) return { ok: false, error: `Keep the poll question to ${POLL_QUESTION_LIMIT} characters.` };
  const seen = new Set();
  const clean = [];
  for (const raw of Array.isArray(options) ? options : []) {
    const option = cleanText(raw).replace(/\s+/g, " ").trim();
    if (!option) continue;
    if (option.length > POLL_OPTION_LIMIT) return { ok: false, error: `Keep each option to ${POLL_OPTION_LIMIT} characters.` };
    const key = option.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(option);
  }
  if (clean.length < 2) return { ok: false, error: "A poll needs at least two different options." };
  if (clean.length > 6) return { ok: false, error: "A poll can have up to six options." };
  return { ok: true, question: body, options: clean };
}

async function sectionsForAccount(account) {
  if (!account) return [];
  try {
    if (account.role === "teacher") return await store.sectionsFor(account.id);
    return (await store.sectionsForPupil(account.id)) || [];
  } catch {
    return [];
  }
}

// An operator's own Club list stays their own. Colleague rooms are opt-in via
// the comma-separated teacher account ids in door.settings
// (key: room_colleague_teacher_ids), so the operator console's "all Clubs"
// power never leaks test/probe Clubs into the class-facing room switcher.
const ROOM_COLLEAGUE_SETTING = "room_colleague_teacher_ids";
let colleagueCache = { at: 0, ids: [] };

export function parseColleagueTeacherIds(value) {
  const seen = new Set();
  const ids = [];
  for (const raw of String(value || "").split(/[,\s;]+/)) {
    const id = raw.trim().toLowerCase();
    if (!UUID_RE.test(id) || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

export function mergeRoomSections(own = [], shared = []) {
  const seen = new Set();
  const out = [];
  for (const section of [...own, ...shared]) {
    if (!section?.id || seen.has(section.id)) continue;
    seen.add(section.id);
    out.push(section);
  }
  return out;
}

async function roomColleagueTeacherIds() {
  if (Date.now() - colleagueCache.at < 60_000) return colleagueCache.ids;
  const rows = await store.restCall(
    `/settings?key=eq.${enc(ROOM_COLLEAGUE_SETTING)}&select=value&limit=1`,
  ).catch(() => []);
  const ids = parseColleagueTeacherIds(rows?.[0]?.value);
  colleagueCache = { at: Date.now(), ids };
  return ids;
}

export async function sectionsForRoom(account) {
  if (!account) return [];
  const own = await sectionsForAccount(account);
  if (!isOperator(account)) return own;
  const colleagueIds = await roomColleagueTeacherIds();
  if (!colleagueIds.length) return own;
  const shared = await store.restCall(
    `/sections?teacher_id=in.(${colleagueIds.map(enc).join(",")})&archived_at=is.null&select=id,name,teacher_id,created_at&order=created_at.asc`,
  ).catch(() => []);
  return mergeRoomSections(own, shared);
}

async function accountPeople(ids) {
  const unique = [...new Set((ids || []).filter(Boolean))];
  if (!unique.length) return new Map();
  const out = new Map();
  for (let offset = 0; offset < unique.length; offset += 80) {
    const batch = unique.slice(offset, offset + 80);
    const rows = await store.restCall(
      `/accounts?id=in.(${batch.map(enc).join(",")})&select=id,pen_name,code_sealed,role&limit=200`,
    ).catch(() => []);
    for (const row of rows) out.set(row.id, row);
  }
  return out;
}

async function roomMembers(section) {
  const byId = new Map();
  // Read active memberships directly: a removed pupil must lose room access at
  // once, not after the five-minute social-page membership cache expires.
  const rows = await store.restCall(
    `/section_memberships?section_id=eq.${enc(section.id)}&ended_at=is.null&select=account_id,accounts(id,pen_name,code_sealed,role,active)&limit=500`,
  ).catch(() => []);
  for (const row of rows) {
    const person = row.accounts;
    if (person?.id && person.active !== false && !byId.has(person.id)) byId.set(person.id, person);
  }
  if (section.teacher_id && !byId.has(section.teacher_id)) {
    const owner = await store.findAccountById(section.teacher_id).catch(() => null);
    if (owner) byId.set(owner.id, owner);
  }
  if (!byId.has(section.teacher_id)) {
    // Keep the room's owner visible even if their account row cannot be read.
    byId.set(section.teacher_id, { id: section.teacher_id, pen_name: "Teacher", role: "teacher" });
  }
  return [...byId.values()]
    .map((account) => {
      const person = memberOf(account);
      return {
        ...person,
        isTeacher: person.role === "teacher",
        isOwner: account.id === section.teacher_id,
      };
    })
    .sort((a, b) => Number(b.isOwner) - Number(a.isOwner) || Number(b.isTeacher) - Number(a.isTeacher) || a.name.localeCompare(b.name));
}

export async function roomAccess(account, sectionId) {
  const sections = await sectionsForRoom(account);
  const section = sections.find((row) => row.id === sectionId) || null;
  if (!section) return { ok: false, status: 404, error: "That class room is not in your classes." };
  const members = await roomMembers(section);
  const memberById = new Map(members.map((member) => [member.id, member]));
  const isMember = memberById.has(account.id);
  const isStaff = account.role === "teacher" || isOperator(account);
  return {
    ok: true,
    account,
    section,
    sections,
    members,
    memberById,
    isMember,
    isStaff,
    canPost: isMember,
    canModerate: isStaff,
    canEndorse: account.role === "teacher",
  };
}

async function throttle(account, action, max, seconds, message) {
  try {
    const exceeded = await store.rateHit(`room:${action}:${account.id}`, max, seconds);
    if (exceeded) return { ok: false, status: 429, error: message };
  } catch {
    // A database hiccup should not turn a post into a failed one; the REST
    // writes themselves remain authenticated and individually validated.
  }
  return null;
}

async function moderateRoom(account, plain, meta = {}) {
  const audit = await screenEnriched(plain).catch(() => null);
  if (!modelEnabled() || !audit || audit.source !== "rules+qwen") {
    await logEvent({ kind: "room-paused", accountId: account.id, meta }).catch(() => {});
    return { ok: false, status: 503, error: "The class room is paused while moderation is unavailable. Nothing was sent." };
  }
  if (Array.isArray(audit.categories) && audit.categories.length) {
    // Never discard a flagged room message: keep it out of the class feed,
    // but preserve it as a held private note and raise a teacher/operator flag.
    // self_harm must reach a human (and receive supportive copy), not vanish.
    const selfHarm = audit.categories.includes("self_harm");
    const noteId = randomUUID();
    const unit = `${meta.section || "class-room"}::safety/${meta.kind || "message"}::${noteId}`;
    let saved = false;
    try {
      await store.createNote({
        id: noteId,
        account_id: account.id,
        unit,
        from_word: 0,
        to_word: 0,
        quote: "",
        body: plain.slice(0, BODY_LIMIT),
        tag: "moderation-anchor",
        shared: false,
        parent_id: null,
        thread_id: null,
        held_at: new Date().toISOString(),
        held_reason: audit.categories.join(","),
      });
      saved = true;
    } catch {}
    try {
      const { screenAndFlag, alertSafeguard } = await import("./review.mjs");
      if (saved) await screenAndFlag({ noteId, body: plain, unit, accountId: account.id, result: audit });
      else await alertSafeguard({ accountId: account.id, categories: audit.categories, urgent: audit.urgent, sectionId: meta.section || null });
    } catch {}
    await logEvent({
      kind: selfHarm ? "room-self-harm-held" : "room-held",
      accountId: account.id,
      meta: { ...meta, categories: audit.categories, urgent: Boolean(audit.urgent), note: saved ? noteId : null },
    }).catch(() => {});
    return {
      ok: false,
      status: 400,
      error: selfHarm
        ? "Thank you for telling us. This message was not posted to the class; a teacher will see it and check in. If you are in immediate danger, contact a trusted adult or local emergency services now. You are not alone."
        : "That message was stopped for review. A teacher will see it. Try saying it another way.",
    };
  }
  return { ok: true };
}

async function recordRoomEvent({ sectionId, messageId = null, actorId = null, kind }) {
  try {
    const rows = await store.restCall("/room_events", {
      method: "POST",
      body: { section_id: sectionId, message_id: messageId, actor_id: actorId, kind },
      prefer: "return=representation",
    });
    return rows?.[0]?.seq != null ? Number(rows[0].seq) : null;
  } catch {
    return null;
  }
}

async function latestRoomSeq(sectionId) {
  const rows = await store.restCall(
    `/room_events?section_id=eq.${enc(sectionId)}&select=seq&order=seq.desc&limit=1`,
  ).catch(() => []);
  return rows?.[0]?.seq != null ? Number(rows[0].seq) : 0;
}

async function existingForClient({ sectionId, accountId, clientId }) {
  if (!clientId) return null;
  const rows = await store.restCall(
    `/room_messages?section_id=eq.${enc(sectionId)}&author_id=eq.${enc(accountId)}&client_id=eq.${enc(clientId)}&select=id,parent_id&limit=1`,
  ).catch(() => []);
  return rows[0] || null;
}

async function messageById(messageId) {
  if (!UUID_RE.test(String(messageId || ""))) return null;
  const rows = await store.restCall(
    `/room_messages?id=eq.${enc(messageId)}&deleted_at=is.null&select=id,section_id,author_id,parent_id,client_id,kind,body,segments,poll,paste_meta,pinned,locked,created_at,edited_at,deleted_at&limit=1`,
  ).catch(() => []);
  return rows[0] || null;
}

function messageAuthor(account, viewerId, section) {
  const person = memberOf(account);
  return {
    id: person.id,
    name: person.name,
    role: person.role,
    isTeacher: person.role === "teacher",
    isOwner: person.id === section.teacher_id,
    isMe: person.id === viewerId,
  };
}

async function notifyMentioned({ access, segments, actor, targetUrl, preview }) {
  const ids = [...new Set((segments || []).filter((segment) => segment.type === "mention").map((segment) => segment.accountId))]
    .filter((id) => id && id !== actor.id && access.memberById.has(id));
  for (const id of ids) {
    await notify({
      accountId: id,
      kind: "mention",
      sectionId: access.section.id,
      actorId: actor.id,
      targetUrl,
      preview,
    }).catch(() => {});
  }
}

export async function loadRoom(account, { sectionId = "", before = "", limit = 60, thread = "", root = "" } = {}) {
  const sections = await sectionsForRoom(account);
  if (!sections.length) return { ok: true, room: null, sections: [] };
  const section = sectionId ? sections.find((row) => row.id === sectionId) : sections[0];
  if (!section) return { ok: false, status: 404, error: "That class room is not in your classes." };
  const access = await roomAccess(account, section.id);
  if (!access.ok) return access;

  const pageLimit = Math.max(20, Math.min(100, Math.floor(Number(limit) || 60)));
  // Read the cursor BEFORE the snapshot. Events written while the snapshot is
  // being assembled then produce a newer seq than this cursor, so the next poll
  // cannot miss them.
  const seq = await latestRoomSeq(section.id);
  let beforeIso = "";
  if (before) {
    const parsed = new Date(String(before));
    if (!Number.isNaN(parsed.getTime())) beforeIso = parsed.toISOString();
  }
  const baseRoots = `/room_messages?section_id=eq.${enc(section.id)}&parent_id=is.null&deleted_at=is.null&select=id,section_id,author_id,parent_id,client_id,kind,body,segments,poll,paste_meta,pinned,locked,created_at,edited_at&order=created_at.desc&limit=${pageLimit + 1}`;
  const rootRows = await store.restCall(`${baseRoots}${beforeIso ? `&created_at=lt.${enc(beforeIso)}` : ""}`).catch(() => []);
  const latest = rootRows.slice(0, pageLimit);
  const hasMore = rootRows.length > pageLimit;
  const pinnedRows = beforeIso
    ? []
    : await store.restCall(
      `/room_messages?section_id=eq.${enc(section.id)}&parent_id=is.null&deleted_at=is.null&pinned=is.true&select=id,section_id,author_id,parent_id,client_id,kind,body,segments,poll,paste_meta,pinned,locked,created_at,edited_at&limit=100`,
    ).catch(() => []);
  const rootsById = new Map();
  for (const row of [...latest, ...pinnedRows]) rootsById.set(row.id, row);
  // A notification may point at a thread older than the newest page. Include
  // that root explicitly so the deep link resolves and its replies are present.
  const threadId = UUID_RE.test(String(thread || "")) ? String(thread) : UUID_RE.test(String(root || "")) ? String(root) : "";
  if (threadId && !rootsById.has(threadId)) {
    const extraRoot = await messageById(threadId);
    if (extraRoot && !extraRoot.parent_id && extraRoot.section_id === section.id && !extraRoot.deleted_at) rootsById.set(extraRoot.id, extraRoot);
  }
  const roots = [...rootsById.values()].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return Boolean(b.pinned) ? 1 : -1;
    return String(b.created_at).localeCompare(String(a.created_at)) || String(b.id).localeCompare(String(a.id));
  });
  const rootIds = roots.map((row) => row.id);
  const replies = [];
  for (let offset = 0; offset < rootIds.length; offset += 35) {
    const batch = rootIds.slice(offset, offset + 35);
    const found = await store.restCall(
      `/room_messages?parent_id=in.(${batch.map(enc).join(",")})&deleted_at=is.null&select=id,section_id,author_id,parent_id,kind,body,segments,paste_meta,created_at,edited_at&order=created_at.asc&limit=2000`,
    ).catch(() => []);
    replies.push(...found);
  }
  replies.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)) || String(a.id).localeCompare(String(b.id)));
  const replyIds = replies.map((row) => row.id);
  const pollIds = roots.filter((row) => row.kind === "poll").map((row) => row.id);
  const voteRows = [];
  for (let offset = 0; offset < pollIds.length; offset += 60) {
    const batch = pollIds.slice(offset, offset + 60);
    const found = await store.restCall(
      `/room_poll_votes?message_id=in.(${batch.map(enc).join(",")})&select=message_id,account_id,option_index&limit=5000`,
    ).catch(() => []);
    voteRows.push(...found);
  }
  const endorsementRows = [];
  for (let offset = 0; offset < replyIds.length; offset += 60) {
    const batch = replyIds.slice(offset, offset + 60);
    const found = await store.restCall(
      `/room_endorsements?message_id=in.(${batch.map(enc).join(",")})&select=message_id,teacher_id,created_at&limit=5000`,
    ).catch(() => []);
    endorsementRows.push(...found);
  }

  const known = new Map(access.memberById);
  const messageAuthorIds = [...new Set([...roots, ...replies].map((row) => row.author_id).filter(Boolean))];
  const unknownIds = [...new Set([
    ...messageAuthorIds.filter((id) => !known.has(id)),
    ...endorsementRows.map((row) => row.teacher_id).filter((id) => !known.has(id)),
  ])];
  const extra = await accountPeople(unknownIds);
  for (const [id, row] of extra) known.set(id, memberOf(row));
  for (const row of endorsementRows) {
    if (!known.has(row.teacher_id)) known.set(row.teacher_id, { id: row.teacher_id, name: "Teacher", role: "teacher" });
  }

  const votesByMessage = new Map();
  for (const row of voteRows) {
    if (!votesByMessage.has(row.message_id)) votesByMessage.set(row.message_id, { counts: [], total: 0, mine: null });
    const bucket = votesByMessage.get(row.message_id);
    const index = Number(row.option_index);
    if (Number.isInteger(index) && index >= 0) bucket.counts[index] = (bucket.counts[index] || 0) + 1;
    bucket.total += 1;
    if (row.account_id === account.id) bucket.mine = index;
  }
  const endorsementsByMessage = new Map();
  for (const row of endorsementRows) {
    if (!endorsementsByMessage.has(row.message_id)) endorsementsByMessage.set(row.message_id, []);
    endorsementsByMessage.get(row.message_id).push({
      teacherId: row.teacher_id,
      name: known.get(row.teacher_id)?.name || "Teacher",
      createdAt: row.created_at,
      mine: row.teacher_id === account.id,
    });
  }

  const present = (row, { reply = false, rootId = null } = {}) => {
    const author = known.get(row.author_id) || { id: row.author_id, name: "A reader", role: "pupil" };
    const result = {
      id: row.id,
      parentId: row.parent_id || null,
      rootId: reply ? (row.parent_id || rootId) : row.id,
      clientId: row.client_id || null,
      kind: row.kind === "poll" ? "poll" : "message",
      body: row.body || "",
      segments: Array.isArray(row.segments) && row.segments.length ? row.segments : [{ type: "text", text: row.body || "" }],
      author: messageAuthor(author, account.id, section),
      createdAt: row.created_at,
      editedAt: row.edited_at || null,
      pinned: Boolean(row.pinned),
      locked: Boolean(row.locked),
    };
    if (access.isStaff) {
      const cue = pasteCue(row.paste_meta);
      if (cue) result.pasteCue = cue;
    }
    if (!reply && row.kind === "poll") {
      const options = Array.isArray(row.poll?.options) ? row.poll.options.map(String) : [];
      const bucket = votesByMessage.get(row.id);
      result.poll = {
        options,
        counts: options.map((_, index) => bucket?.counts?.[index] || 0),
        total: bucket?.total || 0,
        myVote: Number.isInteger(bucket?.mine) && bucket.mine >= 0 && bucket.mine < options.length ? bucket.mine : null,
      };
    }
    if (reply) result.endorsements = endorsementsByMessage.get(row.id) || [];
    return result;
  };

  const repliesByRoot = new Map();
  for (const row of replies) {
    if (!repliesByRoot.has(row.parent_id)) repliesByRoot.set(row.parent_id, []);
    repliesByRoot.get(row.parent_id).push(present(row, { reply: true, rootId: row.parent_id }));
  }
  const messages = roots.map((row) => ({
    ...present(row),
    replies: repliesByRoot.get(row.id) || [],
  }));
  const me = access.memberById.get(account.id) || memberOf(account);
  return {
    ok: true,
    room: {
      section: { id: section.id, name: section.name },
      sections: sections.map((row) => ({ id: row.id, name: row.name })),
      me: {
        id: account.id,
        name: me.name,
        role: account.role === "teacher" ? "teacher" : "pupil",
        isTeacher: account.role === "teacher",
        isOperator: isOperator(account),
        isMember: access.isMember,
      },
      canPost: access.canPost,
      canModerate: access.canModerate,
      canEndorse: access.canEndorse,
      memberCount: access.members.length,
    },
    members: access.members.map((member) => ({
      ...member,
      isMe: member.id === account.id,
    })),
    messages,
    seq,
    hasMore,
    nextBefore: hasMore ? latest[latest.length - 1]?.created_at || null : null,
  };
}

export async function createRoomMessage(account, { sectionId, parentId = null, segments, clientId, pasteMeta }) {
  const access = await roomAccess(account, String(sectionId || ""));
  if (!access.ok) return access;
  if (!access.isMember) return { ok: false, status: 403, error: "Only members of this class can post in its room." };
  const client = cleanClientId(clientId);
  const existing = await existingForClient({ sectionId: access.section.id, accountId: account.id, clientId: client });
  if (existing) return { ok: true, id: existing.id, parentId: existing.parent_id || null, duplicate: true };

  let parent = null;
  if (parentId) {
    parent = await messageById(parentId);
    if (!parent || parent.section_id !== access.section.id) return { ok: false, status: 404, error: "That conversation is not available." };
    if (parent.parent_id) return { ok: false, status: 400, error: "Replies live directly under the post." };
    if (parent.locked) return { ok: false, status: 403, error: "This thread is locked." };
  }
  const limited = await throttle(account, "write", 30, 60, "You are posting too quickly. Wait a minute before sending another message.");
  if (limited) return limited;

  const normalized = await normalizeSegments(segments, {
    memberById: access.memberById,
    resolveQuote: resolveQuoteRange,
  });
  if (!normalized.ok) return { ok: false, status: 400, error: normalized.error };
  const moderation = await moderateRoom(account, normalized.body, { section: access.section.id, kind: parent ? "reply" : "message" });
  if (!moderation.ok) return moderation;

  const id = randomUUID();
  const paste = parsePasteOrigin(pasteMeta);
  try {
    const rows = await store.restCall("/room_messages", {
      method: "POST",
      body: {
        id,
        section_id: access.section.id,
        author_id: account.id,
        parent_id: parent?.id || null,
        client_id: client,
        kind: "message",
        body: normalized.body,
        segments: normalized.segments,
        poll: null,
        paste_meta: paste,
      },
      prefer: "return=representation",
    });
    const row = rows?.[0] || { id };
    const eventSeq = await recordRoomEvent({
      sectionId: access.section.id,
      messageId: row.id || id,
      actorId: account.id,
      kind: parent ? "reply" : "message",
    });
    const targetUrl = parent
      ? `/class-room?section=${enc(access.section.id)}&thread=${enc(parent.id)}#reply-${enc(row.id || id)}`
    : `/class-room?section=${enc(access.section.id)}&root=${enc(row.id || id)}#message-${enc(row.id || id)}`;
    await notifyMentioned({
      access,
      segments: normalized.segments,
      actor: account,
      targetUrl,
      preview: `You were mentioned in ${access.section.name}.`,
    });
    await logEvent({
      kind: parent ? "room-reply" : "room-message",
      accountId: account.id,
      meta: { section: access.section.id, id: row.id || id, parent: parent?.id || null },
    }).catch(() => {});
    return { ok: true, id: row.id || id, parentId: parent?.id || null, seq: eventSeq, duplicate: false };
  } catch (error) {
    // Two identical retries can race the unique index. The stored row is the
    // authoritative answer; return it rather than showing a duplicate bubble.
    const raced = await existingForClient({ sectionId: access.section.id, accountId: account.id, clientId: client });
    if (raced) return { ok: true, id: raced.id, parentId: raced.parent_id || null, duplicate: true };
    throw error;
  }
}

export async function createRoomPoll(account, { sectionId, question, options, clientId }) {
  const access = await roomAccess(account, String(sectionId || ""));
  if (!access.ok) return access;
  if (!access.isMember) return { ok: false, status: 403, error: "Only members of this class can start a poll." };
  const client = cleanClientId(clientId);
  const existing = await existingForClient({ sectionId: access.section.id, accountId: account.id, clientId: client });
  if (existing) return { ok: true, id: existing.id, duplicate: true };
  const limited = await throttle(account, "poll", 10, 600, "You have started several polls. Wait a little before starting another.");
  if (limited) return limited;
  const poll = validatePollInput({ question, options });
  if (!poll.ok) return { ok: false, status: 400, error: poll.error };
  const plain = `${poll.question}\n${poll.options.join("\n")}`;
  const moderation = await moderateRoom(account, plain, { section: access.section.id, kind: "poll" });
  if (!moderation.ok) return moderation;
  const id = randomUUID();
  const segments = [{ type: "text", text: poll.question }];
  try {
    const rows = await store.restCall("/room_messages", {
      method: "POST",
      body: {
        id,
        section_id: access.section.id,
        author_id: account.id,
        parent_id: null,
        client_id: client,
        kind: "poll",
        body: poll.question,
        segments,
        poll: { options: poll.options },
        paste_meta: null,
      },
      prefer: "return=representation",
    });
    const row = rows?.[0] || { id };
    const eventSeq = await recordRoomEvent({
      sectionId: access.section.id,
      messageId: row.id || id,
      actorId: account.id,
      kind: "poll",
    });
    await logEvent({
      kind: "room-poll",
      accountId: account.id,
      meta: { section: access.section.id, id: row.id || id },
    }).catch(() => {});
    return { ok: true, id: row.id || id, seq: eventSeq, duplicate: false };
  } catch (error) {
    const raced = await existingForClient({ sectionId: access.section.id, accountId: account.id, clientId: client });
    if (raced) return { ok: true, id: raced.id, duplicate: true };
    throw error;
  }
}

export async function voteInPoll(account, { messageId, optionIndex }) {
  const message = await messageById(messageId);
  if (!message || message.kind !== "poll" || message.parent_id) return { ok: false, status: 404, error: "That poll is not available." };
  const access = await roomAccess(account, message.section_id);
  if (!access.ok) return access;
  if (!access.isMember) return { ok: false, status: 403, error: "Only members of this class can vote." };
  if (message.locked) return { ok: false, status: 403, error: "This thread is locked." };
  const limited = await throttle(account, "vote", 90, 60, "You are voting too quickly. Wait a moment before trying again.");
  if (limited) return limited;
  const options = Array.isArray(message.poll?.options) ? message.poll.options : [];
  const index = Number(optionIndex);
  if (!Number.isInteger(index) || index < 0 || index >= options.length) return { ok: false, status: 400, error: "Choose one of the poll options." };
  await store.restCall("/room_poll_votes?on_conflict=message_id,account_id", {
    method: "POST",
    body: { message_id: message.id, account_id: account.id, option_index: index, created_at: new Date().toISOString() },
    prefer: "resolution=merge-duplicates,return=minimal",
  });
  const eventSeq = await recordRoomEvent({
    sectionId: message.section_id,
    messageId: message.id,
    actorId: account.id,
    kind: "poll-vote",
  });
  await logEvent({
    kind: "room-vote",
    accountId: account.id,
    meta: { section: message.section_id, id: message.id, option: index },
  }).catch(() => {});
  return { ok: true, id: message.id, optionIndex: index, seq: eventSeq };
}

export async function toggleRoomEndorsement(account, { messageId }) {
  if (!account || account.role !== "teacher") {
    return { ok: false, status: 403, error: "Only a teacher can endorse a reply." };
  }
  const message = await messageById(messageId);
  if (!message || !message.parent_id) return { ok: false, status: 404, error: "That reply is not available." };
  const access = await roomAccess(account, message.section_id);
  if (!access.ok) return access;
  if (!access.canEndorse) return { ok: false, status: 403, error: "Only a teacher can endorse a reply." };
  const limited = await throttle(account, "endorse", 90, 60, "You are changing endorsements too quickly. Wait a moment before trying again.");
  if (limited) return limited;
  const existing = await store.restCall(
    `/room_endorsements?message_id=eq.${enc(message.id)}&teacher_id=eq.${enc(account.id)}&select=message_id,teacher_id,created_at&limit=1`,
  ).catch(() => []);
  let endorsed;
  if (existing[0]) {
    await store.restCall(`/room_endorsements?message_id=eq.${enc(message.id)}&teacher_id=eq.${enc(account.id)}`, { method: "DELETE" });
    endorsed = false;
  } else {
    await store.restCall("/room_endorsements", {
      method: "POST",
      body: { message_id: message.id, teacher_id: account.id, created_at: new Date().toISOString() },
      prefer: "return=minimal",
    });
    endorsed = true;
  }
  const eventSeq = await recordRoomEvent({
    sectionId: message.section_id,
    messageId: message.id,
    actorId: account.id,
    kind: endorsed ? "endorse" : "unendorse",
  });
  if (endorsed && message.author_id !== account.id) {
    await notify({
      accountId: message.author_id,
      kind: "room-endorse",
      sectionId: message.section_id,
      actorId: account.id,
      targetUrl: `/class-room?section=${enc(message.section_id)}&thread=${enc(message.parent_id)}#reply-${enc(message.id)}`,
      preview: `${access.memberById.get(account.id)?.name || accountName(account)} endorsed your reply in ${access.section.name}.`,
    }).catch(() => {});
  }
  await logEvent({
    kind: endorsed ? "room-endorse" : "room-unendorse",
    accountId: account.id,
    meta: { section: message.section_id, id: message.id, parent: message.parent_id },
  }).catch(() => {});
  return { ok: true, id: message.id, rootId: message.parent_id, endorsed, seq: eventSeq };
}

export async function setRoomPin(account, { messageId, pinned }) {
  const message = await messageById(messageId);
  if (!message || message.parent_id) return { ok: false, status: 404, error: "That post is not available." };
  const access = await roomAccess(account, message.section_id);
  if (!access.ok) return access;
  if (!access.canModerate) return { ok: false, status: 403, error: "Only a teacher can pin a post." };
  const value = Boolean(pinned);
  await store.restCall(`/room_messages?id=eq.${enc(message.id)}`, { method: "PATCH", body: { pinned: value } });
  const eventSeq = await recordRoomEvent({
    sectionId: message.section_id,
    messageId: message.id,
    actorId: account.id,
    kind: value ? "pin" : "unpin",
  });
  await logEvent({
    kind: value ? "room-pin" : "room-unpin",
    accountId: account.id,
    meta: { section: message.section_id, id: message.id },
  }).catch(() => {});
  return { ok: true, id: message.id, pinned: value, seq: eventSeq };
}

export async function setRoomLock(account, { messageId, locked }) {
  const message = await messageById(messageId);
  if (!message || message.parent_id) return { ok: false, status: 404, error: "That thread is not available." };
  const access = await roomAccess(account, message.section_id);
  if (!access.ok) return access;
  if (!access.canModerate) return { ok: false, status: 403, error: "Only a teacher can lock a thread." };
  const value = Boolean(locked);
  await store.restCall(`/room_messages?id=eq.${enc(message.id)}`, { method: "PATCH", body: { locked: value } });
  const eventSeq = await recordRoomEvent({
    sectionId: message.section_id,
    messageId: message.id,
    actorId: account.id,
    kind: value ? "lock" : "unlock",
  });
  await logEvent({
    kind: value ? "room-lock" : "room-unlock",
    accountId: account.id,
    meta: { section: message.section_id, id: message.id },
  }).catch(() => {});
  return { ok: true, id: message.id, locked: value, seq: eventSeq };
}

export async function deleteRoomMessage(account, { messageId }) {
  const message = await messageById(messageId);
  if (!message) return { ok: false, status: 404, error: "That message is not available." };
  const access = await roomAccess(account, message.section_id);
  if (!access.ok) return access;
  const own = message.author_id === account.id;
  if (!own && !access.canModerate) return { ok: false, status: 403, error: "You can only remove your own messages." };
  await store.restCall(`/room_messages?id=eq.${enc(message.id)}`, {
    method: "PATCH",
    body: { deleted_at: new Date().toISOString() },
  });
  const eventSeq = await recordRoomEvent({
    sectionId: message.section_id,
    messageId: message.id,
    actorId: account.id,
    kind: "delete",
  });
  await logEvent({
    kind: "room-delete",
    accountId: account.id,
    meta: { section: message.section_id, id: message.id, parent: message.parent_id || null },
  }).catch(() => {});
  return { ok: true, id: message.id, rootId: message.parent_id || message.id, seq: eventSeq };
}

/**
 * Serverless-friendly long poll over the section's event sequence. The client
 * gets a tiny response (changed / not changed) and then refreshes its snapshot.
 */
export async function waitForRoomEvents(account, { sectionId, after = 0, waitMs = 5000 }) {
  const access = await roomAccess(account, String(sectionId || ""));
  if (!access.ok) return access;
  const since = Math.max(0, Math.floor(Number(after) || 0));
  const budget = Math.max(0, Math.min(7000, Math.floor(Number(waitMs) || 0)));
  const deadline = Date.now() + budget;
  let cursor = since;
  for (;;) {
    const rows = await store.restCall(
      `/room_events?section_id=eq.${enc(access.section.id)}&seq=gt.${cursor}&select=seq,kind,message_id,actor_id,created_at&order=seq.asc&limit=1`,
    ).catch(() => []);
    if (rows[0]) {
      cursor = Number(rows[0].seq) || cursor;
      return { ok: true, changed: true, seq: cursor, event: { seq: cursor, kind: rows[0].kind, messageId: rows[0].message_id, at: rows[0].created_at } };
    }
    if (Date.now() >= deadline) return { ok: true, changed: false, seq: since };
    await new Promise((resolve) => setTimeout(resolve, Math.min(1000, Math.max(50, deadline - Date.now()))));
  }
}
