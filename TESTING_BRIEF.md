# Jollimo — adversarial test brief

**Build under test**

```text
Live:      https://jollimo.com
Commit:    81813d3653
Deployment: coming-soon-ehbpmn5bk
Prototype: C:\Users\south\Documents\40 Tooling\4 Websites\Jollimo\prototypes\front-door-flow.html
```

The prototype is a design reference. The live site is the build under test.

## What changed

- `/` now leads to a new anonymous front door at `/welcome`.
- The front door is built around one book, one opening line, one action.
- `/atlas` and `/atlas-system` are open to guests.
- Guests see the unlit Atlas and a “Make a pen name” path to `/join`.
- Signed-in visitors should still land on `/shelf`.

## Routes

| Route | Guest expectation |
|---|---|
| `/` | Redirects to `/welcome`; no login wall |
| `/welcome` | Front door; 200; one book; “Read page one” |
| `/shelf` | Full library; 200 |
| `/book/mhudi/1/` | Real reader; 200 |
| `/atlas` | Guest Atlas; 200; no login redirect |
| `/atlas-system?box=africana` | Guest system; 200 |
| `/join` | Pen-name / join page; 200 |
| `/login` | Login; 200 |

## Required checks

### 1. First arrival

- Open `/` in a clean browser profile.
- Confirm it lands on `/welcome`, not a login screen or the old catalogue grid.
- Confirm the hero, book object, margin note, club strip, four doors and Atlas teaser are visible at 1440×1000.
- Confirm the primary action is **Read page one** and it opens `/book/mhudi/1/`.
- Confirm “Why this book?” expands without layout breakage.
- Repeat at 390×844.
- Confirm no horizontal scroll.

### 2. Signed-in routing

- Sign in with an existing tester account. Do not create or delete testers.
- Open `/`.
- Confirm the welcome page redirects to `/shelf`.
- Confirm no redirect loop and no flash of a broken page.
- Open `/welcome` directly while signed in; confirm it also redirects to `/shelf`.
- Sign out; confirm `/` returns to `/welcome`.

### 3. Guest Atlas

- In a clean profile, open `/atlas`.
- Confirm it renders without a login redirect.
- Confirm the guest copy is present: “The map is open…” and “Make a pen name”.
- Confirm no personal reading data or GPA is requested.
- Open `/atlas-system?box=africana` directly.
- Confirm it renders as a guest and the “Make a pen name” CTA goes to `/join`.
- Disable WebGL or block the Three.js module; confirm the fallback system list still renders.
- Repeat on mobile.

### 4. Do not break the reader

- Open `/book/mhudi/1/` from the front door.
- Confirm the page weight is still the windowed version: ~1.29 MB, no permanent word-span flood, CSS applied.
- Confirm Back returns to `/welcome`.
- Confirm `/shelf` still works and is not replaced by the welcome page.

### 5. Links and failures

- Crawl the welcome page for 404s.
- Confirm all four door links resolve:
  - `/book/hills-like-white-elephants/1`
  - `/book/jekyll/1`
  - `/book/romeo-and-juliet/`
  - `/book/mhudi/1/`
- Confirm the root redirect preserves no broken query string.
- Confirm `/welcome?x=1`, `/atlas?box=africana`, and direct hash links do not error.
- Confirm no console errors except the expected guest `/me` 401.

### 6. Adversarial cases

- Open `/` with cookies disabled.
- Open `/` with JavaScript disabled. The welcome page should still render; the signed-in redirect will not run.
- Open `/atlas` with JavaScript disabled. The fallback list should be usable.
- Open `/welcome` with a stale `door_session` cookie.
- Try `/atlas` with a malformed `box` parameter.
- Try `/atlas-system?box=../../etc/passwd`.
- Try `HEAD` and `OPTIONS` on the public routes.
- Check cache behaviour after a hard refresh.
- Check the page at 320px, 768px, 1024px and 1440px.
- Use keyboard only: tab to “Read page one”, “Why this book?”, Library, Atlas, Sign in.
- Enable reduced motion and confirm no animation blocks access.

### 7. Accessibility

- Headings should be in order.
- The book object is decorative and must not be announced as an unlabeled image.
- “Read page one” must be the first clear action after the hero copy.
- Paper background and ink must meet WCAG AA for body text.
- The Atlas guest CTA must be keyboard reachable.
- No focus trap on the welcome page.

## Known and intentional

- **Guest annotation is not in this production slice.** The interactive annotation → pen-name flow is in the prototype only. Do not report that as a production regression; it is the next backend slice.
- The Atlas has a WebGL canvas and a plain fallback. Both are expected.
- A guest `/me` request returning 401 is expected.
- `/welcome` is public; `/shelf` remains the signed-in/full library surface.
- The prototype and production are separate. Test the live routes for production findings.

## Report format

For every finding:

```text
route
viewport/browser
signed in or guest
steps
expected
actual
screenshot
console/network evidence
severity: blocker / high / medium / low
```

Do not change data, accounts, deployments or generated pages. Read-only testing.
