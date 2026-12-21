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

Not yet included: replies, edits/deletes, and offline **reading-time beats**. Offline reading time needs its own timestamp-bearing sync endpoint and capped offline-credit rules; it should not be mixed into the verified live heartbeat total.

## Evidence

`npm run check:reader-outbox` (Playwright on the built files):

1. `/note` fails → note is visible as *Saved on this device* and an IndexedDB record exists
2. reload → pending note and record survive
3. a different owner code cannot upload it
4. reconnect as the original reader → `/note` called once, `/note-review` once, queue clears
5. Reading Boost correct line with `/note` failing → auto-kept note stored with `auto=yes`
6. reconnect → `/note` called once, `/note-review` called zero times, the Boost page stays open and `found` remains 1

Unit suite: **115/115**. Generated-page check passes. The live reader serves `/reader-outbox.js` before `/reader-app.js`.
