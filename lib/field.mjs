// FIELD — the qualified voting mechanism, as a pure function so the arithmetic can be tested without a database.
//
// HASH-RECIPE's siblings: the parameters here are the ones in the 1 Dec note, with the rulings applied:
//   * a vote can be changed; only the current vote counts, so N uses |current| and the old vote leaves no residue
//   * with one class there is no cohort cap; ten qualified readers are ten votes and that is the mechanism working
//   * M = 2 qualified upvotes for a comment to be eligible for the field; when the field is small every comment is visible
//   * k = min(5, n + 1)
// The lead dead band needs stored state across recomputes; this slice chooses the lead from the current visible field and
// leaves the dead band to the state pass (the note's §7), which is a later table.

export const ALPHA = 2;
export const MU = 0;
export const DELTA = 0.05;
export const M = 2;
export const Q_MIN = 0.4;
export const TEACHER_CAP = 0.2;
export const STANDING_TAU_DAYS = 14;     // standing half-life 14 days, exponential to zero
export const ATTENTION_TAU_DAYS = 7;     // thread visibility, hyperbolic
export const STANDING_MAX = 1.5;
export const STANDING_CUTOFF = 0.05;
export const DEMONSTRATION = 0.15;       // each verified demonstration refreshes by this much
export const LIFT_RECHARGE_DAYS = 5;
export const TRACE_RECHARGE_DAYS = 10;

const DAY = 24 * 60 * 60 * 1000;

/** Standing decays exponentially toward zero; a verified demonstration refreshes the level and resets the clock. */
export function standingAt(value, updatedAt, now = Date.now()) {
  const elapsed = Math.max(0, (now - new Date(updatedAt || now).getTime()) / DAY);
  return Math.max(0, Number(value || 0)) * Math.exp(-elapsed / STANDING_TAU_DAYS);
}

export function standingAfterDemonstration(value, updatedAt, now = Date.now()) {
  return Math.min(STANDING_MAX, standingAt(value, updatedAt, now) + DEMONSTRATION);
}

/** Weight multiplier: base qualification plus half the standing. At zero standing a reader keeps base weight. */
export function weightFrom(base, standing) {
  if (standing < STANDING_CUTOFF) return base;
  return base * (1 + 0.5 * standing);
}

/** A thread's quality is earned once; its visibility fades hyperbolically. */
export function visibilityAt(score, createdAt, now = Date.now()) {
  const elapsed = Math.max(0, (now - new Date(createdAt || now).getTime()) / DAY);
  return score / (1 + elapsed / ATTENTION_TAU_DAYS);
}

export function liftReady(lastAt, now = Date.now()) {
  if (!lastAt) return true;
  return (now - new Date(lastAt).getTime()) / DAY >= LIFT_RECHARGE_DAYS;
}

export function traceReady(lastAt, now = Date.now()) {
  if (!lastAt) return true;
  return (now - new Date(lastAt).getTime()) / DAY >= TRACE_RECHARGE_DAYS;
}

/** Score one comment from its qualified votes. Votes are the current votes: one per voter. */
export function scoreVotes(votes) {
  let A = 0;
  let N = 0;
  let up = 0;
  for (const vote of votes) {
    const q = Number(vote.q) || 0;
    const value = Number(vote.value) || 0;
    A += q * value;
    N += q * Math.abs(value);
    if (value > 0) up += 1;
  }
  return { A, N, S: (A + ALPHA * MU) / (N + ALPHA), up };
}

/** The teacher cap: teacher weight may be at most 20% of the non-teacher weight on one comment. */
export function applyTeacherCap(votes) {
  const teachers = votes.filter((vote) => vote.role === "teacher");
  const others = votes.filter((vote) => vote.role !== "teacher");
  if (!teachers.length) return votes;
  const otherWeight = others.reduce((sum, vote) => sum + (Number(vote.q) || 0), 0);
  const allowed = otherWeight * TEACHER_CAP;
  const teacherWeight = teachers.reduce((sum, vote) => sum + (Number(vote.q) || 0), 0);
  if (!teacherWeight || teacherWeight <= allowed) return votes;
  const factor = allowed / teacherWeight;
  return votes.map((vote) => (vote.role === "teacher" ? { ...vote, q: (Number(vote.q) || 0) * factor } : vote));
}

/**
 * Choose the field for one utterance.
 * comments: [{ id, created, votes: [...] }]
 * Small field: every comment visible, ordered by score then age.
 * Crowded field: eligible comments (M upvotes) by score, then fill any remaining slots from the rest so a quiet field is
 * never blank; hidden comments are never deleted and are returned for show-all.
 */
export function chooseField(comments, k = 5, now = Date.now()) {
  const scored = comments
    .map((comment) => {
      const score = scoreVotes(applyTeacherCap(comment.votes || []));
      return { ...comment, ...score, V: visibilityAt(score.S, comment.created, now) };
    })
    .sort((a, b) => b.V - a.V || new Date(a.created) - new Date(b.created));
  const small = scored.length <= k;
  if (small) {
    return {
      visible: scored.map((comment) => ({ ...comment, visible: true, lead: false })),
      hidden: [],
      lead: null,
      boundary: null,
    };
  }
  const eligible = scored.filter((comment) => !comment.pin && (comment.up >= M || comment.lifted));
  const pinned = scored.filter((comment) => comment.pin);
  const visible = [];
  const taken = new Set();
  for (const comment of pinned) {
    if (visible.length >= k) break;
    visible.push(comment);
    taken.add(comment.id);
  }
  for (const comment of eligible) {
    if (visible.length >= k) break;
    if (taken.has(comment.id)) continue;
    visible.push(comment);
    taken.add(comment.id);
  }
  for (const comment of scored) {
    if (visible.length >= k) break;
    if (taken.has(comment.id)) continue;
    visible.push(comment);
    taken.add(comment.id);
  }
  visible.sort((a, b) => (Number(Boolean(b.pin)) - Number(Boolean(a.pin))) || b.V - a.V || new Date(a.created) - new Date(b.created));
  const hidden = scored.filter((comment) => !taken.has(comment.id));
  const boundary = visible.length && hidden.length ? (visible[visible.length - 1].V + hidden[0].V) / 2 : null;
  const leader = visible.find((comment) => comment.V > 0 && (comment.up >= M || comment.lifted) && (!visible[1] || comment.V >= visible[1].V + DELTA)) || null;
  return {
    visible: visible.map((comment) => ({ ...comment, visible: true, lead: leader ? comment.id === leader.id : false })),
    hidden,
    lead: leader ? leader.id : null,
    boundary,
  };
}

/** Qualification on this utterance: reading and doing are necessary; a note is the monitorable demonstration we have. */
export function qualificationFor({ seconds = 0, notes = 0, role = "pupil" }) {
  if (role === "teacher") return 1;
  if (seconds > 0 && notes > 0) return 1;
  if (seconds > 0) return 0.5;
  if (notes > 0) return 0.5;
  return 0;
}
