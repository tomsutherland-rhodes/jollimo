// THE FIELD GAME 鈥?threads, lifts, traces, standing.
//
// Replaces the flat field with root threads and their replies. Votes are on roots. A lift makes a thread eligible without
// touching its score; a trace is a typed, evidenced edge from a thread to another text; standing is field-local, decays
// exponentially, and is refreshed by a lift or a trace (the demonstrations we can verify before the review queue exists).

import { randomUUID } from "node:crypto";
import * as store from "./store.mjs";
import { chooseField, qualificationFor, Q_MIN, standingAt, weightFrom, standingAfterDemonstration, liftReady, traceReady } from "./field.mjs";
import { heatFor } from "./heat.mjs";
import { PARAGRAPHS } from "./paragraphs.mjs";
import { weeklyStanding } from "./reputation.mjs";
import { pasteCue } from "./paste-origin.mjs";

const enc = encodeURIComponent;
const DAY = 24 * 60 * 60 * 1000;

const paragraphOf = (key, word) => {
  const unit = PARAGRAPHS[key];
  if (!unit || !unit.starts.length) return 0;
  let index = 0;
  for (let i = 0; i < unit.starts.length; i += 1) if (Number(word) >= unit.starts[i]) index = i;
  return index;
};

async function secondsOn(accountId, key) {
  const rows = await store.restCall(`/reading?account_id=eq.${enc(accountId)}&unit=eq.${enc(key)}&select=seconds`).catch(() => []);
  return rows.reduce((sum, row) => sum + Number(row.seconds || 0), 0);
}

async function notesOn(accountId, key) {
  const rows = await store.restCall(`/notes?account_id=eq.${enc(accountId)}&unit=eq.${enc(key)}&deleted_at=is.null&select=id`).catch(() => []);
  return rows.length;
}

export async function qualification(account, key) {
  if (account.role === "teacher") return 1;
  const seconds = await secondsOn(account.id, key);
  const notes = await notesOn(account.id, key);
  return qualificationFor({ seconds, notes, role: account.role });
}

async function standingRow(accountId, key) {
  const rows = await store.restCall(`/standing?account_id=eq.${enc(accountId)}&field_key=eq.${enc(key)}&select=value,updated_at`).catch(() => []);
  return rows[0] || null;
}

async function standingWeight(accountId, key, base) {
  const row = await standingRow(accountId, key);
  const value = row ? standingAt(row.value, row.updated_at) : 0;
  return weightFrom(base, value);
}

export async function refreshStanding(accountId, key) {
  const row = await standingRow(accountId, key);
  const next = standingAfterDemonstration(row ? row.value : 0, row ? row.updated_at : new Date().toISOString());
  if (row) {
    await store.restCall(`/standing?account_id=eq.${enc(accountId)}&field_key=eq.${enc(key)}`, {
      method: "PATCH",
      body: { value: next, updated_at: new Date().toISOString() },
    });
  } else {
    await store.restCall("/standing", { method: "POST", body: { account_id: accountId, field_key: key, value: next } });
  }
}

/** Cost a reader's standing in this field, never below zero. */
export async function penaliseStanding(accountId, key, amount = 0.2) {
  const row = await standingRow(accountId, key);
  const current = row ? standingAt(row.value, row.updated_at) : 0;
  const next = Math.max(0, current - amount);
  if (row) {
    await store.restCall(`/standing?account_id=eq.${enc(accountId)}&field_key=eq.${enc(key)}`, {
      method: "PATCH",
      body: { value: next, updated_at: new Date().toISOString() },
    });
  } else {
    await store.restCall("/standing", { method: "POST", body: { account_id: accountId, field_key: key, value: 0 } });
  }
}

const FIELD_TTL_MS = 25 * 1000;
const baseCache = new Map();
const baseInflight = new Map();
const fieldCache = new Map();

export function invalidateFieldCache() {
  baseCache.clear();
  baseInflight.clear();
  fieldCache.clear();
}

const asArray = (value) => (Array.isArray(value) ? value : []);

async function loadNestedField(accountIds, key) {
  const ids = accountIds.map(encodeURIComponent).join(",");
  const unit = encodeURIComponent(key);
  const select = "id,account_id,unit,from_word,to_word,quote,body,tag,created_at,parent_id,thread_id,held_at,paste_meta,votes(note_id,voter_id,value,reason,q),lifts(note_id,account_id,reason),traces(source_note_id,relation,target_book,target_unit,evidence,account_id,status)";
  const notes = await store.restCall(`/notes?account_id=in.(${ids})&shared=is.true&deleted_at=is.null&unit=eq.${unit}&select=${select}&limit=300`);
  if (!Array.isArray(notes) || notes.some((note) => !Array.isArray(note.votes))) throw new Error("field relations unavailable");
  return notes;
}

/** One database load per chapter, not one per reader. */
async function loadBase(key, sectionIds) {
  const baseKey = `${key}|${[...sectionIds].sort().join(",")}`;
  const hit = baseCache.get(baseKey);
  if (hit && Date.now() - hit.at < FIELD_TTL_MS) return hit;
  if (baseInflight.has(baseKey)) return baseInflight.get(baseKey);
  const promise = (async () => {
    const members = await store.accountsInSections(sectionIds);
    const sectionRows = sectionIds.length
      ? await store.restCall(`/sections?id=in.(${sectionIds.map(encodeURIComponent).join(",")})&select=id,teacher_id`).catch(() => [])
      : [];
    const teacherIds = [...new Set(sectionRows.map((row) => row.teacher_id).filter(Boolean))];
    const teachers = teacherIds.length
      ? await store.restCall(`/accounts?id=in.(${teacherIds.join(",")})&select=id,pen_name,code_sealed,role`).catch(() => [])
      : [];
    const people = [...members];
    for (const teacher of teachers) if (!people.some((person) => person.id === teacher.id)) people.push(teacher);
    const accountIds = people.map((row) => row.id);
    let notes = [];
    let votes = [];
    let lifts = [];
    let traces = [];
    let voting = true;
    if (accountIds.length) {
      try {
        notes = await loadNestedField(accountIds, key);
        notes = notes.filter((note) => !/^(claim|challenge|claim-verdict|checkpoint|checkpoint-judgment|gloss-debate):/.test(String(note.tag || "")));
        const roots = notes.filter((note) => !note.parent_id && !note.held_at);
        votes = roots.flatMap((note) => asArray(note.votes));
        lifts = roots.flatMap((note) => asArray(note.lifts));
        traces = roots.flatMap((note) => asArray(note.traces)).filter((trace) => trace.status === "listed");
      } catch {
        const book = key.split("::")[0];
        notes = (await store.sharedNotesFor(accountIds, book)).filter((note) => note.unit === key && !/^(claim|challenge|claim-verdict|checkpoint|checkpoint-judgment|gloss-debate):/.test(String(note.tag || "")));
        const roots = notes.filter((note) => !note.parent_id && !note.held_at);
        const rootIds = roots.map((note) => note.id);
        if (rootIds.length) {
          [votes, lifts, traces] = await Promise.all([
            store.restCall(`/votes?note_id=in.(${rootIds.join(",")})&select=note_id,voter_id,value,reason,q`).catch(() => { voting = false; return []; }),
            store.restCall(`/lifts?note_id=in.(${rootIds.join(",")})&select=note_id,account_id,reason`).catch(() => []),
            store.restCall(`/traces?source_note_id=in.(${rootIds.join(",")})&status=eq.listed&select=*`).catch(() => []),
          ]);
        }
      }
    }
    const base = { at: Date.now(), members: people, notes, votes, lifts, traces, voting };
    baseCache.set(baseKey, base);
    if (baseCache.size > 200) baseCache.delete(baseCache.keys().next().value);
    return base;
  })();
  baseInflight.set(baseKey, promise);
  try {
    return await promise;
  } finally {
    baseInflight.delete(baseKey);
  }
}

/** The field for one text: root threads, replies, lifts, traces and the votes on roots. */
export async function fieldForThreads(account, key, sectionIds) {
  const cacheKey = `${account.id}|${key}|${[...sectionIds].sort().join(",")}`;
  const cached = fieldCache.get(cacheKey);
  if (cached && Date.now() - cached.at < FIELD_TTL_MS) return cached.groups;
  const remember = (groups) => {
    fieldCache.set(cacheKey, { at: Date.now(), groups });
    if (fieldCache.size > 300) fieldCache.delete(fieldCache.keys().next().value);
    return groups;
  };

  const base = await loadBase(key, sectionIds);
  const { members, notes, votes, lifts, traces, voting } = base;
  if (!notes.length) return remember([]);

  const visible = notes.filter((note) => !note.held_at);
  const roots = visible.filter((note) => !note.parent_id);
  const repliesByThread = new Map();
  for (const note of visible.filter((n) => n.parent_id)) {
    const list = repliesByThread.get(note.thread_id || note.parent_id) || [];
    list.push(note);
    repliesByThread.set(note.thread_id || note.parent_id, list);
  }

  const roleById = new Map(members.map((row) => [row.id, row.role || "pupil"]));
  const seesPaste = account.role === "teacher";
  const penById = new Map(members.map((row) => [row.id, row.pen_name || "a reader"]));
  const myVotes = new Map(votes.filter((vote) => vote.voter_id === account.id).map((vote) => [vote.note_id, Number(vote.value)]));
  const liftByNote = new Map(lifts.map((lift) => [lift.note_id, lift]));
  const tracesByNote = new Map();
  for (const trace of traces) {
    const list = tracesByNote.get(trace.source_note_id) || [];
    list.push(trace);
    tracesByNote.set(trace.source_note_id, list);
  }
  const votesByNote = new Map();
  for (const vote of votes) {
    const list = votesByNote.get(vote.note_id) || [];
    list.push(vote);
    votesByNote.set(vote.note_id, list);
  }

  const groups = new Map();
  for (const note of roots) {
    const paragraph = paragraphOf(key, note.from_word);
    const list = groups.get(paragraph) || [];
    const replyRows = repliesByThread.get(note.id) || [];
    const traceRows = tracesByNote.get(note.id) || [];
    const voteRows = votesByNote.get(note.id) || [];
    const heat = heatFor({
      participants: new Set([note.account_id, ...replyRows.map((reply) => reply.account_id), ...voteRows.map((vote) => vote.voter_id)]).size,
      replies: replyRows.length,
      helpful: voteRows.filter((vote) => Number(vote.value) === 1).length,
      lifts: liftByNote.has(note.id) ? 1 : 0,
      traces: traceRows.length,
      ageDays: Math.max(0, (Date.now() - new Date(note.created_at).getTime()) / 86400000),
    });
    list.push({
      id: note.id,
      accountId: note.account_id,
      penName: penById.get(note.account_id) || "a reader",
      role: roleById.get(note.account_id) || "pupil",
      body: note.body || "",
      quote: note.quote || "",
      tag: note.tag || "observation",
      created: note.created_at,
      pasteCue: seesPaste ? pasteCue(note.paste_meta) : null,
      from: note.from_word,
      to: note.to_word,
      myVote: myVotes.get(note.id) || 0,
      lifted: Boolean(liftByNote.get(note.id)),
      liftedBy: liftByNote.get(note.id) ? penById.get(liftByNote.get(note.id).account_id) || "a reader" : "",
      liftReason: liftByNote.get(note.id)?.reason || "",
      heat,
      replies: replyRows.map((reply) => ({
        id: reply.id,
        parentId: reply.parent_id || null,
        accountId: reply.account_id,
        penName: penById.get(reply.account_id) || "a reader",
        role: roleById.get(reply.account_id) || "pupil",
        body: reply.body || "",
        created: reply.created_at,
        pasteCue: seesPaste ? pasteCue(reply.paste_meta) : null,
      })),
      traces: traceRows.map((trace) => ({
        id: trace.id,
        relation: trace.relation,
        targetBook: trace.target_book,
        targetUnit: trace.target_unit,
        evidence: trace.evidence,
        by: penById.get(trace.account_id) || "a reader",
      })),
      votes: voteRows.map((vote) => ({
        voter: vote.voter_id,
        value: Number(vote.value),
        q: Number(vote.q) || 0,
        role: roleById.get(vote.voter_id) || "pupil",
        reason: vote.reason || "",
      })),
    });
    groups.set(paragraph, list);
  }

  const finalGroups = [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([paragraph, comments]) => {
      const pinnedCount = comments.filter((comment) => comment.accountId === account.id || roleById.get(comment.accountId) === "teacher").length;
        const field = chooseField(comments.map((comment) => ({ ...comment, pin: comment.accountId === account.id || roleById.get(comment.accountId) === "teacher" })), Math.max(5, Math.min(12, pinnedCount)));
      const overlapping = new Set();
      for (let i = 0; i < comments.length; i += 1) {
        for (let j = i + 1; j < comments.length; j += 1) {
          const a = comments[i];
          const b = comments[j];
          if (!(Number(a.to) < Number(b.from) || Number(b.to) < Number(a.from))) {
            overlapping.add(a.id);
            overlapping.add(b.id);
          }
        }
      }
      const overlap = overlapping.size;
      const hottest = Math.max(0, ...comments.map((comment) => comment.heat?.level || 0));
      const heat = { level: Math.min(5, hottest + (overlap > 1 ? 1 : 0)), overlap };
      return { paragraph, lead: field.lead, visible: field.visible, hidden: field.hidden, voting, heat };
    });

  const scoreIds = [...new Set(finalGroups.flatMap((group) => [
    ...(group.visible || []).map((note) => note.accountId),
    ...(group.hidden || []).map((note) => note.accountId),
    ...(group.visible || []).flatMap((note) => (note.replies || []).map((reply) => reply.accountId)),
    ...(group.hidden || []).flatMap((note) => (note.replies || []).map((reply) => reply.accountId)),
  ]).filter(Boolean))];
  const scoreRows = scoreIds.length ? await weeklyStanding(scoreIds).catch(() => []) : [];
  const scoreById = new Map(scoreRows.map((row) => [row.id, Number(row.rating) || 0]));
  for (const group of finalGroups) {
    for (const note of [...(group.visible || []), ...(group.hidden || [])]) {
      note.weeklyScore = scoreById.get(note.accountId) || 0;
      for (const reply of note.replies || []) reply.weeklyScore = scoreById.get(reply.accountId) || 0;
    }
  }
  return remember(finalGroups);
}


/** Cast, change or withdraw a vote on a root thread, weighted by local standing. */
export async function castVote(account, noteId, value, restatement, reason) {
  const notes = await store.restCall(`/notes?id=eq.${enc(noteId)}&deleted_at=is.null&select=*`).catch(() => []);
  const note = notes[0];
  if (!note || !note.shared) return { ok: false, status: 404, error: "That note is not in the class field." };
  if (note.parent_id) return { ok: false, status: 400, error: "Vote on the thread, not on a reply." };
  if (note.account_id === account.id) return { ok: false, status: 400, error: "You cannot vote on your own note." };

  const base = await qualification(account, note.unit);
  if (base < Q_MIN) return { ok: false, status: 403, error: "Read this text before you judge a note on it." };

  const restatementText = String(restatement || "").trim().slice(0, 400);
  const reasonText = String(reason || "").trim();
  if (value === -1 && !["off", "misread", "hostile"].includes(reasonText)) return { ok: false, status: 400, error: "Say why it does not belong." };

  const q = await standingWeight(account.id, note.unit, base);
  const existing = await store.restCall(`/votes?note_id=eq.${enc(noteId)}&voter_id=eq.${enc(account.id)}&select=id`).catch(() => []);
  if (value === 0) {
    if (existing[0]) await store.restCall(`/votes?id=eq.${existing[0].id}`, { method: "DELETE" });
  } else if (existing[0]) {
    await store.restCall(`/votes?id=eq.${existing[0].id}`, {
      method: "PATCH",
      body: { value, reason: value === -1 ? reasonText : null, restatement: restatementText, q, updated_at: new Date().toISOString() },
    });
  } else {
    await store.restCall("/votes", {
      method: "POST",
      body: { note_id: noteId, voter_id: account.id, value, reason: value === -1 ? reasonText : null, restatement: restatementText, q },
    });
  }
  return { ok: true, q };
}

/** Reply to a root thread. The reply inherits the root's anchor; it is not separately voted. */
export async function replyToThread(account, parentId, bodyText, pasteMeta = null) {
  const parents = await store.restCall(`/notes?id=eq.${enc(parentId)}&deleted_at=is.null&select=*`).catch(() => []);
  const parent = parents[0];
  if (!parent || !parent.shared) return { ok: false, status: 404, error: "That thread is not open." };
  let depth = 0;
  let cursor = parent;
  while (cursor.parent_id && depth < 4) {
    const up = await store.restCall(`/notes?id=eq.${enc(cursor.parent_id)}&select=id,parent_id,thread_id&limit=1`).catch(() => []);
    if (!up[0]) break;
    cursor = up[0];
    depth += 1;
  }
  if (depth >= 2) return { ok: false, status: 400, error: "Threads run three levels deep. Reply to the thread above this one." };
  const text = String(bodyText || "").trim().slice(0, 400);
  if (text.length < 2) return { ok: false, status: 400, error: "Say something first." };
  const base = await qualification(account, parent.unit);
  if (base < Q_MIN) return { ok: false, status: 403, error: "Read this text before you reply." };
  const rootId = parent.thread_id || parent.id;
  const duplicate = await store.restCall(`/notes?account_id=eq.${enc(account.id)}&parent_id=eq.${enc(parent.id)}&body=eq.${enc(text)}&deleted_at=is.null&select=id,created_at&order=created_at.desc&limit=1`).catch(() => []);
  if (duplicate[0] && Date.now() - new Date(duplicate[0].created_at).getTime() < 10 * 60 * 1000) {
    return { ok: true, id: duplicate[0].id, rootId, unit: parent.unit, duplicate: true };
  }
  const id = randomUUID();
  await store.createNote({
    id,
    account_id: account.id,
    unit: parent.unit,
    from_word: parent.from_word,
    to_word: parent.to_word,
    quote: "",
    body: text,
    tag: "reply",
    shared: true,
    parent_id: parent.id,
    thread_id: rootId,
    paste_meta: pasteMeta,
  });
  // A double request can pass the check above at the same instant. Keep the
  // oldest of any identical replies and remove the rest before returning.
  const same = await store.restCall(`/notes?account_id=eq.${enc(account.id)}&parent_id=eq.${enc(parent.id)}&body=eq.${enc(text)}&deleted_at=is.null&select=id,created_at&order=created_at.asc&limit=10`).catch(() => []);
  for (const row of same.slice(1)) {
    await store.restCall(`/notes?id=eq.${enc(row.id)}`, { method: "PATCH", body: { deleted_at: new Date().toISOString() } }).catch(() => {});
  }
  if (same[0] && same[0].id !== id) {
    return { ok: true, id: same[0].id, rootId, unit: parent.unit, duplicate: true };
  }
  const { screenAndFlag } = await import("./review.mjs");
  await screenAndFlag({ noteId: id, body: text, unit: parent.unit, accountId: account.id });
  return { ok: true, id, rootId, unit: parent.unit };
}

/** Lift: another reader's thread becomes eligible for the field. Counts toward M, never toward S. */
export async function liftThread(account, noteId, reason) {
  const notes = await store.restCall(`/notes?id=eq.${enc(noteId)}&deleted_at=is.null&select=*`).catch(() => []);
  const note = notes[0];
  if (!note || !note.shared || note.parent_id) return { ok: false, status: 404, error: "That thread is not liftable." };
  if (note.account_id === account.id) return { ok: false, status: 400, error: "You cannot lift your own reading." };
  const base = await qualification(account, note.unit);
  if (base < Q_MIN) return { ok: false, status: 403, error: "Read this text before you lift another reader." };
  const text = String(reason || "").trim().slice(0, 300);
  if (text.length < 15) return { ok: false, status: 400, error: "Say what the class would miss without this reading." };
  const { screenVisibleText } = await import("./review.mjs");
  const safety = await screenVisibleText({ accountId: account.id, text, unit: note.unit });
  if (!safety.ok) return { ok: false, status: safety.status || 400, error: safety.error };

  const recent = await store.restCall(`/lifts?account_id=eq.${enc(account.id)}&select=created_at&order=created_at.desc&limit=1`).catch(() => []);
  if (recent[0] && !liftReady(recent[0].created_at)) {
    return { ok: false, status: 429, error: "Your lift is recharging. It will be ready in a day or two." };
  }
  const already = await store.restCall(`/lifts?account_id=eq.${enc(account.id)}&note_id=eq.${enc(noteId)}&select=id`).catch(() => []);
  if (already[0]) return { ok: false, status: 400, error: "You have already lifted this threading." };
  await store.restCall("/lifts", { method: "POST", body: { account_id: account.id, note_id: noteId, reason: text } });
  await refreshStanding(account.id, note.unit);
  return { ok: true };
}

/** Trace: a typed, evidenced connection from a thread to another text. */
export async function traceThread(account, noteId, targetBook, targetUnit, relation, evidence) {
  const relations = ["echo", "source", "answer", "translation", "adaptation"];
  if (!relations.includes(relation)) return { ok: false, status: 400, error: "Choose a relation." };
  const notes = await store.restCall(`/notes?id=eq.${enc(noteId)}&deleted_at=is.null&select=*`).catch(() => []);
  const note = notes[0];
  if (!note || !note.shared || note.parent_id) return { ok: false, status: 404, error: "That thread is not traceable." };
  const sourceBook = String(note.unit || "").split("::")[0];
  if (!targetBook) return { ok: false, status: 400, error: "Choose the text this reference points to." };
  if (!targetUnit) return { ok: false, status: 400, error: "Choose the chapter or poem this reference points to." };
  const { CATALOGUE } = await import("./catalogue.mjs");
  const target = CATALOGUE.find((book) => book.slug === targetBook);
  if (!target) return { ok: false, status: 400, error: "That text is not on the shelf." };
  if (!(target.units || []).some((unit) => unit.title === targetUnit)) {
    return { ok: false, status: 400, error: "That chapter or poem is not in the target text." };
  }
  const base = await qualification(account, note.unit);
  if (base < Q_MIN) return { ok: false, status: 403, error: "Read this text before you trace a connection." };
  const text = String(evidence || "").trim().slice(0, 400);
  if (text.length < 20) return { ok: false, status: 400, error: "Name the evidence 鈥?the phrase, the date, the edition." };

  const { screenVisibleText } = await import("./review.mjs");
  const safety = await screenVisibleText({ accountId: account.id, text, unit: note.unit });
  if (!safety.ok) return { ok: false, status: safety.status || 400, error: safety.error };
  const recent = await store.restCall(`/traces?account_id=eq.${enc(account.id)}&select=created_at&order=created_at.desc&limit=1`).catch(() => []);
  if (recent[0] && !traceReady(recent[0].created_at)) {
    return { ok: false, status: 429, error: "Your trace is recharging. It will be ready in a day or two." };
  }
  await store.restCall("/traces", {
    method: "POST",
    body: {
      account_id: account.id,
      source_note_id: noteId,
      target_book: targetBook,
      target_unit: String(targetUnit || "").slice(0, 200),
      relation,
      evidence: text,
    },
  });
  await refreshStanding(account.id, note.unit);
  invalidateFieldCache();
  return { ok: true };
}

export async function tracesFor(book, viewer = null) {
  let rows = await store.restCall(`/traces?target_book=eq.${enc(book)}&status=eq.listed&select=*&order=created_at.desc&limit=100`).catch(() => []);
  if (!rows.length) return [];
  const ids = [...new Set(rows.map((row) => row.source_note_id))];
  let notes = await store.restCall(`/notes?id=in.(${ids.join(",")})&select=id,account_id,unit,quote,body`).catch(() => []);
  if (viewer && viewer.is_operator !== true) {
    const sections = viewer.role === "teacher"
      ? await store.sectionsFor(viewer.id).catch(() => [])
      : await store.sectionsForPupil(viewer.id).catch(() => []);
    const mine = new Set(sections.map((section) => section.id));
    const authorIds = [...new Set(notes.map((note) => note.account_id).filter(Boolean))];
    const memberships = authorIds.length
      ? await store.restAll(`/section_memberships?account_id=in.(${authorIds.map(enc).join(",")})&ended_at=is.null&select=account_id,section_id&limit=1000`).catch(() => [])
      : [];
    const allowedAuthors = new Set(memberships.filter((row) => mine.has(row.section_id)).map((row) => row.account_id));
    notes = notes.filter((note) => allowedAuthors.has(note.account_id));
    const allowedNotes = new Set(notes.map((note) => note.id));
    rows = rows.filter((row) => allowedNotes.has(row.source_note_id));
    if (!rows.length) return [];
  }
  const accounts = await store.restCall(`/accounts?id=in.(${[...new Set(notes.map((n) => n.account_id))].join(",")})&select=id,pen_name`).catch(() => []);
  const pen = new Map(accounts.map((a) => [a.id, a.pen_name || "a reader"]));
  const byId = new Map(notes.map((n) => [n.id, n]));
  return rows.map((row) => {
    const note = byId.get(row.source_note_id);
    return {
      id: row.id,
      relation: row.relation,
      evidence: row.evidence,
      targetUnit: row.target_unit,
      fromBook: note ? String(note.unit || "").split("::")[0] : "",
      fromUnit: note ? String(note.unit || "").split("::").slice(2).join("::") : "",
      quote: note?.quote || "",
      body: note?.body || "",
      by: note ? pen.get(note.account_id) || "a reader" : "a reader",
    };
  });
}

export async function targetsFor(currentBook) {
  const { CATALOGUE } = await import("./catalogue.mjs");
  const books = CATALOGUE
    .map((book) => ({
      slug: book.slug,
      title: book.title,
      author: book.author,
      current: book.slug === currentBook,
      units: (book.units || []).map((unit) => ({ index: unit.index, title: unit.title })),
    }))
    .filter((book) => book.units.length);
  return books.sort((a, b) => Number(b.current) - Number(a.current) || a.title.localeCompare(b.title));
}

export async function vetoTrace(traceId) {
  await store.restCall(`/traces?id=eq.${enc(traceId)}`, { method: "PATCH", body: { status: "vetoed" } });
  return { ok: true };
}
