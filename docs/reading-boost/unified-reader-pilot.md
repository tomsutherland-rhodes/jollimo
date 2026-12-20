# Reader-native Reading Boost — rolled out to all 38 games

Susan B. Anthony was the one-work pilot. The same shell is now live for **every Reading Boost game**: **38 games · 171 stages**.

The reader remains the reader. Reading Boost is a paper bookplate floating over it.

## What is live

- The **38 hub cards** now link directly to `/book/<slug>/<startUnit>/?boost=1` — the reader page where that game's first prompt lives.
- Every old `/games/<slug>/` URL returns **307** to the same reader Boost URL.
- All units of all 38 game books load the reader-native Boost script; other books stay quiet.
- The top-nav **Boost this text →** is a plain brass-underlined reader link.
- The floating bookplate works as before: the actual text is the answer surface; a correct sentence turns gold, throws diamond sparks, pulses the card and reveals **Next line →**.
- The card collapses to a stitched cloth bookmark and reopens with state intact.
- Scores, progress keys, auto-kept notes, `/game-session`, `window.__GA__`, `[data-ga-action="mark-…"]`, `#next-button` and `#reflection` are unchanged.

## Multi-unit books

Games are no longer trapped in a single reader page.

- **12 games** have stages across more than one reader unit.
- **6 games** begin outside unit 1: *Sonnets from the Portuguese* (2), *Harlem Shadows* (2), *Riders to the Sea* (2), *Flint and Feather* (2), *Paradise Lost* (3), *Spoon River Anthology* (2).
- Each game now carries `startUnit`; the hub and old-game redirect use it.
- When a correct stage is the last one in its reader unit, **Next line →** saves progress and opens the next relevant reader unit in Boost mode. There is no page of empty options in between.
- If a Boost link lands on a different unit from the active stage, it resumes at the unit that owns that prompt.
- A “Read again” reset returns to the game's first unit.

## Windowed pages

Long units still use the reader's word-windowing: the reader spans only words near the viewport and recycles the DOM while scrolling. Reading Boost now works with that system instead of fighting it.

- On static units, sentence wrappers are created once.
- On windowed units, Boost re-applies its sentence wrappers after WordRegistry hydrates a paragraph (`WordRegistry.onChange`).
- Matching uses the reader's actual token text: the reader strips Markdown `_` emphasis markers, so sentence matching strips them too. This is why e.g. *Thackeray* and *Civil Disobedience* complete their later stages.
- A sentence that cannot be matched exactly stays ordinary reading text. Every **171/171** stage target is matched.

## The look, unchanged from the pilot

Cream bookplate, brass gradient frame, double hairline, warm halo, illuminated drop cap, brass dotted hover underline; correct answers wash gold, launch 20 gold sparks on desktop (13 diamond-cut + 7 soft dust), pulse the card and spring the Next button. Phone keeps the collapsible bottom sheet. Reduced motion keeps the gold state without sparks or animations.

## Evidence

- [Read mode — before Boost](glow100-susan-read.png)
- [Bookplate card — pilot](glow100-susan-boost.png)
- [Collapsed cloth bookmark](glow100-susan-collapsed.png)
- [Correct selection — gold wash + diamond sparks](glow100-susan-correct.png)
- [Sparkle close-up](glow100-sparks-detail.png)
- [Completed reflection](glow100-susan-complete.png)
- [Phone layout](glow100-susan-mobile.png)
- [Phone — answered](glow100-susan-mobile-correct.png)
- [Rollout — Midsummer, stage 1 of 23](rollout-midsummer.png)
- [Rollout — windowed Self-Reliance reader](rollout-self-reliance.png)

## QA

`npm run check:reading-boost` was updated for the rollout:

- each game starts from its old `/games/<slug>/` URL, proving the redirect and start unit;
- stage clicks follow real reader-unit navigation where a scene boundary crosses a page;
- the phone test now minimises the card to its bookmark, clicks a sentence, and expects the card and Next to return;
- reduced-motion checks the new `.rbp-sentence.just-found` and `.rbp-spark` elements.

**Live result: 38/38 games passed · 171 stages clicked · 111/111 unit tests.** The QA report is [qa-report.json](qa-report.json).
