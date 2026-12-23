# Jollimo — human throughput experience test

**Date:** 24 December 2026, ~05:46 Asia/Shanghai  
**Browser:** freshly opened Chrome Incognito, desktop window, 1694×1002 screenshot viewport  
**Site:** live `jollimo.com`  
**State:** guest reader, no account; no content submitted or changed

I used the product as a visitor — keyboard in the address bar, clicking real links and controls, reading the rendered screen and using Chrome's accessibility tree only to identify targets. Times below are wall-clock from the dispatch of the intent to the first point I could observe usable feedback. They are an experience sample on one machine and connection, not a benchmark.

## Throughput summary

| Intent | Time to usable feedback | Feel / what happened |
|---|---:|---|
| Cold open `/welcome` from the address bar | **0.79s** | Landing was fully readable on the first capture; no spinner. |
| Press **Read →** on the featured Bradstreet poem | **1.41s** to new title/address; reader visible next capture | Fast enough. The tab title changed while the old landing was still painted for a moment. |
| Chrome Back to Welcome; Forward to poem | **0.59s / 0.74s** | History navigation is quick and content returns without a reload ceremony. |
| Click in-text Find, type `love` | **1.17s** including typing | Field shows `1 / 6`; all six matches are highlighted in the poem immediately. This is the strongest interaction. |
| Open `/shelf` from address bar | **0.78s** to full shelf | Large page, quick enough; no visible break. |
| Type `midsummer` in shelf filter | **0.85s** including typing; count updates to **1 MATCH** | **Broken visual result.** The displayed grid never filters — it still shows all 49 PLAY cards. |
| Click the filtered Midsummer result | **0.46s** to contents page | Quick; clear title, date, 9-scene list, word counts. |
| Open Act I, Scene 1 from contents | **1.1–1.8s** to settled new text | Tab title/DOM change earlier; I captured the old scene once after the title changed, then the new scene after letting it paint. |
| Use **ACT I, SCENE 2 →** | **1.2–1.8s** to settled new text | Same handoff; fast for a full scene, but the old text lingers briefly after the title changes. |
| Follow **READING BOOST** → hub | **1.05s** | Dark hero, filters and “Start with a short one” are immediately on screen. |
| Press **START WITH A SHORT ONE** | At 0.96s still showed hub + loading spinner; usable on the next check by ~2s | Acceptable but the slowest handoff in the run. |

Overall: **page-to-page speed felt good**, generally around one second or less. The human would not sit waiting on network for most of the journey. The biggest losses are not milliseconds; they are places where the interface wastes a reader's action or points to the wrong next step.

## Findings from the human pass

### P1 — The shelf filter tells the truth in the count but lies in the grid

Typing `midsummer` changes the URL to `/shelf?q=midsummer`, leaves the typed query in the box, and changes the count from `253 ENTRIES` to **`1 MATCH`**. Yet the visible grid still shows all 49 PLAY cards in their original order. The same unfiltered-looking grid is still there after 2+ seconds. Only Chrome's accessibility tree exposes the single result.

Programmatic confirmation on that URL: **253 `.book-card` elements; 252 have `hidden`; 252 of those still compute to `display: block`**. The authored `.book-card { display: block }` rule beats the browser's default `hidden` presentation. The existing `[hidden]` guard covers `.collection-list` but not `.book-card`.

Consequences: a sighted visitor cannot use the shelf filter; the visible and semantic contents disagree; a screen-reader visitor gets a different result list from a sighted colleague. This was the largest throughput defect. It is probably a one-rule CSS fix on the shelf (`[hidden]` must win), but I did not change it during this read-only test.

### P2 — The fixed score badge sits on top of the annotation work area

On the reader and book index at this desktop size the floating `0.0 / 10 · NOT YET TODAY` badge sits over the bottom-right of the annotation panel, including the right edge of the textarea / Save area. It is the same fixed widget that was fixed for contrast; its placement now costs usable writing space and draws a score at a guest who has not signed in.

### P2 — Guest annotation controls look editable but the panel says to sign in

On the public Bradstreet and Midsummer chapters the right rail exposes **LITERARY COMMENTARY / ESL SUPPORT**, an active-looking `Write what you notice…` field and **SAVE ANNOTATION**, next to “Sign in to see the shared field.” A guest can begin composing before discovering it cannot persist. Gate or replace the form for signed-out readers; show the sign-in action where the form is.

### P3 — Reading comfort is traded for full width on long prose

The wide desktop card is excellent for the short poem and the shelf. On Midsummer's prose the text runs in very long lines across nearly the full card (roughly 1,000px at the test viewport). That is more tiring to track than a conventional book measure and will lower actual reading throughput even though the page loads quickly. The reading card can stay full-width while the prose column inside it has a comfortable measure.

### P3 — Dual scroll targets and status noise

The right rail has its own scrollbar beside the page scrollbar; a wheel over the rail scrolls only the rail. That is normal for a sticky panel but makes moving down the poem easy to miss. The guest's floating weekly score (`0.0`, “NOT YET TODAY”) also remains a constant distraction above the “no grades” copy. Neither breaks the flow; both make the reading surface busier than it needs to be.

## What worked well

- Cold arrival, shelf load, book contents and Reading Boost hub all became usable in roughly **0.5–1.1s**.
- **In-text Find is excellent:** typing `love` immediately highlights six matches and shows the count in the field.
- Cross-page navigation consistently changes title/URL first; the visual paint lags by a fraction of a second but I never got a blank page or a long spinner.
- The Reading Boost panel is already visible on the activity's first screen, so the prompt-to-text distance is short.
- No horizontal overflow, clipped primary action, or missing page occurred in the walkthrough.

## Suggested order

1. Fix the `.book-card[hidden]` display rule and retest the shelf as a sighted human, keyboard user and screen reader.
2. Move the score badge clear of the annotation rail (or hide it while the rail is open), and gate the guest annotation form.
3. Put a readable measure on long prose inside the wide card.
4. Re-run this route with a populated signed-in account and at 390px to check the same intents once the above are fixed.

**Traces:** Chrome was closed after the pass. No annotations, messages, search macros or account settings were saved. The first Chrome launch inherited the machine's existing signed-in browser profile; I closed that window without interacting and ran every timed/gazing step in fresh Incognito. I did not use any private class or account content in this report.

## Repaired — verified on live

Commit `c51bb17392` fixes the human-pass findings and was deployed:

- **Shelf filter:** `.shelf-page .book-card[hidden]` / `.shelf-section[hidden]` now win, so `/shelf?q=midsummer`
  shows exactly **one visible card, one section and one link** (253 cards, 252 hidden; verified with computed styles).
- **Guest score:** anonymous `/reading-score` now returns `{ ok: true, guest: true, rating: null }`; the badge does
  not mount for guests, and CSS hides it on reader pages with the annotation rail for signed-in readers (verified
  `display:none` while the composer remains).
- **Guest annotation:** the composer is hidden in the static HTML until `/me` confirms a signed-in reader. Guests get
  a **Sign in to annotate →** card; word clicks and the Highlight & annotate button no longer open an unusable
  composer. The signed-in verifier still sees the full composer and annotation tool.
- **Prose measure:** `.reading-body` is capped at **70ch** inside the full-width card; measured width is now **731px**
  at 20.88px font on the Midsummer scene (was ~1,000px).
- **One scrollbar:** the annotation rail is now in normal flow (`position: relative; overflow: visible`) instead of a
  sticky inner scroller. Its internal heading/mode bars likewise no longer stick.

Post-repair regression: **136 live renders** again pass with **0 page errors, 0 horizontal overflow, 0 sub-11px text
and 0 automated contrast flags**. The full `npm test` suite passes **126/126**. The only geometric small-target
exceptions are unchanged (carousel dots with enlarged pseudo hit areas and native checkboxes inside labels).
