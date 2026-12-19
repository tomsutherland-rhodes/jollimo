# The Boost Board — Reading Boost scoring

**Live:** `/games/leaderboard` · linked from the Reading Boost hub

## The score

The board rewards completed close-reading stages, never speed.

| Action | Points |
|---|---:|
| Solve a stage | **10** |
| Finish with no wrong lines | **+20%** of the run's base |
| A wrong line | **0** — mistakes never subtract |

Examples:

- four-stage pilot, clean run: **48** (40 base + 8 bonus)
- four-stage pilot, with misses: **40**
- *A Midsummer Night's Dream*, clean run: **276** (230 + 46)

The weekly board counts the first completed game-session per game per week
(the same dedupe as the existing class reading record). The **All time** tab
uses the full event history. Ranks show pen names and only compare readers in
the same class scope as the existing class leaderboard; teachers can see their
own sections.

## How it is recorded

- The game posts `wrong` alongside its existing completion form. The value is
  the run's persisted `wrongCount`; refresh/resume keeps it.
- `/game-session` writes `wrongCount`, `clean` and `points` into the event
  metadata. Legacy events with no `wrongCount` earn base points only.
- Points are recomputed from `stages` and `wrongCount` on the board, so the
  board is not dependent on a stored points field.

## Implementation

- `lib/boost-leaderboard.mjs` — pure scoring, aggregation and event query
- `lib/boost-leaderboard-view.mjs` — poster hero, podium, bars, responsive table
- `lib/gateway.mjs` — `/games/leaderboard` route and completion metadata
- `vercel.json` — `/games/leaderboard` rewrite
- `scripts/build-reading-boost-games.mjs` — hub link and generated hub
- `tests/boost-leaderboard.test.mjs` — formula and aggregation guards

## Evidence

Live signed-in QA with a disposable reader:

- clean four-stage completion recorded meta `{ wrongCount: 0, clean: true, points: 48 }`
- weekly and all-time board showed **48**
- empty state showed before the first completion
- mobile 390px view: desktop-width table columns collapse; no document overflow
- signed-out `/games/leaderboard` → `/login`
- full 19-game Reading Boost QA passed after the change

![Boost Board desktop](boost-board-live.png)
![Boost Board mobile](boost-board-live-mobile.png)
