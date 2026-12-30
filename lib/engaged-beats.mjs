// Pure rules for a version-2, engaged-time reading heartbeat.
// The client attests to active time; the server bounds it by wall time and the
// leaf requirement. This is evidence of interaction, not proof of attention.

export const HEARTBEAT_MAX_CREDIT = 8;
export const HEARTBEAT_TIMEOUT = 45;
export const ENGAGED_IDLE_WINDOW_MS = 120000;
export const ENGAGED_ACTIVITY_TOLERANCE_MS = 5000;

const round1 = (value) => Math.round(value * 10) / 10;

/**
 * Decide what a live /beat may credit. Old protocol ticks are uncredited and
 * must not write a reading event. A v2 tick carries only engaged milliseconds;
 * the wall-clock gap is an outer bound, never a source of extra credit.
 */
export function planEngagedBeat({
  beatVersion,
  activeMs,
  activityAgeMs,
  beatId,
  previousSeconds = 0,
  needSeconds = Number.POSITIVE_INFINITY,
  gapSeconds = null,
}) {
  if (String(beatVersion || "") !== "1") return { allowed: false, credited: 0, reason: "upgrade" };
  if (typeof beatId !== "string" || !/^[A-Za-z0-9_-]{8,80}$/.test(beatId)) return { allowed: false, credited: 0, reason: "beat-id" };
  if (!Number.isFinite(activeMs) || activeMs <= 0) return { allowed: false, credited: 0, reason: "idle" };
  if (!Number.isFinite(activityAgeMs) || activityAgeMs < 0 || activityAgeMs > ENGAGED_IDLE_WINDOW_MS + ENGAGED_ACTIVITY_TOLERANCE_MS) {
    return { allowed: false, credited: 0, reason: "activity-stale" };
  }
  if (!Number.isFinite(previousSeconds) || previousSeconds < 0 || !(needSeconds > 0)) return { allowed: false, credited: 0, reason: "state" };

  const prior = round1(previousSeconds);
  const need = Number(needSeconds);
  const remaining = Math.max(0, need - prior);
  if (remaining <= 0) return { allowed: true, credited: 0, seconds: prior, reason: "complete", beatId, activeMs, activityAgeMs };

  let seconds = Math.min(HEARTBEAT_MAX_CREDIT, activeMs / 1000, remaining);
  // If the last beat is recent, no more than the wall-clock gap can have
  // elapsed. Any per-beat grace compounds into inflation because activeMs is
  // client-attested and may exceed the gap. After a long pause continuity
  // resets; a fresh attestation starts a segment but never backfills the gap.
  const gapReset = gapSeconds !== null && Number.isFinite(gapSeconds) && gapSeconds > HEARTBEAT_TIMEOUT;
  if (gapSeconds !== null && Number.isFinite(gapSeconds) && gapSeconds >= 0 && !gapReset) seconds = Math.min(seconds, gapSeconds);
  const credit = round1(Math.max(0, seconds));
  const next = round1(Math.min(need, prior + credit));
  return { allowed: true, credited: round1(next - prior), seconds: next, reason: gapReset ? "gap-reset" : credit > 0 ? "" : "too-short", gapReset, beatId, activeMs, activityAgeMs };
}
