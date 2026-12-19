# 100× glow-up — floating Reading Boost pilot, On Women's Right to Vote

**Pilot:** Susan B. Anthony, *On Women's Right to Vote* · 2026-12-20

The reader stays a reader. Reading Boost is a small paper object floating over it.

- `/book/susan-b-anthony-womens-right-to-vote/1/` — the normal reader page, with its original title, width, text and find bar.
- The top-nav **Boost this text →** is a plain brass-underlined reader link, not a chip, and opens the bookplate card without changing the reader layout.
- The card is fixed at the bottom-right, can collapse to a cloth **Reading Boost · n/4** bookmark at the page edge, and can be closed to restore shared notes.
- `/games/susan-b-anthony-womens-right-to-vote/` redirects to `/book/susan-b-anthony-womens-right-to-vote/1/?boost=1`.

## The answer is the text

- All 19 sentences remain inline in the actual essay as the selectable answers — no duplicate option list.
- A sentence is a button only while Boost is open. Hover adds a brass dotted underline; a wrong choice gets a warm red wash and a hint; a correct choice turns gold.
- The floating card holds only the prompt, progress, feedback and **Next line →**. It does not push or reflow the reader.
- On phones the card anchors at the bottom as a collapsible sheet and the page keeps its natural single-column scroll.

## The 100× glow-up

- The dark app panel is now a **gilt bookplate**: cream `--paper-card`, an engraved brass gradient frame with double hairline, warm outer halo, plumed serif prompt, an **illuminated brass drop cap**, brass diamond ornament and fine-ruled progress.
- **Correct selection:** the whole sentence washes gold, throws 20 gold sparks on desktop (13 bright diamond-cut + 7 soft dust; 10 total on phone), the card pulses a gold ring, feedback self-ink has a brass rule and pops in, the progress bar and pips advance, and **Next line →** springs into view.
- The final answer fires two larger bursts and reveals the reflection inside the same floating bookplate. Found sentences remain underlined and gold in the essay.
- Everything honours `prefers-reduced-motion`: the gold state remains, sparks and animations stop.

Scoring, progress keys, auto-kept notes and `/game-session` are unchanged. `window.__GA__`, `[data-ga-action="mark-…"]`, `#next-button` and `#reflection` keep the same QA contract.

The reader page still uses the compiled prompt data shipped with the game. Moving stage generation onto one shared build source remains the next step before rolling this out to all 38.

## Evidence — desktop 1360

- [Read mode before Boost](glow100-susan-read.png)
- [100× glow-up — bookplate card](glow100-susan-boost.png)
- [Collapsed to the cloth reading bookmark](glow100-susan-collapsed.png)
- [Correct selection — gold wash and diamond sparks](glow100-susan-correct.png)
- [Sparkle close-up](glow100-sparks-detail.png)
- [Completed card with reflection](glow100-susan-complete.png)

## Evidence — phone 390

- [Floating bookplate at the bottom](glow100-susan-mobile.png)
- [Collapsed bookmark](glow100-susan-mobile-collapsed.png)
- [Correct selection at phone width](glow100-susan-mobile-correct.png)

Local Playwright: all four stages, first-stage reload resume, completed-run reload retention, zero page errors, zero horizontal overflow at 390px. Live QA after deploy: full Reading Boost QA passed **38/38**.
