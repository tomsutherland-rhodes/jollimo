# Jollimo — upgrades worth building

Free ideation, 13 November 2026. No code here; this is the menu. Each idea has the reason it earns its place and a
rough size (S under a day, M a few days, L a sprint or more). Judged against one question: does this make Jollimo
the obvious tool for a real event, or does it make it a busier one?

---

## 0. The insight that should shape everything else

**A plan is not a container of objects; it is an arc.** Decide the date → invite the people → split the work →
run the day → close it out. Every planning tool organises by object (tasks, files, people) and leaves the arc for the
human to hold in their head.

If Jollimo shows the arc — a quiet five-step rail across the plan saying where you are and what the next step is —
the product becomes teachable in one sentence, and the tabs stop being a filing cabinet. Everything below is worth
more once that rail exists.

**Idea 0 — The arc rail.** Decide · Invite · Organise · Run · Close. Each step shows one sentence about what it means
and one action that advances it. It is computed from state (has a date? has people? has work? has a running order?
is it after the date?), not configured. **M**, and it is the highest-leverage single change on this list.

---

## 1. Before the plan exists

1. **Find the date.** A poll: pick 2–4 candidate dates, send one link, everybody marks what they can do, the grid fills
   in. This is the *first* job in every group event and nothing here does it. It also onboards people before they
   have any reason to sign up. **L** — but it is the strongest acquisition loop on the list.
2. **Templates.** "Mum's 70th", "Hen do", "Team offsite", "Works do", "Wedding", "Kids' party", "Coffee morning".
   Each creates roles, a dozen responsibilities with sensible due dates, and a day skeleton. Removes the blank page,
   which is where most people currently stop. **M**.
3. **Duplicate last year's.** Copy a plan's structure, not its guests or its dates. **S**.

## 2. The plan itself

4. **Relative deadlines.** A job is due "2 weeks before the day", not "12 November". Move the date and every relative
   deadline moves with it, with a line saying what moved. This is a quiet superpower and almost nobody does it well.
   **M**.
5. **Plan health, one line.** "5 days to go · 2 jobs overdue · 1 job has nobody on it." Computed, not decorative, at
   the top of the plan. **S**.
6. **Phases: before / during / after.** "After" is the forgotten third: thank-yous, refunds, photos, the review.
   A plan that closes itself is a plan people come back to. **M**.
7. **Your next three things.** Plans are organiser-centric; add a "for you" strip for whoever is looking. **S**.
8. **Undo.** "Elle moved Book the restaurant to Friday — Undo." Activity log entries become reversible for a minute.
   **M**.

## 3. The day (the differentiator)

9. **Zoom surface.** Month → week → three days → day, with drag, resize, and snapping. Already scoped as the
   planner's slice 2; still the thing that makes this different from a spreadsheet. **L**.
10. **Running order as a printable.** A one-page PDF: times, what, who, where, contact numbers. The thing people
    actually put on a table. **S–M**.
11. **Live mode.** On the day: a full-screen "now / next" with a countdown and a single button — "we're running 15
    minutes late" — which ripples every later block. This is the screen he described as a "live calendar" and it is
    90% of the value of a mobile app. **M**.
12. **Who is needed when.** A people × days grid: Elle all four days, Jon Saturday only. Reveals over-commitment
    instantly. **M**.
13. **Travel gaps.** Two venues back to back with no gap gets flagged. **S**.
14. **Weather for the day.** For outdoor plans only, from a free API, shown on the day view. Small, delightful,
    genuinely useful. **S**.

## 4. People and guests

15. **RSVP links that need no account.** Guests open one link: coming / can't, number of heads, dietary note. This
    closes the loop the public share link opened, and it is the most-requested thing in this category. **L**.
16. **Guest → organiser.** "Rosemary is helping with lifts" promotes a guest to an organiser with a role, keeping her
    RSVP. **S**.
17. **Dietary rollup.** "3 vegetarian · 1 shellfish allergy · 1 no gluten" as a kitchen sheet you can print. **S**.
18. **Seating.** Drag names onto tables, table capacity warnings. Large, beloved, and expensive to build; do it only
    after RSVP. **L**.
19. **Invite by link.** A revocable link that grants a role on acceptance — no email needed. Pragmatic while mail is
    unreliable, and better product anyway (some people simply prefer a link). **M**.

## 5. Money

20. **Budget.** One number per plan, categories, committed vs spent, cost per head. The moment a plan has a venue it
    has a budget. **M**.
21. **Who paid what.** Costs with a payer, then a settle-up summary: "Jon owes Elle £40." No payments, no Stripe —
    just the arithmetic every group chat does badly. **M**.
22. **Deposits and their deadlines.** A deposit is a job with a date and an amount; tie them together. **S**.

## 6. Communication, done calmly

23. **What changed since you last looked.** A digest, on the plan and optionally by email — not notifications. Fits
    the "calm" promise and answers the question everybody asks in the group chat. **M**.
24. **Notes on a job.** A thread on a responsibility rather than a general chat. Keeps discussion attached to the
    thing it is about, and avoids building Slack. **M**.
25. **One weekly summary.** Sunday evening, per plan, three lines. **S** once email works.

## 7. Craft

26. **Command palette (⌘K).** "add job", "invite", "go to day", "share". Makes a web tool feel like a professional
    one, and it is a few hours of work. **S**.
27. **Density toggle.** Comfortable / compact. Planning screens get dense; let people choose. **S**.
28. **Print stylesheet.** Running order and guest list, on paper, without the chrome. **S**.
29. **Keyboard everywhere.** Arrow keys in the day, Enter to open, Space to complete. **M**.
30. **A second type voice.** Manrope at 600 for in-app titles, reserving Fraunces for the landing and the public
    page — an option to compare, not a fixed opinion. **S**.

## 8. Platform

31. **PWA with an offline day view.** Events happen in fields and basements with no signal. Cache the day, the guest
    list and the contact numbers. This is the strongest argument for installing it. **M**.
32. **Calendar export.** A per-plan `.ics` feed so the day lives in the calendar people already use. **S**.
33. **Add to calendar** for guests on the public page. **S**.

## 9. Deliberately not, though they will be tempting

- **A chat.** Every planning tool that added chat became a worse chat. Notes on a job is the honest version.
- **AI for its own sake.** One exception below.
- **An integrations marketplace.** Calendar export and a webhook cover 80% of it.
- **Dark mode** before the day view is right.
- **Gantt charts.** Nobody plans a birthday in a Gantt chart.
- **Gamification, confetti, streaks.** This is somebody's mother's seventieth.

## 10. The one AI idea worth having

34. **Turn a thread into jobs.** Paste the WhatsApp conversation; get responsibilities with suggested owners and
    relative due dates, each one editable before it is created. It solves the actual transition — from talking about
    it to having a plan — which is the moment this product exists for. Needs cost control and a clear "review before
    saving" step. **M–L**.

---

## The five I would build, in this order

1. **The arc rail** (0) — makes the product teachable; everything else lands better afterwards.
2. **Find the date** (1) — the first job, and the best acquisition loop available.
3. **RSVP links** (15) — closes the guest loop without accounts, on top of the public page that already exists.
4. **Zoom surface + live mode** (9, 11) — the differentiator: the day, hour by hour, and then as it happens.
5. **Relative deadlines** (4) — the quiet feature that makes the plan survive a date change.

Then budget and settle-up (20, 21), which turn a planner into the thing a group actually needs after the
planning is done.

## What "premium" means for the next round of craft

Not more surface — fewer, better. One more considered detail than a competitor, everywhere: the empty state that
says what to do next, the number that carries its unit, the refusal that names who can help, the print that comes out
clean. Paperwhite was the right direction; the next refinement is typographic (one voice in-app, one on the page) and
mechanical (density, keyboard, print), not decorative.
