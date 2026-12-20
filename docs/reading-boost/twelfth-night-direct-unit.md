# Direct unit Boost links

Reported: `https://jollimo.com/book/twelfth-night/5/?boost=1` redirected to `/book/twelfth-night/1/?boost=1`.

## Cause

Opening any Boost URL restored the saved run, whose current stage was on unit 1 on a fresh visit. The script then treated the URL as a resume link and replaced it with the current stage's unit. That is right for a game-start link, but wrong for a link to a particular text — including the **Boost this text →** link in Twelfth Night's unit 5.

## Fix

When Boost opens a unit that does not own the current stage, the script now chooses the first incomplete stage in the requested unit (then forward through the set). A fresh unit-5 visit therefore opens **ACT I — SCENE V, Stage 2 of 4**.

If that starts partway through the sequence, **Next** no longer jumps straight to a “won” reflection. It continues to the next incomplete stage, wraps back to skipped prompts, and says **Back to missing line →** for the wrap. The reflection only appears once every one of the four target lines has been found.

The game-start link still resumes at the active unit when it is reopened mid-run.

![Twelfth Night unit 5 opened fresh in Boost, Stage 2 of 4](../twelfth-night-5-boost-fixed.png)

## Guards

- `check-reading-boost.mjs` opens `/book/twelfth-night/5/?boost=1` in a fresh browser, verifies it stays on unit 5, follows the visit order `1,2,3,0`, finishes with all four lines found, and checks the wrap-back label.
- Live QA passed: **38/38 games**, direct-unit flow, phone, reduced motion and site glow.
- Unit suite: **113/113**.
