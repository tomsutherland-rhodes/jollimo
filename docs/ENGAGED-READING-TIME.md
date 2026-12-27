# Engaged reading time — rollout record

**Deployed:** 27 December 2026, commit `afdddcaa45` (Asia/Shanghai evening).  
**Scope:** new `/book/...` reader and the legacy gateway `/read` template; `/beat` and `/beat-offline`.  
**No production history was edited.** Existing `beat` rows before cutover remain and must be described as **legacy recorded visible time**, not guaranteed engaged time.

## What counts now

`rebuild-src/public/engaged-time.js` is the one shared browser clock. It uses `performance.now()` and sends only milliseconds where all are true:

1. the document is visible;
2. the window/document has focus;
3. a meaningful reading interaction happened in the last **120 seconds**.

Meaningful signals are scroll, wheel, touch, pointer/click inside the reader surface, reading/navigation keys outside inputs, selection changes, or the explicit **Still reading? Keep counting** button. Bare cursor movement is not a signal. No key value, pointer position, selected text or note text is recorded or sent — only timestamps.

- First load starts one idle grace window. A visible, focused but untouched tab can earn at most **120 seconds**, not hours.
- Blur, hidden tab and pagehide close the segment at that boundary. Returning starts fresh at that moment; absent time is never backfilled.
- Once the window expires, the prompt appears. Activating it starts a new segment.
- Each send is capped at **8 seconds** of engaged time (`active_ms`) and carries `activity_age_ms` and a random `beat_id`.
- Both `/book` (current reader) and legacy `/read` include `/engaged-time.js`; the old visibility-only `visibleSince` timer is gone from both sources.

## Server gate

`lib/engaged-beats.mjs` is the pure rule engine; `lib/gateway.mjs` applies it at `POST /beat`.

| Input | Result |
|---|---|
| Missing `beat_v2=1` | `200 {credited:0, reason:"upgrade", required:"2"}`; no reading row, attention, or `events` write |
| `active_ms <= 0`, invalid beat id, or activity older than 120 s + 5 s tolerance | `credited:0`; no write |
| Valid v2 tick | credit ≤ 8 s, ≤ `active_ms`, ≤ server wall gap + 2 s while continuity is recent, and ≤ leaf remaining need |
| Gap over 45 s | continuity resets; only fresh v2 engaged time may start again; the gap itself never credits |
| Leaf already at requirement | `credited:0, reason:"complete"`; `last_beat` may update, but **no new `beat` event** and no progress change |

A positive `beat` event stores `meta: {version:2, beatId, activeMs, activityAgeMs}`, and in sequential or same-process serialized operation its `seconds` equals the advance of `reading.seconds`. `reading.seconds` and the raw ledger agree for v2 in that path. Old rows remain untouched and are labelled legacy. **This equality is not yet guaranteed across concurrent serverless instances**: the id lookup and write are not one database transaction and there is no unique constraint. That is the primary open integrity risk.

The response uses `credited` = actual progress gained, not the pre-cap request. `addAttention` receives only actual credit.

## Offline path

`/beat-offline` now accepts only `beat_v2:"1"` entries with numeric engaged `active_ms` and valid `activity_age_ms`. Per-beat 8 s, per-UTC-day 30 min, 7-day age and duplicate-id rules remain. Old queued visibility-only entries are returned as `{credited:0, skipped:"unverified"}` so the outbox confirms and drops them without credit. New rows have `meta.version:2`, `meta.activeMs`, and an engaged `elapsed` derived from `active_ms`. The planner also sees recent live `beat` rows and refuses an offline entry whose original `beat_id` was already credited live, plus two queued rows carrying the same original id; this closes the lost-response double-count.

Live `/beat` and offline `/beat-offline` now share a per-reader promise lock within one Node process, and live retries look up an existing `beat_id` before writing. **This is not a database transaction.** A true cross-serverless-instance atomic reservation for the 30-minute cap and live remaining-need update, and DB-level unique idempotency for live/offline beat ids, remain open. The source docs state this boundary; do not call totals exact across concurrent instances yet.

## Verification

- `npm test` → **138/138 passing** after the review fixes. New `tests/engaged-beats.test.mjs` covers constants, active+interaction credit, the 120 s visible-idle ceiling, hidden/blur boundaries with no backfill, delayed timer/sleep, resume after idle, legacy refusal, stale activity refusal, 8 s/remaining-need caps, wall-gap bound and progress/event equality.
- `tests/offline-beats.test.mjs` updated to v2 fixtures plus an explicit old-visibility-entry refusal, a lost-live-response duplicate by original `beat_id`, and same-batch duplicate origin ids.
- Live authenticated `/beat` checks against the verifier pupil only: legacy tick → `credited:0 reason:"upgrade"` with no reading row; stale age → `credited:0 reason:"activity-stale"` with no events; valid 4,000 ms → `credited:4`, reading row advanced 0→4, one `beat` event seconds4 with meta version2; already-complete Red Wheelbarrow leaf → `credited:0 reason:"complete"` and no new event.
- Real browser (Playwright, verifier pupil, desktop): first idle timeout generated a `beat_v2=1` POST with `active_ms=5003`, `activity_age_ms=5003`, `beat_id` present; server credited5. After mouse-wheel activity a second v2 beat credited5. A blur flushed 2.4 s and no further requests were sent during the next6 s. No page errors.
- The legacy `/read` path was updated in source and staged, but the chosen modern catalogue unit returned404 on `/read` in this deployment; its live legacy-title smoke was not completed.
- **Independent review:** `reviewer-heartbeat` returned **PASS WITH RISKS**. The reviewer verified the clock boundary, prompt click/resume, both reader sources, live legacy/stale refusal, planner caps, offline old-entry refusal and privacy. It identified missing live idempotency/locking and lost-response offline double-count. The builder then added the per-reader live/offline lock, the `beat_id` lookup and the offline original-id dedupe described above and reran the suite (138/138); those additions were not part of the reviewer's original diff. Cross-instance DB atomicity and unique idempotency remain open. A second high-risk area is unanchored leaf requirements for catalogue units absent from the legacy `novel.json`: credit is still bounded by the current words-based requirement, not by a database-atomic one. Historical rows cannot be retrospectively distinguished as engaged and were not rewritten.
