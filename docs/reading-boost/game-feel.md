# Reading Boost — game-feel and motion contract

_Applied 2026-12-19; informed by Game-Anything's `ga-ux-flow` / `ga-animation` guidance._

The rule: **the reader's action is acknowledged immediately; the reward settles quickly; the next action stays available.** Motion is local to the line or the prompt. There are no full-screen flashes, no camera shake, and no animation that blocks input.

| Moment | Visual answer | Timing | Reduced motion |
|---|---|---:|---|
| Pick a line | Buttons have immediate hover / pressed feedback; wrong choice adds an amber border and a short horizontal nudge | 340 ms | Static amber border / hint text |
| Correct line | Green–gold local flash, expanding hairline ring and annotation chip pop on the found line | 380–850 ms | Static green found line + annotation chip |
| Correct line | Gold sparks at the found line (8 on phones, 14 on desktop); pointer-events none | 760 ms | No sparks (`site-glow.js` checks `prefers-reduced-motion`) |
| Next line / Next scene | Plum button rises in with a soft shadow; text says exactly **Next line**, **Next scene** or **See reflection** | 420 ms | Static button, no entrance animation |
| Next prompt | A 5 px upward settle and opacity fade when the stage/scene changes | 380 ms | No transition |
| Progress | Track fills over 420 ms; a slow 5 second gradient flow reads as ambient life | 420 ms fill, 5 s ambient | No gradient animation |
| Win | Two gold spark bursts at the top and a warm border around the reading panel | 180 ms gap; under 1 s | No sparks; static gold border |

## Interaction budgets

- A click changes state synchronously; the next button is shown in the same render (target: visible acknowledgement ≤ 100 ms).
- Only one line-level flash is triggered per successful answer. Sparks are transient DOM nodes removed after their own animation or within 1.4 s.
- The brightest activity is confined to the found line / its local annotation area — well under the 11.1% viewport area threshold; there is no repeating luminance loop.
- `Next line`, `Next scene` and `See reflection` are real keyboard-focusable buttons with visible focus rings.
- On phones the prompt is a bottom sheet. Finding a line reopens it automatically so **Next** cannot be hidden in a collapsed panel.
- Every visual answer has a text counterpart in the feedback, button label or status region; motion is never the only signal.

## Reduced motion

`prefers-reduced-motion: reduce` is checked in both CSS and JavaScript:

- found-line flash, ring, chip pop and sparks are off;
- wrong-line nudge is off (the amber hint remains);
- next-button, prompt and scroll-reveal motion are off;
- progress gradient flow and site ambient reveals are static;
- all game state, scoring and save behaviour stays identical.

## QA

`npm run check:reading-boost` drives every registered game through the real
DOM, including first-stage refresh resume, won-state resume, phone collapsed
sheet, reduced-motion assertions and the site-wide glow layer. The last run is
saved to [`qa-report.json`](qa-report.json).

The spec follows the Game-Anything guidance on:

- input acknowledgement ≤ 100 ms, short settle windows and non-blocking feedback;
- no more than three flashes in any one second, with no full-screen flashes;
- reduced-motion alternatives for every sweep, burst and nudge;
- text, focus and button labels as the source of truth before animation.
