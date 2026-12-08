// CLASS BOARD — public within one section, pseudonymous, never indexed.
// A prompt is a post; answers and comments are public to the section.
import * as store from "./store.mjs";
import { promptsFor, promptById } from "./discourse.mjs";
import { logEvent } from "./events.mjs";
import { notify } from "./notifications.mjs";

const enc = encodeURIComponent;
const PROMPT = "discourse_prompt";
const ANSWER = "board_answer";
const COMMENT = "board_comment";
const BODY_LIMIT = 4000;
const POST_LIMIT = 8;
const POST_WINDOW_MINUTES = 10;
const REPORT_LIMIT = 10;

async function postsInWindow(account, tag, minutes) {
  const since = new Date(Date.now() - minutes * 60 * 1000).toISOString();
  return store.restCall(`/notes?account_id=eq.${enc(account.id)}&tag=eq.${enc(tag)}&created_at=gte.${enc(since)}&deleted_at=is.null&select=id&limit=${POST_LIMIT + 1}`).catch(() => []);
}

async function reportsToday(account) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  return store.restCall(`/events?account_id=eq.${enc(account.id)}&kind=eq.board-report&at=gte.${enc(since)}&select=id&limit=${REPORT_LIMIT + 1}`).catch(() => []);
}

async function lockState(promptIds) {
  if (!promptIds.length) return new Map();
  const wanted = new Set(promptIds);
  const rows = await store.restCall("/events?kind=eq.board-lock&select=meta,at&order=at.desc&limit=5000").catch(() => []);
  const state = new Map();
  for (const row of rows) {
    const prompt = String(row.meta?.prompt || "");
    if (!wanted.has(prompt) || state.has(prompt)) continue;
    state.set(prompt, row.meta?.locked === true);
  }
  return state;
}

async function isLocked(promptId) {
  const state = await lockState([promptId]);
  return state.get(promptId) === true;
}

const accountNames = async (sectionId) => {
  const people = await store.accountsInSections([sectionId]).catch(() => []);
  return new Map(people.map((person) => [person.id, person.pen_name || "a reader"]));
};

const votesFor = async (ids) => {
  if (!ids.length) return new Map();
  const rows = await store.restCall(`/votes?note_id=in.(${ids.map(enc).join(",")})&select=note_id,voter_id,value&limit=5000`).catch(() => []);
  const map = new Map();
  for (const row of rows) {
    if (!map.has(row.note_id)) map.set(row.note_id, []);
    map.get(row.note_id).push(row);
  }
  return map;
};

const sectionOf = (prompt) => String(prompt?.unit || "").split("::")[1] || "";

export async function boardForSection(sectionId, viewer) {
  if (!sectionId) return [];
  const prompts = await promptsFor([sectionId]);
  if (!prompts.length) return [];
  const promptIds = prompts.map((prompt) => prompt.id);
  const locks = await lockState(promptIds);
  const answers = await store.restCall(`/notes?tag=eq.${ANSWER}&thread_id=in.(${promptIds.map(enc).join(",")})&deleted_at=is.null&shared=is.true&select=id,account_id,unit,body,tag,thread_id,parent_id,created_at&order=created_at.asc&limit=1000`).catch(() => []);
  const answerIds = answers.map((answer) => answer.id);
  const comments = answerIds.length
    ? await store.restCall(`/notes?tag=eq.${COMMENT}&thread_id=in.(${answerIds.map(enc).join(",")})&deleted_at=is.null&shared=is.true&select=id,account_id,unit,body,tag,thread_id,parent_id,created_at&order=created_at.asc&limit=2000`).catch(() => [])
    : [];
  const allIds = [...promptIds, ...answerIds, ...comments.map((comment) => comment.id)];
  const votes = await votesFor(allIds);
  const names = await accountNames(sectionId);
  const answersByPrompt = new Map();
  for (const answer of answers) {
    if (!answersByPrompt.has(answer.thread_id)) answersByPrompt.set(answer.thread_id, []);
    answersByPrompt.get(answer.thread_id).push(answer);
  }
  const commentsByAnswer = new Map();
  for (const comment of comments) {
    if (!commentsByAnswer.has(comment.thread_id)) commentsByAnswer.set(comment.thread_id, []);
    commentsByAnswer.get(comment.thread_id).push(comment);
  }
  const attachVotes = (row) => {
    const list = votes.get(row.id) || [];
    return { ...row, score: list.reduce((sum, vote) => sum + Number(vote.value || 0), 0), myVote: list.find((vote) => vote.voter_id === viewer?.id)?.value || 0 };
  };
  return prompts.map((prompt) => {
    const promptAnswers = (answersByPrompt.get(prompt.id) || []).map((answer) => ({
      ...attachVotes(answer),
      penName: names.get(answer.account_id) || "a reader",
      comments: (commentsByAnswer.get(answer.id) || []).map((comment) => ({ ...attachVotes(comment), penName: names.get(comment.account_id) || "a reader" })),
    }));
    return {
      ...attachVotes(prompt),
      sectionId,
      teacher: prompt.account_id,
      locked: locks.get(prompt.id) === true,
      answers: promptAnswers,
      answerCount: promptAnswers.length,
      commentCount: promptAnswers.reduce((sum, answer) => sum + answer.comments.length, 0),
    };
  });
}

export async function boardThread(promptId, viewer) {
  const prompt = await promptById(promptId);
  if (!prompt) return null;
  const sectionId = sectionOf(prompt);
  const prompts = await boardForSection(sectionId, viewer);
  return prompts.find((row) => row.id === promptId) || null;
}

export async function saveBoardAnswer(account, { promptId, body }) {
  if (!account || !promptId) return { ok: false, error: "Choose a question first." };
  const prompt = await promptById(promptId);
  if (!prompt) return { ok: false, error: "That question is not open." };
  const sectionId = sectionOf(prompt);
  const sections = account.role === "teacher" ? await store.sectionsFor(account.id).catch(() => []) : await store.sectionsForPupil(account.id).catch(() => []);
  if (!sections.some((section) => section.id === sectionId)) return { ok: false, error: "That board is not in one of your classes." };
  if (await isLocked(prompt.id)) return { ok: false, error: "This thread is locked by the steward." };
  const text = String(body || "").trim().slice(0, BODY_LIMIT);
  if (text.length < 2) return { ok: false, error: "Write something first." };
  const existing = await store.restCall(`/notes?account_id=eq.${enc(account.id)}&tag=eq.${ANSWER}&thread_id=eq.${enc(prompt.id)}&deleted_at=is.null&select=id&limit=1`).catch(() => []);
  if (existing[0]) {
    await store.restCall(`/notes?id=eq.${enc(existing[0].id)}`, { method: "PATCH", body: { body: text, shared: true } });
    return { ok: true, id: existing[0].id };
  }
  if ((await postsInWindow(account, ANSWER, POST_WINDOW_MINUTES)).length >= POST_LIMIT) {
    return { ok: false, error: "You are posting too quickly. Wait a few minutes before answering again." };
  }
  const id = crypto.randomUUID();
  await store.restCall("/notes", {
    method: "POST",
    body: { id, account_id: account.id, unit: prompt.unit, from_word: 0, to_word: 0, quote: "", body: text, tag: ANSWER, shared: true, parent_id: prompt.id, thread_id: prompt.id },
  });
  return { ok: true, id };
}

export async function saveBoardComment(account, { answerId, body }) {
  if (!account || !answerId) return { ok: false, error: "Choose an answer first." };
  const rows = await store.restCall(`/notes?id=eq.${enc(answerId)}&tag=eq.${ANSWER}&deleted_at=is.null&select=id,account_id,unit,thread_id&limit=1`).catch(() => []);
  const answer = rows[0];
  if (!answer) return { ok: false, error: "That answer is not open." };
  const sectionId = sectionOf(answer);
  const sections = account.role === "teacher" ? await store.sectionsFor(account.id).catch(() => []) : await store.sectionsForPupil(account.id).catch(() => []);
  if (!sections.some((section) => section.id === sectionId)) return { ok: false, error: "That board is not in one of your classes." };
  if (await isLocked(answer.thread_id)) return { ok: false, error: "This thread is locked by the steward." };
  const text = String(body || "").trim().slice(0, BODY_LIMIT);
  if (text.length < 2) return { ok: false, error: "Write something first." };
  if ((await postsInWindow(account, COMMENT, POST_WINDOW_MINUTES)).length >= POST_LIMIT * 2) {
    return { ok: false, error: "You are replying too quickly. Wait a few minutes before replying again." };
  }
  const id = crypto.randomUUID();
  await store.restCall("/notes", {
    method: "POST",
    body: { id, account_id: account.id, unit: answer.unit, from_word: 0, to_word: 0, quote: "", body: text, tag: COMMENT, shared: true, parent_id: answer.id, thread_id: answer.id },
  });
  return { ok: true, id, promptId: answer.thread_id };
}

export async function voteOnBoard(account, { targetId, value = 1 }) {
  if (!account || !targetId) return { ok: false, error: "Choose something to vote on." };
  const rows = await store.restCall(`/notes?id=eq.${enc(targetId)}&deleted_at=is.null&select=id,account_id,unit,tag&limit=1`).catch(() => []);
  const target = rows[0];
  if (!target || ![PROMPT, ANSWER, COMMENT].includes(target.tag)) return { ok: false, error: "That is not a board item." };
  const sectionId = sectionOf(target);
  const sections = account.role === "teacher" ? await store.sectionsFor(account.id).catch(() => []) : await store.sectionsForPupil(account.id).catch(() => []);
  if (!sections.some((section) => section.id === sectionId)) return { ok: false, error: "That board is not in one of your classes." };
  if (target.account_id === account.id) return { ok: false, error: "You cannot vote on your own post." };
  if (Number(value) !== 1) return { ok: false, error: "Class board votes are upvotes." };
  const existing = await store.restCall(`/votes?note_id=eq.${enc(targetId)}&voter_id=eq.${enc(account.id)}&select=id&limit=1`).catch(() => []);
  if (existing[0]) return { ok: false, error: "You already upvoted this." };
  await store.restCall("/votes", { method: "POST", body: { note_id: targetId, voter_id: account.id, value: 1, restatement: "class board upvote", q: 1 } });
  return { ok: true, sectionId };
}

// deployment marker: class board

export async function reportBoardItem(account, { targetId, reason }) {
  if (!account || !targetId) return { ok: false, error: "Choose something to report." };
  const rows = await store.restCall(`/notes?id=eq.${enc(targetId)}&deleted_at=is.null&select=id,account_id,unit,tag,thread_id&limit=1`).catch(() => []);
  const target = rows[0];
  if (!target || ![PROMPT, ANSWER, COMMENT].includes(target.tag)) return { ok: false, error: "That is not a board item." };
  const sectionId = sectionOf(target);
  const sections = account.role === "teacher" ? await store.sectionsFor(account.id).catch(() => []) : await store.sectionsForPupil(account.id).catch(() => []);
  if (!sections.some((section) => section.id === sectionId)) return { ok: false, error: "That board is not in one of your classes." };
  if (target.account_id === account.id) return { ok: false, error: "You cannot report your own post." };
  if ((await reportsToday(account)).length >= REPORT_LIMIT) return { ok: false, error: "You have sent several reports today. Ask your steward directly if this is urgent." };
  let promptId = target.tag === PROMPT ? target.id : target.thread_id || "";
  if (target.tag === COMMENT && target.thread_id) {
    const parent = await store.restCall(`/notes?id=eq.${enc(target.thread_id)}&select=thread_id&limit=1`).catch(() => []);
    promptId = parent[0]?.thread_id || "";
  }
  await logEvent({ kind: "board-report", accountId: account.id, unit: target.unit, meta: { target: target.id, prompt: promptId, section: sectionId, tag: target.tag, reason: String(reason || "").trim().slice(0, 300) } });
  const sectionRows = await store.restCall(`/sections?id=eq.${enc(sectionId)}&select=teacher_id,name&limit=1`).catch(() => []);
  const teacherId = sectionRows[0]?.teacher_id;
  if (teacherId) {
    await notify({
      accountId: teacherId,
      kind: "board-report",
      sectionId,
      actorId: account.id,
      targetUrl: promptId ? `/discourse/open?id=${enc(promptId)}` : `/discourse?section=${enc(sectionId)}`,
      preview: `A reader reported a board ${target.tag.replace("board_", "")}: ${String(reason || "reader concern").slice(0, 80)}`,
    }).catch(() => {});
  }
  return { ok: true, sectionId, promptId };
}

export async function removeBoardItem(account, { targetId }) {  if (!account || !targetId) return { ok: false, error: "Choose something to remove." };
  const rows = await store.restCall(`/notes?id=eq.${enc(targetId)}&deleted_at=is.null&select=id,account_id,unit,tag,thread_id&limit=1`).catch(() => []);
  const target = rows[0];
  if (!target || ![PROMPT, ANSWER, COMMENT].includes(target.tag)) return { ok: false, error: "That is not a board item." };
  const sectionId = sectionOf(target);
  const isTeacher = account.role === "teacher";
  const sections = isTeacher ? await store.sectionsFor(account.id).catch(() => []) : await store.sectionsForPupil(account.id).catch(() => []);
  if (!sections.some((section) => section.id === sectionId)) return { ok: false, error: "That board is not in one of your classes." };
  if (!isTeacher && target.account_id !== account.id) return { ok: false, error: "You can only remove your own posts." };
  await store.restCall(`/notes?id=eq.${enc(target.id)}`, { method: "PATCH", body: { deleted_at: new Date().toISOString(), shared: false } });
  return { ok: true, sectionId, promptId: target.thread_id || target.id };
}

export async function setBoardLock(account, { promptId, locked }) {
  if (!account || account.role !== "teacher") return { ok: false, error: "Only a steward can lock a thread." };
  const prompt = await promptById(promptId);
  if (!prompt) return { ok: false, error: "That question is not available." };
  const sectionId = sectionOf(prompt);
  const sections = await store.sectionsFor(account.id).catch(() => []);
  if (!sections.some((section) => section.id === sectionId)) return { ok: false, error: "That board is not in one of your classes." };
  await logEvent({ kind: "board-lock", accountId: account.id, unit: prompt.unit, meta: { prompt: prompt.id, section: sectionId, locked: Boolean(locked) } });
  return { ok: true, sectionId, locked: Boolean(locked) };
}
