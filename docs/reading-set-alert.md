# Reading-set notice — top alert

The blocking “Reading set for you” dialog is gone. New readings now arrive as an in-flow alert at the very top of the page.

## What changed

- `homework-broadcast.js` (source in `rebuild-src/public/`) renders a `section.reading-alert` before the page header.
- It is no longer a modal: there is no backdrop, no focus trap, no `aria-modal`, and the body never gets `overflow: hidden`.
- The alert lists every pending reading with section label, due date, title, unit, in-progress state, club-lead note and **Open reading →** link.
- **Dismiss ×** dismisses the current set for the session. Opening a reading also dismisses that one for the session.
- Dismissal still uses `sessionStorage` key `jollimo-homework-dismissed`, keyed by `id:due`, so a newly posted reading still appears.
- The payload is unchanged: `/homework-broadcast` and `homeworkBoot.homework` both feed it.

## Layout

The alert uses the reader's paper, ink and brass tokens. On desktop, up to two readings sit side by side in a slip spanning the page; long sets wrap. On phones it stacks into one column with no horizontal overflow. It is hidden in print.

## Evidence

- [Desktop alert with two readings](reading-alert-top-desktop.png)
- [Phone alert](reading-alert-top-mobile.png)

Local Playwright, with `/homework-broadcast` mocked to return two readings:

- alert rendered above the header at 60..1300px in a 1360px viewport;
- no `body` overflow lock;
- Dismiss removed it and persisted both keys; reload kept it hidden;
- opening the first reading marked only that key and the next page kept only the remaining reading;
- 390px viewport: two stacked items, zero horizontal overflow.

Added `tests/release.test.mjs` guard: the old modal classes/markup must stay gone and the top-alert markup must remain.
