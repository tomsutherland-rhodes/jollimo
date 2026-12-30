// CLASS BOARD — public within one section, pseudonymous, never indexed.
// A prompt is a post; answers and comments are public to the section.
import { pasteCue } from "./paste-origin.mjs";
import * as store from "./store.mjs";
import { promptsFor, promptById, createPrompt } from "./discourse.mjs";
import { logEvent } from "./events.mjs";
import { notify } from "./notifications.mjs";
import { isOperator } from "./operator.mjs";

const enc = encodeURIComponent;
const PROMPT = "discourse_prompt";
const ANSWER = "board_answer";
const COMMENT = "board_comment";
const PIN = "board-pin";
const ENDORSE = "board-endorse";
const POLL = "board-poll";
const POLL_VOTE = "board-poll-vote";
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
  const rows = await store.restAll("/events?kind=eq.board-lock&select=meta,at&order=at.desc&limit=5000").catch(() => []);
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

async function eventState(kind, field, ids) {
  if (!ids.length) return new Map();
  const wanted = new Set(ids.map(String));
  const rows = await store.restAll(`/events?kind=eq.${enc(kind)}&select=meta,at&order=at.desc&limit=5000`).catch(() => []);
  const state = new Map();
  for (const row of rows) {
    const key = String(row.meta?.[field] || "");
    if (!wanted.has(key) || state.has(key)) continue;
    state.set(key, row.meta);
  }
  return state;
}

async function pollVotesFor(promptIds) {
  const wanted = new Set(promptIds.map(String));
  const rows = await store.restAll(`/events?kind=eq.${enc(POLL_VOTE)}&select=meta,account_id,at&order=at.desc&limit=5000`).catch(() => []);
  const out = new Map();
  for (const row of rows) {
    const prompt = String(row.meta?.prompt || "");
    if (!wanted.has(prompt)) continue;
    if (!out.has(prompt)) out.set(prompt, { counts: {}, total: 0, byAccount: new Map() });
    const bucket = out.get(prompt);
    if (bucket.byAccount.has(row.account_id)) continue;
    const option = String(row.meta?.option || "");
    bucket.byAccount.set(row.account_id, option);
    bucket.counts[option] = (bucket.counts[option] || 0) + 1;
    bucket.total += 1;
  }
  return out;
}

const accountNames = async (sectionId) => {
  const people = await store.accountsInSections([sectionId]).catch(() => []);
  return new Map(people.map((person) => [person.id, person.pen_name || "a reader"]));
};

const votesFor = async (ids) => {
  if (!ids.length) return new Map();
  const rows = await store.restAll(`/votes?note_id=in.(${ids.map(enc).join(",")})&select=note_id,voter_id,value&limit=5000`).catch(() => []);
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
  const pins = await eventState(PIN, "prompt", promptIds);
  const answers = await store.restAll(`/notes?tag=eq.${ANSWER}&thread_id=in.(${promptIds.map(enc).join(",")})&deleted_at=is.null&shared=is.true&select=id,account_id,unit,body,tag,thread_id,parent_id,created_at,paste_meta&order=created_at.asc&limit=1000`).catch(() => []);
  const answerIds = answers.map((answer) => answer.id);
  const endorsements = await eventState(ENDORSE, "answer", answerIds);
  const comments = answerIds.length
    ? await store.restAll(`/notes?tag=eq.${COMMENT}&thread_id=in.(${answerIds.map(enc).join(",")})&deleted_at=is.null&shared=is.true&select=id,account_id,unit,body,tag,thread_id,parent_id,created_at,paste_meta&order=created_at.asc&limit=2000`).catch(() => [])
    : [];
  const pollDefs = await eventState(POLL, "prompt", promptIds);
  const pollVotes = await pollVotesFor(promptIds);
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
      endorsed: endorsements.get(answer.id)?.endorsed === true,
      isLead: answer.account_id === prompt.account_id,
      penName: names.get(answer.account_id) || "a reader",
      pasteCue: viewer?.role === "teacher" ? pasteCue(answer.paste_meta) : null,
      comments: (commentsByAnswer.get(answer.id) || []).map((comment) => ({ ...attachVotes(comment), penName: names.get(comment.account_id) || "a reader", pasteCue: viewer?.role === "teacher" ? pasteCue(comment.paste_meta) : null })),
    }));
    const leadReplied = promptAnswers.some((answer) => answer.account_id === prompt.account_id || answer.comments.some((comment) => comment.account_id === prompt.account_id));
    const pollDef = pollDefs.get(prompt.id);
    const pollOptions = Array.isArray(pollDef?.options) ? pollDef.options.map(String) : null;
    const bucket = pollVotes.get(prompt.id);
    const poll = pollOptions && pollOptions.length > 1
      ? {
          options: pollOptions,
          counts: bucket?.counts || {},
          total: bucket?.total || 0,
          myVote: viewer?.id ? bucket?.byAccount.get(viewer.id) || null : null,
        }
      : null;
    return {
      ...attachVotes(prompt),
      sectionId,
      teacher: prompt.account_id,
      locked: locks.get(prompt.id) === true,
      pinned: pins.get(prompt.id)?.pinned === true,
      leadReplied,
      poll,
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

export async function saveBoardAnswer(account, { promptId, body, pasteMeta = null }) {
  if (!account || !promptId) return { ok: false, error: "Choose a question first." };
  const prompt = await promptById(promptId);
  if (!prompt) return { ok: false, error: "That question is not open." };
  const sectionId = sectionOf(prompt);
  const sections = account.role === "teacher" ? await store.sectionsFor(account.id).catch(() => []) : await store.sectionsForPupil(account.id).catch(() => []);
  if (!sections.some((section) => section.id === sectionId)) return { ok: false, error: "That board is not in one of your classes." };
  if (await isLocked(prompt.id)) return { ok: false, error: "This thread is locked by the steward." };
  const text = String(body || "").trim().slice(0, BODY_LIMIT);
  if (text.length < 2) return { ok: false, error: "Write something first." };
  const { screenVisibleText } = await import("./review.mjs");
  const safety = await screenVisibleText({ accountId: account.id, text, unit: prompt.unit });
  if (!safety.ok) return { ok: false, status: safety.status || 400, error: safety.error };
  const existing = await store.restCall(`/notes?account_id=eq.${enc(account.id)}&tag=eq.${ANSWER}&thread_id=eq.${enc(prompt.id)}&deleted_at=is.null&select=id&limit=1`).catch(() => []);
  if (existing[0]) {
    const patch = { body: text, shared: true };
    if (pasteMeta !== null) patch.paste_meta = pasteMeta;
    await store.restCall(`/notes?id=eq.${enc(existing[0].id)}`, { method: "PATCH", body: patch });
    return { ok: true, id: existing[0].id };
  }
  if ((await postsInWindow(account, ANSWER, POST_WINDOW_MINUTES)).length >= POST_LIMIT) {
    return { ok: false, error: "You are posting too quickly. Wait a few minutes before answering again." };
  }
  const id = crypto.randomUUID();
  await store.restCall("/notes", {
    method: "POST",
    body: { id, account_id: account.id, unit: prompt.unit, from_word: 0, to_word: 0, quote: "", body: text, tag: ANSWER, shared: true, parent_id: prompt.id, thread_id: prompt.id, paste_meta: pasteMeta },
  });
  return { ok: true, id };
}

export async function saveBoardComment(account, { answerId, body, pasteMeta = null }) {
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
  const { screenVisibleText } = await import("./review.mjs");
  const safety = await screenVisibleText({ accountId: account.id, text, unit: answer.unit });
  if (!safety.ok) return { ok: false, status: safety.status || 400, error: safety.error };
  if ((await postsInWindow(account, COMMENT, POST_WINDOW_MINUTES)).length >= POST_LIMIT * 2) {
    return { ok: false, error: "You are replying too quickly. Wait a few minutes before replying again." };
  }
  const id = crypto.randomUUID();
  await store.restCall("/notes", {
    method: "POST",
    body: { id, account_id: account.id, unit: answer.unit, from_word: 0, to_word: 0, quote: "", body: text, tag: COMMENT, shared: true, parent_id: answer.id, thread_id: answer.id, paste_meta: pasteMeta },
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

export async function setBoardPin(account, { promptId, pinned }) {
  if (!account || account.role !== "teacher") return { ok: false, error: "Only a club lead can pin a question." };
  const prompt = await promptById(promptId);
  if (!prompt) return { ok: false, error: "That question is not available." };
  const sectionId = sectionOf(prompt);
  const sections = await store.sectionsFor(account.id).catch(() => []);
  if (!sections.some((section) => section.id === sectionId)) return { ok: false, error: "That board is not in one of your classes." };
  await logEvent({ kind: PIN, accountId: account.id, unit: prompt.unit, meta: { prompt: prompt.id, section: sectionId, pinned: Boolean(pinned) } });
  return { ok: true, sectionId, pinned: Boolean(pinned) };
}

export async function setBoardEndorse(account, { answerId, endorsed }) {
  if (!account || account.role !== "teacher") return { ok: false, error: "Only a club lead can endorse an answer." };
  const rows = await store.restCall(`/notes?id=eq.${enc(answerId)}&tag=eq.${enc(ANSWER)}&deleted_at=is.null&select=id,account_id,unit,thread_id&limit=1`).catch(() => []);
  const answer = rows[0];
  if (!answer) return { ok: false, error: "That answer is not open." };
  const sectionId = sectionOf(answer);
  const sections = await store.sectionsFor(account.id).catch(() => []);
  if (!sections.some((section) => section.id === sectionId)) return { ok: false, error: "That board is not in one of your classes." };
  await logEvent({ kind: ENDORSE, accountId: account.id, unit: answer.unit, meta: { answer: answer.id, prompt: answer.thread_id, section: sectionId, endorsed: Boolean(endorsed) } });
  if (endorsed && answer.account_id !== account.id) {
    await notify({
      accountId: answer.account_id,
      kind: "board-endorse",
      sectionId,
      actorId: account.id,
      targetUrl: `/discourse/open?id=${enc(answer.thread_id)}`,
      preview: "Your club lead endorsed your answer.",
    }).catch(() => {});
  }
  return { ok: true, sectionId, promptId: answer.thread_id, endorsed: Boolean(endorsed) };
}

export async function createBoardPoll(account, { sectionId, question, options }) {
  if (!account || (account.role !== "teacher" && !isOperator(account))) return { ok: false, error: "Only a club lead can start a poll." };
  const sections = account.role === "teacher" ? await store.sectionsFor(account.id).catch(() => []) : await store.restAll("/sections?select=id,name&limit=1000").catch(() => []);
  if (!sections.some((section) => section.id === sectionId)) return { ok: false, error: "Choose one of your classes." };
  const clean = [...new Set((Array.isArray(options) ? options : []).map((option) => String(option || "").trim().slice(0, 120)).filter(Boolean))];
  if (clean.length < 2) return { ok: false, error: "A poll needs at least two options." };
  if (clean.length > 6) return { ok: false, error: "A poll can have up to six options." };
  const result = await createPrompt({ sectionId, question, teacherId: account.id });
  if (!result.ok) return result;
  await logEvent({ kind: POLL, accountId: account.id, unit: result.unit, meta: { prompt: result.id, section: sectionId, options: clean } });
  return { ok: true, id: result.id, sectionId };
}

export async function voteOnBoardPoll(account, { promptId, option }) {
  if (!account || !promptId) return { ok: false, error: "Choose a poll first." };
  const prompt = await promptById(promptId);
  if (!prompt) return { ok: false, error: "That poll is not open." };
  const sectionId = sectionOf(prompt);
  const sections = account.role === "teacher" ? await store.sectionsFor(account.id).catch(() => []) : await store.sectionsForPupil(account.id).catch(() => []);
  if (!sections.some((section) => section.id === sectionId)) return { ok: false, error: "That board is not in one of your classes." };
  if (await isLocked(prompt.id)) return { ok: false, error: "This thread is locked by the steward." };
  const poll = (await eventState(POLL, "prompt", [prompt.id])).get(prompt.id);
  const options = Array.isArray(poll?.options) ? poll.options.map(String) : [];
  const choice = String(option || "");
  if (!options.includes(choice)) return { ok: false, error: "Choose one of the options." };
  const existing = await store.restCall(`/events?kind=eq.${enc(POLL_VOTE)}&account_id=eq.${enc(account.id)}&meta->>prompt=eq.${enc(prompt.id)}&select=id&limit=1`).catch(() => []);
  if (existing[0]) return { ok: false, error: "You already voted in this poll." };
  await logEvent({ kind: POLL_VOTE, accountId: account.id, unit: prompt.unit, meta: { prompt: prompt.id, section: sectionId, option: choice } });
  return { ok: true, sectionId, promptId: prompt.id };
}
