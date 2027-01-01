// REVIEW — A TEACHER'S OUTCOME ON A VOTE, AND THE FLAG QUEUE.
//
// A downvote is a claim about a reading. A teacher can uphold it (the reason held) or fail it (it did not). Upheld refreshes
// the voter's standing; failed costs it. Nothing here writes a mark, and a flag never acts on its own.

import * as store from "./store.mjs";
import { standingAt, standingAfterDemonstration } from "./field.mjs";
import { refreshStanding, penaliseStanding } from "./field-game.mjs";
import { judgeDownvote, modelEnabled } from "./moderation-qwen.mjs";
import { logEvent } from "./events.mjs";
import { notify } from "./notifications.mjs";
import { randomUUID } from "node:crypto";

const enc = encodeURIComponent;

// A note in these categories is held out of the class field until a teacher acts.
const HOLD = new Set(["self_harm", "threat", "personal_info", "abuse"]);
export const holdsNote = (categories = []) => categories.some((category) => HOLD.has(category));

/**
 * Actively alert the pupil's steward(s) and every operator when a safeguard
 * flag is urgent. The notification contains no excerpt; it points them at the
 * review queue so the child's words are not pushed onto lock screens.
 */
export async function alertSafeguard({ accountId, categories = [], urgent = false, sectionId = null, targetUrl = "/review#flags", preview = "" } = {}) {
  if (!accountId || (!urgent && !categories.includes("self_harm"))) return;
  const authorSections = await store.sectionsForPupil(accountId).catch(() => []);
  const recipients = new Set(authorSections.map((section) => section.teacher_id).filter(Boolean));
  const operators = await store.restCall("/accounts?is_operator=eq.true&active=is.true&select=id&limit=50").catch(() => []);
  for (const operator of operators) if (operator?.id) recipients.add(operator.id);
  recipients.delete(accountId);
  for (const recipient of recipients) {
    const relevantSection = sectionId || authorSections.find((section) => section.teacher_id === recipient)?.id || authorSections[0]?.id || null;
    await notify({
      accountId: recipient,
      kind: "safeguard",
      sectionId: relevantSection,
      actorId: accountId,
      targetUrl,
      preview: preview || (urgent || categories.includes("self_harm")
        ? "Urgent safeguarding flag — open Review now."
        : "A safeguarding flag needs review."),
    }).catch(() => {});
  }
}

/**
 * A resolved safeguard flag must not leave an "open Review now" alert behind.
 * Staff may have several flags from the same pupil, so only dismiss the alerts
 * once no other open urgent/self-harm flag from that pupil remains.
 */
async function dismissResolvedSafeguardAlerts(accountId) {
  const open = await store.restCall(`/flags?status=eq.open&select=note_id,urgent,categories&limit=500`).catch(() => []);
  const alerting = open.filter((flag) => flag.urgent || (Array.isArray(flag.categories) && flag.categories.includes("self_harm")));
  if (alerting.length) {
    const ids = alerting.map((flag) => flag.note_id).filter(Boolean);
    const notes = ids.length
      ? await store.restCall(`/notes?id=in.(${ids.map(enc).join(",")})&select=id,account_id&limit=500`).catch(() => [])
      : [];
    if (notes.some((note) => note.account_id === accountId)) return;
  }
  await store.restCall(`/notifications?kind=eq.safeguard&actor_id=eq.${enc(accountId)}&dismissed_at=is.null`, {
    method: "PATCH",
    body: { dismissed_at: new Date().toISOString() },
  });
}

async function teacherMemberIds(teacher) {
  const sections = await store.sectionsFor(teacher.id);
  const members = await store.accountsInSections(sections.map((section) => section.id));
  return new Set(members.map((member) => member.id));
}

async function membersOfSections(sectionIds) {
  const members = await store.accountsInSections(sectionIds);
  return members;
}

/** Downvotes in the teacher's classes, with the thread and the reason, and any review already recorded. */
export async function listDownvotes(sectionIds) {
  const members = await membersOfSections(sectionIds);
  const ids = members.map((member) => member.id);
  if (!ids.length) return [];
  const pen = new Map(members.map((member) => [member.id, member.pen_name || "a reader"]));
  const notes = await store.restCall(`/notes?shared=is.true&deleted_at=is.null&account_id=in.(${ids.join(",")})&select=id,account_id,unit,body,quote,created_at&limit=200`).catch(() => []);
  if (!notes.length) return [];
  const noteById = new Map(notes.map((note) => [note.id, note]));
  const votes = await store.restCall(`/votes?note_id=in.(${notes.map((note) => note.id).join(",")})&value=eq.-1&select=id,note_id,voter_id,value,reason,restatement,q,created_at&order=created_at.desc&limit=100`).catch(() => []);
  const reviews = votes.length ? await store.restCall(`/reviews?vote_id=in.(${votes.map((vote) => vote.id).join(",")})&select=vote_id,outcome,note,reviewed_by,created_at`).catch(() => []) : [];
  const reviewByVote = new Map(reviews.map((review) => [review.vote_id, review]));

  return votes.map((vote) => {
    const note = noteById.get(vote.note_id);
    const review = reviewByVote.get(vote.id);
    const proposal = review && !review.reviewed_by ? {
      verdict: String(review.note || "").split(" ")[0] || (review.outcome === "upheld" ? "legitimate" : "failed"),
      note: review.note || "",
    } : null;
    return {
      id: vote.id,
      reason: vote.reason,
      restatement: vote.restatement,
      when: vote.created_at,
      voter: pen.get(vote.voter_id) || "a reader",
      thread: note ? { id: note.id, body: note.body, quote: note.quote, unit: note.unit, author: pen.get(note.account_id) || "a reader", when: note.created_at } : null,
      outcome: review && !proposal ? review.outcome : null,
      reviewNote: review?.note || "",
      proposal,
    };
  }).filter((row) => row.thread);
}

/** Ask Qwen to judge one downvote. It only writes a proposal; it never moves standing. */
export async function judgeVote(teacher, voteId) {
  const votes = await store.restCall(`/votes?id=eq.${enc(voteId)}&select=*&limit=1`).catch(() => []);
  const vote = votes[0];
  if (!vote) return { ok: false, status: 404, error: "That vote no longer exists." };
  if (Number(vote.value) !== -1) return { ok: false, status: 400, error: "Only a downvote is judged." };
  const notes = await store.restCall(`/notes?id=eq.${enc(vote.note_id)}&select=unit,account_id,body,quote&limit=1`).catch(() => []);
  const note = notes[0];
  if (!note) return { ok: false, status: 404, error: "That note no longer exists." };
  const operator = teacher.role === "operator";
  const allowed = operator ? null : await teacherMemberIds(teacher);
  if (!operator && !allowed.has(note.account_id)) return { ok: false, status: 403, error: "That vote is not in one of your classes." };

  const existing = await store.restCall(`/reviews?vote_id=eq.${enc(voteId)}&select=id,outcome,note,reviewed_by&limit=1`).catch(() => []);
  if (existing[0] && existing[0].reviewed_by) {
    return { ok: false, status: 409, error: "That vote has already been decided." };
  }

  const judged = await judgeDownvote({
    note: note.body,
    quote: note.quote,
    unit: note.unit,
    reason: vote.reason,
    restatement: vote.restatement,
  });
  if (!judged) return { ok: false, status: 503, error: modelEnabled() ? "Automatic review was unavailable for this vote. Review it manually." : "Automatic review is switched off. Review it manually." };

  const summary = `${judged.verdict} · ${Math.round(judged.confidence * 100)}% confident · ${judged.summary}${judged.evidence ? ` Evidence: ${judged.evidence}` : ""}`.slice(0, 400);
  const body = { outcome: judged.verdict === "legitimate" ? "upheld" : "failed", note: summary, reviewed_by: null };
  if (existing[0]) await store.restCall(`/reviews?id=eq.${existing[0].id}`, { method: "PATCH", body });
  else await store.restCall("/reviews", { method: "POST", body: { vote_id: voteId, ...body } });
  await logEvent({ kind: "qwen-review", accountId: teacher.id, unit: note.unit, meta: { vote: voteId, verdict: judged.verdict } });
  return { ok: true, proposal: { verdict: judged.verdict, confidence: judged.confidence, note: summary } };
}

/** Record the outcome and move the voter's standing in that field. */
export async function reviewVote(teacher, voteId, outcome, noteText) {
  if (!["upheld", "failed"].includes(outcome)) return { ok: false, status: 400, error: "Choose upheld or failed." };
  const votes = await store.restCall(`/votes?id=eq.${enc(voteId)}&select=*&limit=1`).catch(() => []);
  const vote = votes[0];
  if (!vote) return { ok: false, status: 404, error: "That vote no longer exists." };
  if (Number(vote.value) !== -1) return { ok: false, status: 400, error: "Only a downvote is reviewed." };
  const notes = await store.restCall(`/notes?id=eq.${enc(vote.note_id)}&select=unit,account_id&limit=1`).catch(() => []);
  const note = notes[0];
  const unit = note?.unit || "";
  const operator = teacher.role === "operator";
  const allowed = operator ? null : await teacherMemberIds(teacher);
  if (!note || (!operator && !allowed.has(note.account_id))) return { ok: false, status: 403, error: "That vote is not in one of your classes." };

  const existing = await store.restCall(`/reviews?vote_id=eq.${enc(voteId)}&select=id,note,reviewed_by&limit=1`).catch(() => []);
  const body = { outcome, note: String(noteText || existing[0]?.note || "").slice(0, 400), reviewed_by: teacher.id };
  if (existing[0]) await store.restCall(`/reviews?id=eq.${existing[0].id}`, { method: "PATCH", body });
  else await store.restCall("/reviews", { method: "POST", body: { vote_id: voteId, ...body } });

  if (outcome === "upheld") await refreshStanding(vote.voter_id, unit);
  else await penaliseStanding(vote.voter_id, unit, 0.2);

  await logEvent({ kind: "review", accountId: teacher.id, unit, meta: { vote: voteId, outcome, voter: vote.voter_id } });
  return { ok: true };
}

/** Open flags, urgent first, limited to the teacher's classes. */
export async function listFlags(sectionIds) {
  const members = await membersOfSections(sectionIds);
  const ids = members.map((member) => member.id);
  if (!ids.length) return [];
  const pen = new Map(members.map((member) => [member.id, member.pen_name || "a reader"]));
  const notes = await store.restCall(`/notes?account_id=in.(${ids.join(",")})&deleted_at=is.null&select=id,account_id,unit,body,quote,created_at,held_at&limit=200`).catch(() => []);
  if (!notes.length) return [];
  const noteById = new Map(notes.map((note) => [note.id, note]));
  const flags = await store.restCall(`/flags?note_id=in.(${notes.map((note) => note.id).join(",")})&status=eq.open&select=*&order=urgent.desc,created_at.desc&limit=100`).catch(() => []);
  return flags.map((flag) => {
    const note = noteById.get(flag.note_id);
    return {
      id: flag.id,
      categories: flag.categories || [],
      urgent: flag.urgent,
      score: Number(flag.score),
      excerpt: flag.excerpt,
      rationale: flag.rationale || "",
      guidance: flagCategories(flag.categories),
      note: note ? { id: note.id, body: note.body, quote: note.quote, unit: note.unit, author: pen.get(note.account_id) || "a reader", when: note.created_at, held: Boolean(note.held_at) } : null,
      when: flag.created_at,
    };
  }).filter((flag) => flag.note);
}

const flagCategories = (categories = []) => {
  const guidance = {
    self_harm: "Follow the school's safeguarding procedure now. Do not confront the pupil through the platform; do not treat this flag as a diagnosis.",
    threat: "Read the thread's context. A quotation is not a threat; a targeted threat is a safeguarding incident.",
    abuse: "If targeted, follow the anti-bullying procedure. If literary discussion, no action.",
    personal_info: "Consider hiding the note and telling the pupil why, so a classmate's details are not published.",
  };
  return categories.map((category) => guidance[category]).filter(Boolean);
};

export async function flagAction(teacher, flagId, action) {
  if (!["reviewed", "cleared", "release", "hide"].includes(action)) return { ok: false, status: 400, error: "Choose an action." };
  const flags = await store.restCall(`/flags?id=eq.${enc(flagId)}&select=note_id&limit=1`).catch(() => []);
  if (!flags[0]) return { ok: false, status: 404, error: "That flag no longer exists." };
  const notes = await store.restCall(`/notes?id=eq.${enc(flags[0].note_id)}&select=account_id,held_at&limit=1`).catch(() => []);
  const allowed = await teacherMemberIds(teacher);
  if (!notes[0] || !allowed.has(notes[0].account_id)) return { ok: false, status: 403, error: "That flag is not in one of your classes." };

  if (action === "release") {
    await store.restCall(`/notes?id=eq.${enc(flags[0].note_id)}`, { method: "PATCH", body: { held_at: null, held_reason: null, shared: true } });
  }
  if (action === "hide") {
    await store.restCall(`/notes?id=eq.${enc(flags[0].note_id)}`, { method: "PATCH", body: { deleted_at: new Date().toISOString(), held_at: null, held_reason: null } });
  }
  const flagStatus = action === "cleared" ? "cleared" : "reviewed";
  await store.restCall(`/flags?id=eq.${enc(flagId)}`, {
    method: "PATCH",
    body: { status: flagStatus, reviewed_by: teacher.id, reviewed_at: new Date().toISOString() },
  });
  await logEvent({ kind: "flag", accountId: teacher.id, meta: { flag: flagId, action } });
  await dismissResolvedSafeguardAlerts(notes[0].account_id).catch(() => {});
  return { ok: true };
}

/** Raise a flag if the screener sees something. Never acts beyond the flag. */
export async function screenAndFlag({ noteId, body, unit, accountId, result: supplied = null }) {
  const { screenEnriched } = await import("./moderation.mjs");
  const result = supplied || await screenEnriched(body);
  if (!result.categories.length) return null;
  const flag = {
    note_id: noteId,
    categories: result.categories,
    score: result.score,
    urgent: result.urgent,
    excerpt: result.excerpt,
    source: "screener",
  };
  try {
    await store.restCall("/flags", { method: "POST", body: { ...flag, rationale: result.rationale || "" }, prefer: "resolution=ignore-duplicates,return=minimal" });
  } catch {
    await store.restCall("/flags", { method: "POST", body: flag, prefer: "resolution=ignore-duplicates,return=minimal" }).catch(() => {});
  }
  if (holdsNote(result.categories)) {
    await store.restCall(`/notes?id=eq.${enc(noteId)}&held_at=is.null`, {
      method: "PATCH",
      body: { held_at: new Date().toISOString(), held_reason: result.categories.join(",") },
    }).catch(() => {});
  }
  await logEvent({ kind: "flag_raised", accountId, unit, meta: { note: noteId, categories: result.categories.join(","), urgent: result.urgent, held: holdsNote(result.categories) } });
  await alertSafeguard({ accountId, categories: result.categories, urgent: result.urgent }).catch(() => {});
  return result;
}

/**
 * The one moderation door for every class-visible free-text writer that is not
 * a plain note (claims, challenges, gloss debate, definitions, lifts, traces,
 * handout notes, intertext evidence). Text with a hit is never published: it is
 * preserved as a held private anchor note, flagged for a human, and (for urgent
 * categories) actively alerted. Returns ok:false when the write must stop.
 * If the screener itself cannot run, the write fails closed.
 */
export async function screenVisibleText({ accountId, text, unit = "", noteId = null }) {
  const { screenEnriched } = await import("./moderation.mjs");
  let audit;
  try {
    audit = await screenEnriched(text);
  } catch {
    audit = null;
  }
  if (!audit || !Array.isArray(audit.categories)) {
    return { ok: false, status: 503, error: "That could not be checked for safety just now. Nothing was posted. Try again in a moment." };
  }
  if (!audit.categories.length) return { ok: true, audit };

  let anchorId = noteId;
  if (!anchorId) {
    anchorId = randomUUID();
    await store.createNote({
      id: anchorId,
      account_id: accountId,
      // A unique unit per anchor avoids the one-note-per-range index colliding
      // on later flags for the same reader and text.
      unit: `${unit || "moderation"}::anchor::${anchorId}`,
      from_word: 0,
      to_word: 0,
      quote: "",
      body: String(text || "").slice(0, 2000),
      tag: "moderation-anchor",
      shared: false,
      parent_id: null,
      thread_id: null,
      held_at: new Date().toISOString(),
      held_reason: audit.categories.join(","),
    }).catch(() => {});
  }
  await screenAndFlag({ noteId: anchorId, body: text, unit, accountId, result: audit }).catch(() => {});
  const selfHarm = audit.categories.includes("self_harm");
  return {
    ok: false,
    status: 400,
    held: true,
    selfHarm,
    categories: audit.categories,
    urgent: audit.urgent,
    error: selfHarm
      ? "Thank you for telling us. This was not posted to the class; a teacher will see it and check in. If you are in immediate danger, contact a trusted adult or local emergency services now. You are not alone."
      : "That was stopped for review. A teacher will see it. Try saying it another way.",
  };
}
