import { ENGAGED_ACTIVITY_TOLERANCE_MS, ENGAGED_IDLE_WINDOW_MS } from "./engaged-beats.mjs";

// Offline reading is a separate, conservative engagement signal.
// It is logged as its own event kind and never changes the verified live
// heartbeat total (`reading.seconds` or events with kind "beat"). The weekly
// Reading score includes the capped offline signal alongside live reading.

export const OFFLINE_BEAT_KIND = "beat-offline";
export const OFFLINE_BEAT_MAX_CREDIT = 8;
export const OFFLINE_DAILY_CAP_SECONDS = 30 * 60;
export const OFFLINE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const OFFLINE_MAX_BATCH = 120;

const round1 = (value) => Math.round(value * 10) / 10;
// Offline caps follow the same Asia/Shanghai day as the rest of the product.
const localDay = (ms) => new Date(ms + 8 * 3600000).toISOString().slice(0, 10);

/**
 * Plan one account's offline beat batch against its already-recorded offline
 * events. Returns event rows to insert and a per-record client result.
 * `existing` may contain any recent events; only beat-offline rows affect the
 * daily cap, while meta.offlineId is checked across all of them.
 */
export function planOfflineBeats({ accountId, entries, existing = [], nowMs = Date.now() }) {
  const results = [];
  const rows = [];
  const seen = new Set();
  const usedByDay = new Map();

  for (const event of existing) {
    const meta = event && event.meta;
    if (meta && meta.offlineId) seen.add(String(meta.offlineId));
    if (meta && meta.beatId) seen.add(String(meta.beatId));
    if (event && event.kind === OFFLINE_BEAT_KIND) {
      const atMs = Date.parse(String(event.at || ""));
      const day = Number.isFinite(atMs) ? localDay(atMs) : "";
      usedByDay.set(day, (usedByDay.get(day) || 0) + (Number(event.seconds) || 0));
    }
  }

  for (const entry of entries.slice(0, OFFLINE_MAX_BATCH)) {
    const id = String((entry && entry.id) || "").slice(0, 80);
    const originBeatId = String((entry && entry.beat_id) || "").slice(0, 80);
    if (!id) continue;
    if (seen.has(id) || (originBeatId && seen.has(originBeatId))) {
      results.push({ id, duplicate: true, credited: 0 });
      continue;
    }
    // Old queued entries measured visibility, not engagement. Confirm and drop
    // them without giving credit; only the v2 engaged clock is admissible.
    if (String((entry && entry.beat_v2) || "") !== "1") {
      results.push({ id, credited: 0, skipped: "unverified" });
      seen.add(id);
      continue;
    }
    const rawAt = Date.parse(String((entry && entry.at) || ""));
    if (!Number.isFinite(rawAt) || rawAt < nowMs - OFFLINE_MAX_AGE_MS) {
      results.push({ id, credited: 0, skipped: "when" });
      seen.add(id);
      continue;
    }
    const activeMs = Number(entry && entry.active_ms);
    const activityAgeMs = Number(entry && entry.activity_age_ms);
    const elapsed = activeMs / 1000;
    const book = String((entry && entry.book) || "");
    const unitTitle = String((entry && entry.unit) || "");
    if (!Number.isFinite(activeMs) || activeMs <= 0 || !Number.isFinite(activityAgeMs) || activityAgeMs < 0 || activityAgeMs > ENGAGED_IDLE_WINDOW_MS + ENGAGED_ACTIVITY_TOLERANCE_MS || (!book && !unitTitle)) {
      results.push({ id, credited: 0, skipped: "shape" });
      seen.add(id);
      continue;
    }

    // A locally manipulated clock cannot manufacture future reading time.
    const atMs = Math.min(rawAt, nowMs);
    const day = localDay(atMs);
    const used = usedByDay.get(day) || 0;
    const room = Math.max(0, OFFLINE_DAILY_CAP_SECONDS - used);
    const fair = Math.min(OFFLINE_BEAT_MAX_CREDIT, elapsed);
    const credit = Math.min(fair, room);
    if (credit <= 0) {
      results.push({ id, credited: 0, skipped: "daily-cap" });
      seen.add(id);
      continue;
    }

    const chapter = String((entry && entry.chapter) || "");
    const unit = book ? (chapter ? `${book}::${chapter}::${unitTitle}` : `${book}::${unitTitle}`) : unitTitle;
    rows.push({
      kind: OFFLINE_BEAT_KIND,
      account_id: accountId,
      at: new Date(atMs).toISOString(),
      unit,
      leaf: Math.max(0, Number((entry && entry.leaf) || 0)),
      seconds: round1(credit),
      meta: { offlineId: id, ...(originBeatId ? { beatId: originBeatId } : {}), source: "offline", version: 2, elapsed: round1(Math.min(elapsed, 60)), activeMs: round1(activeMs) },
    });
    usedByDay.set(day, used + credit);
    seen.add(id);
    if (originBeatId) seen.add(originBeatId);
    const result = { id, credited: round1(credit) };
    if (credit < fair) result.capped = "daily";
    results.push(result);
  }
  return { rows, results };
}
