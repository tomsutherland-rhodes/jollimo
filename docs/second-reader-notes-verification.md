# Second-reader notes — verification

**Feature commit:** `03e8462638` · **Live base:** https://jollimo.com
**Mapping:** [`second-reader-notes.json`](second-reader-notes.json) · [`second-reader-notes.md`](second-reader-notes.md)

## Scope

The curated popular texts are the eight works in the `FEATURED` carousel in
`welcome/index.html`. The note is on **301 reader pages** (all sections) across
those eight works — not on book landing pages or any other catalogue page.

| Feature order | Work | Reader pages | Codes |
|---:|---|---:|---|
| 1 | To My Dear and Loving Husband | 1 | SR-01 |
| 2 | The Raven | 1 | SR-02 |
| 3 | Leaves of Grass | 34 | SR-03–SR-36 |
| 4 | “Hope” Is the Thing with Feathers | 1 | SR-37 |
| 5 | Spoon River Anthology | 247 | SR-38–SR-284 |
| 6 | The Road Not Taken | 1 | SR-285 |
| 7 | The Weary Blues | 7 | SR-286–SR-292 |
| 8 | The Great Gatsby | 9 | SR-293–SR-301 |

Each page has a distinct code and the exact required literal HTML comment,
placed immediately after its final reading `<p>` and before `</div></article>`.
The map is generated from the same `FEATURED` source and checked by tests.

## Checks

- **Raw HTML, all 301 live pages:** exactly one comment per page; exact required
  wording, own code in both places, email, subject line and signature present;
  comment body contains no `--`; correct final-paragraph placement. **301/301**
- **Rendered, all 301 pages in Chromium:** exactly one comment node; marker,
  email and message absent from `document.body.innerText`; absent from
  Playwright’s accessibility-tree `ariaSnapshot`. **301/301**
- **Non-target pages:** all **5,852** local reader pages scanned; **0** contain
  the marker.
- **Layout / visible markup:** removing only the inserted comment from each of
  the 301 post-change pages gives the exact pre-change SHA-256 for **301/301**.
  No layout, styles, client scripts, metadata or visible text changed.
- **Normal JS load:** one page per featured work (8) returned 200 with **zero
  page errors**. Signed-out pages emit three network-401 console entries from
  existing authenticated endpoints; untouched control pages produce the same
  three.
- **Tests:** `npm test` → **111/111 pass**. Build: 5,944 Astro pages, all 5,852
  catalogue pages staged.

Machine QA: [`second-reader-notes-qa.json`](second-reader-notes-qa.json) ·
[`second-reader-notes-console-qa.json`](second-reader-notes-console-qa.json)
