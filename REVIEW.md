# What the two reviews found, and what is left

Two reviews of Jollimo written a week apart, consolidated here so they stop being re-litigated and
so the next person can see what has already been fixed rather than rediscovering it.

- **"Jollimo, as Joe Public meets it"** — 9 Oct, by reading the code and walking the flows (no
  browser). One event type, eight tabs, the Christmas trip as the working example.
- **The phone walk** — 11 Oct, driving the real app in a browser at 390×844, screenshotting every
  screen, unsigned and signed in. Method and evidence in `.review/` (13 screenshots, outside the repo).

They agree on the shape of the verdict, and they disagreed nowhere that matters. **Where they differ,
believe the browser**: the reading review described the tabs and the itinerary as they were meant to
be, and the walk found a stylesheet that only loaded on an event's pages, a board that clipped its own
days on a phone, and "1 days" under a brand-new event's title — none of which is visible from the
components.

## The verdict both reached

**As a tool for the person doing the planning, this is unusually good** — the words, the money, and
being editable where it is read. **As a tool for the group, it stopped one step short**: the invitation
was a link somebody had to deliver by hand, and the people were two lists. Most of the second half is
now fixed; the delivery is not.

## Fixed since the first review

| Finding | What happened |
|---|---|
| "One event type" | Three now: travel, **party**, **a family BBQ** (`40111e1`, `f9e2bd1`) |
| "Eight tabs"; *Bookings* was a links page while the booking checklist was on Packing | The links page is **deleted**; the tabs are Overview · Budget · Packing · The Plan · Days · People (`613ed67`) |
| Two lists of people, and no bridge between them | Roster rows carry emails; **"Put them on the event"** now works — it had been silently dead (`bd3a1e8`) |
| The itinerary is held until everybody agrees | The agreement engine is **deleted**; the itinerary is readable whenever (`55479e6`) |
| Editing happened in a separate editor | The itinerary is a read-only artifact and editing lives on **Days**; the board drags; the money page sets its own numbers |
| The phone experience | The board **stacks** below 900px; the planner stylesheet now loads app-wide (`3cfc492`, `b0f9d23`) |
| "1 days, 0 nights" on a one-day event | One `plural()`; `{daysWord}`/`{nightsWord}` in the copy deck (`b0f9d23`) |
| A misfire is permanent | **Undo** — one press back, the same press forward (`44a961d`) |
| The front door | It lands where the next action is; a stranger can read a real plan at `/sample` (`d1439bb`) |
| Travellers must make an account | Their own link answers for them, no account, and hands over as a proxy (`36068be`) |

## Still open, ranked

1. **Deliver the invitation.** Both reviews put this first and neither changed its mind. The links are
   now on the People page, but they are still a URL to copy: no copy button, no QR (the app already
   makes one for event invites), no share. Every collaborator still costs a copy-paste, and the
   traveller's own page shows a 100-character link as text on a phone.
2. **The headline money number is an average.** Found by the first review and missed by the walk:
   "¥X per person" is the group total divided by the number of people, and on an uneven trip it belongs
   to nobody. The ledger knows the truth, so the headline can say it: *"between ¥1,600 and ¥3,900
   each."* Cheap, and it is the number everybody reads first.
3. **The Days form is an engineer's form.** Nine controls per activity, unlabelled at phone width, and
   13,270px of scrolling for a weekend.
4. **Empty parts of a day on a phone.** Every day shows Anytime, Morning, Afternoon and Evening even
   when three say "Nothing yet" — a five-day trip is twenty mostly-empty sections.
5. **The money's unit is the roster, and two other units exist.** A caterer quotes per **guest**; a
   family pays per **household**. Neither is in the engine, and "settled up" is not either. The party
   and the BBQ both walked into this; it is the largest remaining modelling question.
6. **The traveller's page does not say who sent it.** "Hello Sage" but never "Tom is planning this" —
   on the only page a stranger meets.
7. **Sign-in is an email link only** — no Google, no Apple, and for this family, no WeChat. Email is not
   the native channel for several of the five.
8. **No geography.** Nothing has an address or a pin; places live inside sentences. The biggest content
   gap and the most expensive to close.
9. **Offline is "print it."** Honest advice, and an admission — a metro platform is exactly where a
   cached page would be worth money.
10. **The theme switcher floats over content** on every page, and has covered a live control.
11. **The create form asks no place**, though every event shows one.

## The method note, kept honest

The first review was written against a state that has since moved: eight tabs, one type, an editable
itinerary, a *Bookings* tab. Its findings about the **engine** and the **words** have aged well; its
findings about **screens** were overtaken by the work. The walk was twelve screens at phone width with
the fixture plan — not the fifty-person BBQ, not a long guest list, and nothing verified against real
Postgres. Neither review has been done with a second person watching, which is the only test that
would settle questions 1 and 6.
