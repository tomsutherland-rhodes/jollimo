# One-surface Reading Boost pilot — On Women's Right to Vote

**Pilot:** Susan B. Anthony, *On Women's Right to Vote* · 2026-12-19

The reader page is now the only surface for this text:

- `/book/susan-b-anthony-womens-right-to-vote/1/` — quiet reading with the existing annotations.
- **Boost this text →** turns the reader page into the prompt-book flow.
- `/games/susan-b-anthony-womens-right-to-vote/` redirects to the reader's Boost mode.

## What stayed the same

- The four-stage Notice → Interpret → Analyze → Synthesize ladder and the 19 answer lines.
- The existing progress key and saved state, so a run started in the old shell resumes here.
- Four found highlights in the reader text, wrong-answer hints, clean-run scoring, `/game-session`, and auto-kept `/note` entries.
- `window.__GA__` and `#next-button` / `#reflection` so the Reading Boost QA still drives the same run.

## What is new

- Boost is now a full-width guided flow: a sticky stage card holds the prompt, progress, feedback and **Next line** button while the options scroll naturally down the page. There is no inner scroll pane.
- The options are wide, numbered sentence cards; solved lines leave the list, and the stage card reports feedback without moving the Next button off-screen. Closing Boost restores shared notes and highlights the lines already found in the reader text.
- The reader page uses the compiled prompt data already shipped with the game, loaded only for this pilot. Moving stage generation onto one shared build source is the next step before rolling this out to all 38.

## Evidence

- [Read mode](unified-susan-read.png)
- [Boost mode](unified-susan-boost-v2.png)
- [Sticky prompt while scrolled](unified-susan-boost-v2-scroll.png)
- [Answered — feedback and Next in view](unified-susan-boost-v2-answered.png)
- [Completed run](unified-susan-complete-v2.png)
- [Phone layout](unified-susan-boost-mobile-v2.png)
- [Phone — answered](unified-susan-boost-mobile-v2-answered.png)

Local Playwright run: all four stages, first-stage reload resume, completed-run reload retention, zero page errors, zero horizontal overflow at 390px.

Live QA after deploy: the redirected `/games/susan-b-anthony-womens-right-to-vote/` URL completed all four stages through the reader surface, and the full Reading Boost QA passed **38/38**. `/reader-boost-pilot.js` and `/reader-boost-pilot.css` are served from the root, and the old game URL returns **307** to `/book/susan-b-anthony-womens-right-to-vote/1/?boost=1`.
