// CONVERSATION HEAT — engagement on an anchor, never a reader's score.
// A thread gets hotter when more distinct readers join, when it gains replies,
// helpful votes, lifts or traces, and when its anchor overlaps other threads.
// Heat decays so an old argument does not own the margin forever.

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function heatFor({ participants = 1, replies = 0, helpful = 0, lifts = 0, traces = 0, overlap = 0, ageDays = 0 } = {}) {
  const engagement = 2 * Math.max(1, participants) + 1.5 * replies + helpful + lifts + 0.5 * traces;
  const overlapBoost = 1 + 0.35 * Math.log1p(Math.max(0, overlap));
  const decay = Math.exp(-Math.max(0, ageDays) / 30);
  const score = engagement * overlapBoost * decay;
  const level = score <= 0 ? 0 : clamp(Math.round(1 + Math.log1p(score) * 1.1), 1, 5);
  return { score: Math.round(score * 100) / 100, level };
}

export function overlaps(a, b) {
  const aFrom = Number(a.from || 0);
  const aTo = Number(a.to || aFrom);
  const bFrom = Number(b.from || 0);
  const bTo = Number(b.to || bFrom);
  return aFrom <= bTo && bFrom <= aTo;
}
