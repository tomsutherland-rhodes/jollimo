# Dark-theme contrast in the glowing reader

Reported by children reading *A Midsummer Night's Dream*, Act I Scene 1: the characters were hard to see because the contrast was too light.

## Cause

In the **Lamp** (dark) theme the reader's text switches to light cream (`#f1e7d5`) — but the older glow layer still painted the reading card with a hard-coded light gradient. The same happened to the margin notes, the find bar, and several heading gradients.

Computed colours on the reported page before the fix:

- text: `rgb(241, 231, 213)`
- reading-card gradient: near `#fffcf4`
- approximate contrast: **1.2:1**

The speaker names were not specially coloured; the whole page's reading text had light-on-light contrast in this theme.

## Fix

`site-glow.css` now has explicit dark-theme overrides for the glowing reader:

- the reading card is a dark warm paper gradient (`#2b241a` → `#1d1812`);
- the heading gradient, decorative quote mark and word-hover colours follow the Lamp palette;
- the find bar and margin notes use dark surfaces with light text;
- the same kind of light-only glow assumption was corrected on the shelf statistics/search field and the Search heading.

The light/paper theme is unchanged.

After the fix, the reader's text-on-paper contrast is about **12.5:1 at the top of the gradient and 14.4:1 at the bottom**.

![Midsummer Act I Scene 1 in the Lamp theme after the fix](midsummer-dark-fixed.png)

Also checked in dark mode: [shelf](shelf-dark-fixed.png) and [search](search-dark-fixed.png).

## Guard

`tests/release.test.mjs` now checks that the dark reader override is present and that the root/source glow stylesheets stay identical. Unit suite: **115/115**. CI green; fix live.
