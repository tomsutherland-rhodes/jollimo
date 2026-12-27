# Local-first annotations

A reader's annotation is now written to **IndexedDB before any network request**. This is the first slice of the Pocket offline idea.

## What works

- The local margin-note form and the word pop-up composer save to the outbox first.
- A note appears inside the margin notes under **On this device** with *Saved on this device · waiting to sync*.
- The note survives page reload and is sent automatically on `online`, focus, page-show and at the next page load. While anything is pending it retries with backoff **5s → 15s → 1m → 5m**, then stops; when the queue is empty there is no timer at all.
- After `/note` confirms the server id, the note enters the normal model-review/share flow and the page refreshes as before.
- Reading Boost's automatically kept lines use the same outbox but skip sharing review and never reload the reading page just to save.
- Reading Boost's `keptLines` entry is added after the IndexedDB write, so going offline mid-question no longer loses the auto-kept line.
- If the browser is closed before sync, the note remains in IndexedDB for the next reader visit.
- The outbox records the reader code from `/me`. A different signed-in reader on a shared machine cannot upload it; it stays waiting until the original reader signs in. A sign-out link clears pending local notes first.
- Permanently rejected notes stay visible with the server's reason and a **Remove from this device** action.

There is no parallel “offline copy” of the note list. The outbox only contains notes created on this device and not yet confirmed by Jollimo.

## How it is safe to retry

The existing `/note` route already upserts by account, unit and from/to anchor. Replaying the same request after a lost response therefore updates the same note instead of creating a duplicate. Requests run sequentially, use a per-tab promise guard and Web Locks across tabs.

## Scope of this slice

Included: new annotations from both reader composers and Reading Boost auto-kept lines.

Not yet included: replies and edits/deletes.

## Offline reading time

Failed live heartbeats are also kept in the same IndexedDB outbox as `kind: "beat"` when a pupil is signed in. They are not notes and never appear in the annotation cards. On reconnect they go as one `batch` to `POST /beat-offline`.

Each beat carries the time it ended, its engaged `active_ms` from the shared `engaged-time.js` clock, and `beat_v2: "1"`. Only visible + focused time with a recent interaction counts; visible idle time is capped at the 120-second grace window and never backfills after a hidden, blurred or sleep gap. The server:

- writes a separate event kind, **`beat-offline`**, with the original `at` time and the client beat id in `meta.offlineId`;
- confirms but refuses old visibility-only entries (`skipped: "unverified"`) and caps each v2 beat at **8 seconds**, like a live heartbeat;
- caps offline credit at **30 minutes per UTC day** for each account;
- ignores beats older than 7 days and clamps a future-dated beat to server time;
- replays the same beat id as a duplicate with zero credit (including after a lost response);
- never changes `door.reading.seconds`, atlas attention or the verified `kind: "beat"` total. The care views can adopt the separate capped signal deliberately.

The 30-minute daily cap is serialized per reader within one server process. A database-level atomic reservation is
still required to make the cap exact across concurrent serverless instances; do not present the offline total as
stronger than that boundary.

The client retries the batch with the same pending-only backoff as notes. The local queue is tied to the pupil reader code, so another reader on a shared device cannot upload it; sign-out clears it.

## Evidence

`npm run check:reader-outbox` (Playwright on the built files):

1. `/note` fails → note is visible as *Saved on this device* and an IndexedDB record exists
2. reload → pending note and record survive
3. a different owner code cannot upload it
4. reconnect as the original reader → `/note` called once, `/note-review` once, queue clears
5. Reading Boost correct line with `/note` failing → auto-kept note stored with `auto=yes`
6. reconnect → `/note` called once, `/note-review` called zero times, the Boost page stays open and `found` remains 1

Unit suite: **120/120**. Generated-page check passes. The live reader serves `/reader-outbox.js` before `/reader-app.js`.

The browser QA also blocks `/beat`, waits for the first heartbeat to be stored as a beat (not an annotation), reconnects, and checks that exactly one `/beat-offline` batch carries its original id and that the queue clears. The planner has unit tests for the 8-second per-beat cap, 30-minute UTC-day cap, duplicate id, stale/future times and malformed beats; the authenticated route was also exercised against the real store with a verifier pupil and its test events removed afterwards.
