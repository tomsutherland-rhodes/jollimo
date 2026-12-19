# Bookplate Reading Boost pilot — On Women's Right to Vote

**Pilot:** Susan B. Anthony, *On Women's Right to Vote* · 2026-12-19

The reader is still the reader. Reading Boost is a small paper object floating over it.

- `/book/susan-b-anthony-womens-right-to-vote/1/` — the normal reader page, with its original title, width, text and find bar.
- The top-nav **Boost this text →** is a plain brass-underlined reader link, not a chip, and opens the card without changing the reader layout.
- The card is fixed at the bottom-right, can collapse to a cloth **Reading Boost · n/4** bookmark at the page edge, and can be closed to restore shared notes.
- The floating slip uses the book's own vocabulary: `--paper-card`, ink, brass rules and serif type; a double hairline border and a small brass diamond replace the dark app panel. The bookmark uses plum cloth with a stitched edge.
- `/games/susan-b-anthony-womens-right-to-vote/` redirects to `/book/susan-b-anthony-womens-right-to-vote/1/?boost=1`.

## The answer is the text

- All 19 sentences remain inline in the actual essay as the selectable answers — no duplicate option list.
- A sentence is a button only while Boost is open. Hover tints it; a wrong choice gets a warm red wash and a hint in the card; a correct choice turns gold.
- The floating card holds only the prompt, progress, feedback and **Next line →**. It does not push or reflow the reader.
- On phones the card anchors at the bottom as a collapsible sheet and the page keeps its natural single-column scroll.

## Restored reward

A correct sentence now gets a luminous gold flash and launches gold sparks from its line fragments (20 on desktop, 10 on phone). The card pulses gold, the success note pops in, the progress bar advances and **Next line** springs in. The final correct answer fires two larger bursts and reveals the reflection inside the same floating card. Everything respects `prefers-reduced-motion`.

Scoring, progress keys, auto-kept notes and `/game-session` are unchanged. `window.__GA__`, `[data-ga-action="mark-…"]`, `#next-button` and `#reflection` keep the same QA contract.

The reader page still uses the compiled prompt data shipped with the game. Moving stage generation onto one shared build source remains the next step before rolling this out to all 38.

## Evidence — desktop 1360

- [Read mode before Boost](floating-susan-read.png)
- [Floating card open](floating-susan-boost.png)
- [Collapsed to the reading pill](floating-susan-collapsed.png)
- [Correct selection — gold wash and sparks](floating-susan-correct.png)
- [Completed card with reflection](floating-susan-complete.png)

## Evidence — phone 390

- [Floating card at the bottom](floating-susan-mobile.png)
- [Collapsed pill](floating-susan-mobile-collapsed.png)
- [Correct selection at phone width](floating-susan-mobile-correct.png)

Local Playwright: all four stages, first-stage reload resume, completed-run reload retention, zero page errors, zero horizontal overflow at 390px. Live QA after deploy: full Reading Boost QA passed **38/38**.
