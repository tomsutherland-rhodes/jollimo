# Very tall reader pages stayed invisible

Reported: `/book/madman-his-parables-and-poems/1/?boost=1` looked blank below the header.

## What was wrong

The page was loading correctly: `window.__GA_READY__` was true, all 576 sentence wrappers existed, and the reading text was in the DOM. The `.reader-main` block was `30,156px` tall and carried `glow-reveal`, which starts at `opacity: 0`.

`site-glow.js` only added `glow-in` after **4%** of an observed element became visible. For that block, 4% is roughly `1,206px`; the viewport (with the observer's bottom `-5%` margin) could show at most about `900px`. So the observer never fired. The same happened in plain read mode — not only Boost.

## Fix

`site-glow.js` now observes with `threshold: 0`, keeping the same bottom `-5%` margin. A tall block starts its reveal as soon as it enters the viewport. Both the root served copy and `rebuild-src/public/site-glow.js` were updated.

After the fix, the reported live URL reports `.reader-main.glow-in` and computed `opacity: 1`.

![Revealed Madman Boost reader](../madman-boost-fixed.png)

## Guards

- `scripts/check-reading-boost.mjs` now asserts `.reader-main.glow-in` for every game before clicking a single line.
- `tests/release.test.mjs` checks the zero-threshold observer and source/served parity.
- Full live QA passed again: **38/38 games**, plus phone and reduced-motion checks.
- Unit suite: **113/113**.
