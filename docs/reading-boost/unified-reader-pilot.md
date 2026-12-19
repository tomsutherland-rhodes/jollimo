# One-surface Reading Boost pilot — On Women's Right to Vote

**Pilot:** Susan B. Anthony, *On Women's Right to Vote* · 2026-12-19

The reader page is now the only surface for this text:

- `/book/susan-b-anthony-womens-right-to-vote/1/` — quiet reading with the existing annotations.
- **Boost this text →** adds the prompt flow to the reader page.
- `/games/susan-b-anthony-womens-right-to-vote/` redirects to the reader's Boost mode.

## What stayed the same

- The four-stage Notice → Interpret → Analyze → Synthesize ladder and the 19 answer lines.
- The existing progress key and saved state, so a run started in the old shell resumes here.
- Four found highlights in the reader text, wrong-answer hints, clean-run scoring, `/game-session`, and auto-kept `/note` entries.
- `window.__GA__` and `#next-button` / `#reflection` so the Reading Boost QA still drives the same run.

## What is new

- The real reader text stays exactly where it is. Each of its 19 sentences is an inline answer button: hover lightly marks it, a wrong choice gets a red wash and hint, and a correct choice turns gold. There is no second list of sentence cards and no inner scroll pane.
- A compact sticky stage card above the text holds the prompt, progress, feedback and **Next line** button. Closing Boost restores shared notes and leaves found sentences highlighted in the text.
- The reader page uses the compiled prompt data already shipped with the game, loaded only for this pilot. Moving stage generation onto one shared build source is the next step before rolling this out to all 38.

## Evidence

- [Read mode](unified-susan-read.png)
- [Boost mode — the answer is in the text](unified-susan-boost-v3.png)
- [Answered — the sentence turns gold, feedback and Next in view](unified-susan-boost-v3-answered.png)
- [Completed run — reflection above the highlighted text](unified-susan-complete-v3.png)
- [Phone layout](unified-susan-boost-mobile-v3.png)
- [Phone — answered](unified-susan-boost-mobile-v3-answered.png)

Local Playwright run: all four stages, first-stage reload resume, completed-run reload retention, zero page errors, zero horizontal overflow at 390px.

Live QA after deploy: the redirected `/games/susan-b-anthony-womens-right-to-vote/` URL completed all four stages through the reader surface, and the full Reading Boost QA passed **38/38**. `/reader-boost-pilot.js` and `/reader-boost-pilot.css` are served from the root, and the old game URL returns **307** to `/book/susan-b-anthony-womens-right-to-vote/1/?boost=1`.
