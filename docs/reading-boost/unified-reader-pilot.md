# One-surface Reading Boost pilot — On Women's Right to Vote

**Pilot:** Susan B. Anthony, *On Women's Right to Vote* · 2026-12-19

The reader page is now the only surface for this text:

- `/book/susan-b-anthony-womens-right-to-vote/1/` — quiet reading with the existing annotations.
- **Boost this text →** opens the prompt book in the reader's right margin.
- `/games/susan-b-anthony-womens-right-to-vote/` redirects to the reader's Boost mode.

## What stayed the same

- The four-stage Notice → Interpret → Analyze → Synthesize ladder and the 19 answer lines.
- The existing progress key and saved state, so a run started in the old shell resumes here.
- Four found highlights in the reader text, wrong-answer hints, clean-run scoring, `/game-session`, and auto-kept `/note` entries.
- `window.__GA__` and `#next-button` / `#reflection` so the Reading Boost QA still drives the same run.

## What is new

- The prompt rail sits in the reader's margin column; closing it restores shared notes. On phones it follows the text as a single-column card.
- A boost marker highlights found lines in the actual reader text.
- The reader page uses the compiled prompt data already shipped with the game, loaded only for this pilot. Moving stage generation onto one shared build source is the next step before rolling this out to all 38.

## Evidence

- [Read mode](unified-susan-read.png)
- [Boost mode](unified-susan-boost.png)
- [Completed run](unified-susan-complete.png)
- [Phone layout](unified-susan-boost-mobile.png)

Local Playwright run: all four stages, first-stage reload resume, completed-run reload retention, zero page errors, zero horizontal overflow at 390px.

Live QA after deploy: the redirected `/games/susan-b-anthony-womens-right-to-vote/` URL completed all four stages through the reader surface, and the full Reading Boost QA passed **38/38**. `/reader-boost-pilot.js` and `/reader-boost-pilot.css` are served from the root, and the old game URL returns **307** to `/book/susan-b-anthony-womens-right-to-vote/1/?boost=1`.
