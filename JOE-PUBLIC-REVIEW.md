# Joe Public review — frustration and confusion first

What this is: a walk through Jollimo as an ordinary person would meet it, looking for one thing only —
**where Joe gets confused or annoyed**. Not a design review, not a code review, not a feature list.

How it was done, so you can judge how much to trust it:

- A **seeded instance** (the five example events), and every page Joe can reach turned into a plain-text
  transcript of the words on it: 34 pages, 134 KB, the organiser's own event page by page, the entry
  pages, and the pages a **guest, a committee member and a supplier** land on from an email.
- Four reviewers read those transcripts **without the source code**, one group of pages each, under one
  brief: you are Joe, you have never seen this app, quote the exact words, rank by how lost you feel,
  propose the smallest fix.
- Then **every contested claim was checked against the real markup and the source**, because a review
  that lists things that are not true is worse than no review. That checking overturned some of it — see
  "Claims I checked and threw out" at the end. Two 5/5 findings were artefacts of my own transcript
  tooling being blind to form fields, and one was a development-environment address. They are not here.

The ranking below is by how lost Joe feels times how often he meets it. "Lost 5" means a person would
give up or ring somebody and ask.

---

# The twelve that matter

## 1. "Seats" is the app's word for jobs, and Joe has never heard it (Lost 5)

> "The seats that matter are handed over. **Fill the seats** ."
> "You are still holding **1 seats** yourself."
> "**Seat**" as a table column. "You are volunteers" / "the volunteers seat" in an email.

Two independent reviewers flagged this, and it appears on 9 pages. The whole app is built on the
metaphor — roles are seats on a committee — and it is **never once explained**. Worse, "seat" already
means something at an event (a chair, a ticket), so Joe's first guess is wrong: "Fill the seats" reads
like ticketing. And on a page where it is a *column heading* over "Entry / Treasurer", it reads as
seating.

Smallest fix: stop saying seat to the user. The navbar already says **Roles** — use that word
("You are still doing 2 of these jobs yourself. Hand over Communications first."). If the metaphor is
kept anywhere, define it once, the way the meetings page defines its two words.

## 2. The money page tells four different stories about the same money (Lost 5)

> "which leaves **A$3,418 over**"
> "**Short A$2,845** once everything owed is settled"
> "On the current plan the event clears about A$3,418, and so far it is at **A$0**."
> "The target is **A$6,000**."

A$3,418 up, A$2,845 down, A$0 raised and a A$6,000 target, all on one screen, none of them labelled as
"what we planned", "what we owe", "what came in" or "what we are trying to raise". The one number Joe
actually wants — the target — is inside a collapsed *Why* panel. He cannot answer his committee's
simplest question: did we make money?

Smallest fix: lead with one plain sentence, then the labels. "So far A$700 has come in and A$3,225 has
gone out. If everything promised arrives you finish about A$3,418 up. Your target was A$6,000." Move
the other figures behind the *Why*.

## 3. Two currencies on one page, with no line saying which one the event is in (Lost 4-5)

> "**A$3,882** planned to spend" … "Jollimo event fee (S$50) **S$50**"
> "**Also in SGD , kept apart** … Not converted into AUD and not added to the figures above."
> "Not converted into AUD and not added to the figures above. **There is no rate that would be true.**"
> A currency picker (**SGD ZAR CNY USD GBP EUR AUD**) on every single money row.

This is the per-amount currency model — my work — and from Joe's chair it reads as a bug. His budget is
in Australian dollars, he never chose Singapore dollars, and the S$50 fee sits *inside* a table whose
heading is "Budget Agreed Spent" in A$. "There is no rate that would be true" reads like the app
admitting it cannot add up. The event's own currency is never stated anywhere on the page.

Smallest fix: one line at the top — "This event's money is in Australian dollars (A$)" — the fee shown
as **"Jollimo's fee — S$50, paid by us"** with no money symbol in the A$ columns, and the per-row
currency picker demoted so a fat finger cannot re-denominate a line.

## 4. "The path" and the stage strip (Lost 5)

> "**Start Done Plan Done Money Done People Done Invite Done The day You are here After Day +7**"
> "You are at **Plan on the path**."
> "Everything on **the path**" — as the heading of the page called **To do**.

Nine unlabelled words with "Done" repeated, ending in "After Day +7" which means nothing. Meanwhile the
app calls the same idea three things: *stages* (never shown), *the path*, and *steps* (the jobs). Joe
navigates to "To do" and is told he is looking at "everything on the path".

Smallest fix: name it once and label the strip. "You are at **Plan** · 4 stages to go", and the To do
page says "Everything you have to do".

## 5. Grammar and plural bugs — the app looks broken (Lost 2-4, but everywhere)

> "**1 days to go**" · "You are still holding **1 seats** yourself" · "**1 customers**"
> "**3 date s already past**" · "**Due Due:** Brief the helpers" · "**S$$ 50**"
> A guest's invitation: "**Hello The,**" (from "The Nguyen family")

Each is small; together they are the loudest signal that nobody finished. Joe notices "1 days" and
"Hello The," far more than any careful copy. `S$$ 50` is a real typo in the source on the **create
page**, right next to the fee he is agreeing to, and `3 date s` is a broken template.

Smallest fix: one plural helper used everywhere, and a proofread of the money strings. This is the
cheapest fix in the whole document for the most visible gain.

## 6. The app cannot decide whether it is "I" or "Jollimo" (Lost 3, cross-cutting)

> "From that **I** lay out the whole thing" · "**I** will pick by date as usual" · "**I** have put in a
> first draft"
> "**Jollimo** is saving." · "**Jollimo** event fee (S$50)" · "**Jollimo** emails you a link" ·
> "**Jollimo** No ticket types yet."

"Jollimo" appears **119 times across 30 pages**, sometimes as the app talking about itself in the third
person, sometimes as the voice talking in the first. Joe does not know whether Jollimo is a person, a
company, or the software — and in the emails, "Jollimo" is the *sender*, which is why invitations look
like they came from a stranger (finding 8).

Smallest fix: pick the first person for the voice ("I") and reserve "Jollimo" for the product name, the
fee line and the sender. One afternoon of find-and-replace on the copy.

## 7. The journey words on the email links: nobody says who asked (Lost 4-5)

> Committee email: "Sign in with this email and the event is yours to see. No password." — links to a
> bare **/login**
> The welcome page: "**Someone** has asked you to help with an event." — no name, no event, no date
> Invitation: "You are invited to Spring Fair … **Jollimo**" (no person, club or school named)
> Supplier: "**Jollimo** / **Jollimo** / The organiser asked for a quote."

Every outward-facing page is anonymous. A person who has never heard of Jollimo gets an email from
"Jollimo", is told "someone" invited them, and is asked for their email address. That reads like a
phishing attempt — and the supplier emails already do it right ("Jollimo, for the Spring Fair
committee"), so the pattern exists.

Smallest fix: name the organiser and the event on every one of these ("Priya has asked you to help with
Spring Fair on 8 October"), sign invitations "for the Spring Fair committee", and give committee
members the same one-click personal link guests get instead of sending them to /login.

## 8. Two dead ends for the person who clicks a link (Lost 5 and 4)

> "That link was not complete, so there is nothing here to open. **Ask for a new link**" — no button, no
> field, no address.
> "**Not just yet** — The organiser is still getting this ready. Check back soon, or **ask them for the
> link once it is live**." — said to somebody who just used the link.
> "Your invitation email has your own link. **Use that one to reply**" — said to somebody who used the
> link they had.

Half-finished links happen constantly in email (line wrapping, phones). The page tells Joe's guest to
"ask" with no way to ask, and the not-live page tells them to ask for the thing they already have.

Smallest fix: an email field and "Send me a new link" on the first; "This isn't ready yet — you'll get
an email when it is" plus the organiser's name on the second; "Put your email in and we'll send it
again" on the third.

## 9. "It will probably be hot" is a checkbox that changes Joe's shopping list (Lost 4)

> A checkbox in the create form and the settings page, labelled exactly: "**It will probably be hot**"

Nothing says what it is asking or what happens. From the source: it is `hotWeather`, and it multiplies
the quantities (`quantityFor(rule, headcount, hot)` → `hotFactor`) and the shopping page then says
"Sums for 300 people **on a hot day**". So it silently changes how much ice, water and shade the app
plans to buy, and Joe has no idea he is being asked a question.

Smallest fix: make it a question with its consequence — "**Will it be hot?** Adds ice, water and shade
to the shopping list." It is one of the few places the app can save Joe real money, and it is currently
invisible.

## 10. The calendar merge I shipped today — four confusions, all mine (Lost 4)

> Menu: "Home Chat To do Money Guests Suppliers **Calendar**" — panels: "**[+ open this] Running order**"
> and "**[+ open this] The day**". Neither word is in the menu.
> "**Nothing on this date.**" immediately above a full timetable of twelve timed entries.
> The same timetable in three places: "The day" panel, "What is coming", and the editable panel.
> "**Running order**" the panel, "**Programme**" the eyebrow, "**Running order**" the legend entry, and
> "**Running order · Day 2**" the heading inside The day.

The date bug has a precise cause: the panels show the *event's day 1* when the date you are looking at
is not one of the event's days (`dayNumber(...) ?? 1`), so the calendar can say "Nothing on this date"
and show twelve entries below it. A reviewer caught it because it looks exactly like a broken page.

Smallest fix: put one line above the panels — "**Showing Thursday, 8 October**" with a change link —
and only show them when the date is one of the event's days. Then call the panel the same thing the
menu calls it, and stop repeating the timetable in "What is coming".

## 11. "The door" and the guest list on the calendar (Lost 5)

> "### The door **0 of 162 here**" · "**The Nguyen family 12 + 3**" · "[button] **Paid**"

"The door" is event-speak for arrivals; "0 of 162" is unexplained; "12 + 3" is a code (12 adults and 3
children, but it never says so); and "Paid" is a *button*, so Joe cannot tell whether it is a status or
something he must press. The "12 + 3" appears on the guests page too, and the arrivals list now sits on
the calendar page, where nobody expects it.

Smallest fix: "**Who is coming — 0 of 162 arrived**", write the party as "12 adults + 3 children", show
"Paid" as a word with a separate "Mark as paid", and say once what the numbers count.

## 12. The quote/price and "worth" wording for suppliers (Lost 3-4)

> "The organiser asked for a quote. Here is what they wrote." … "[label] **Your rough price**, in CNY"
> A supplier panel: "[label] **Worth**", above a reply saying "Happy to give a $200 voucher."

A business asked for a *quote* is being asked for a "rough price" — a tradesperson needs to know whether
they are committing. And "Worth" asks Joe to type something when the sponsor already said "$200 voucher"
in words.

Smallest fix: one word — "ballpark price (no commitment)" — and label the sponsor box "What they are
giving (a $200 voucher)".

---

# The rest, by area

Everything here is a direct quote with the smallest fix. Grouped so you can hand one area to one person.

## Getting in and the landing page
- "**Who is doing what**" in the top bar — a question where a place-name belongs. → "Roles" or "My tasks".
- "**Start another**" glued to the end of Gran's 80th's row. → its own line under the list.
- "Jollimo **Hosted in Singapore**" under a list of events in Bath, Kenilworth and Shunyi, on the same
  site that charges S$. → "Prices in S$" or delete.
- No visible account and no sign-out anywhere, so Joe cannot tell whose account he is in.
- The create page's title is "**Day 1**". → "Start an event".
- "**Go back and type the address again, slowly.**" — blaming Joe for a missing email. → "Check the
  address and send it again. If it still doesn't arrive, the organiser may have a different one for you."
- The welcome button says "**Show me the event**" and then emails a link. → "Email me the link".

## The to-do list and the plan
- The first stamped job is titled "**Set up**" — two words where every other job is a sentence. → what
  its *Why* says: "Set up the hall and the stalls".
- "**Ops · By On the day**" under each job. → "Role: Ops · Do it by: on the day".
- "[button] **Not mine**" beside Done: refuse, delete or reassign? → "Not me — give it to someone else".
- A bare list of ten role names under every job with no label. → put "Who is doing this?" above it.
- An unlabelled button next to Save on every job and supplier row (icon-only). → give it a word.
- "You are on track. Three things this week, and **the first is set up**." → "Three things this week.
  Nothing is finished yet."
- After-event jobs still ask "**Days before the event**", where no sensible number exists. → "Days before
  or after the event" and allow a minus.
- "**38 done**", "**13 of 13 bought**", "2 of 2 have replied." → say what is being counted.

## Money (beyond findings 2, 3 and 12)
- "**Every line can change except the fee.**" → name it: "The Jollimo event fee line cannot be changed."
- "**Redo the sums** / Replaces every line Jollimo worked out." — after Joe has ticked everything off, he
  will not press it. → "(your ticks are kept)" and call it "Redo the quantities".
- "**Approve this budget**" with "Still to spend R17,110" and nothing marked as needing him. → "Check the
  numbers below — you can change them afterwards — then press Approve this budget."
- A loan paper: "Money so far" totals that a printed page cannot reconcile with the visible list.
- The report opens with "**Short A$2,845**" — a word Joe has to decode on the page where he decides
  whether the event worked.

## People, and the outward journeys
- "**Let them run it**" — a button that hands over the whole event, with no explanation. → one line:
  "Lets this person edit the whole event, not just their role."
- "**Ours to do / Someone else is doing it / Not needed**" under each role with no verb. → "Who is doing
  this role — pick one."
- "**Clear the box to put Jollimo's back**" — clearing sounds like emptying. → "Delete your words and
  Jollimo's come back."
- "**Email the others when I send this**" — guests, suppliers or committee? → "the other committee members".
- "Add and invite **sends the invitation straight away**" next to "Email is not connected yet … **not
  sent**" — Joe thinks 60 invitations went out.
- "Connect it in **the settings file**" — developer instruction in an organiser's page.
- "logged under **Messages**" — a place a committee member cannot find (it is not in their navbar).
- Guests page: "The Nguyen family **12 + 3**" with no unit, and a "Paid" button per row.
- "push the figure you agree on the money page yourself, **against the role it belongs to**" — no link, no
  way to know which row.
- A bring-and-braai's guest sees a **Tickets** page: "No tickets are on sale yet. Check back later." →
  "This event has no tickets — your invitation is all you need."

## The day and the calendar (beyond findings 10 and 11)
- "**Running order**" means the panel, the timetable, the legend entry and the eyebrow "Programme" on the
  same screen. → one name for the timetable.
- "**no calendar address yet**" followed by a warning about "**the old address**" — there is no old one
  yet, so Joe thinks he broke something.
- "Or just the day, once: **Google Outlook**" — two words where two buttons should be.
- "[+ open this] **3 date s already past**" — broken template, and three past meetings run together.
- "**Pick one**" as the heading of the icon-and-header page, and "Use the **adjust buttons above**" when
  no adjust buttons are visible.
- "12 lines of the running order, **and the day itself**" — a count with nothing behind it.
- Suppliers listed under "**Who is on what**", with "**9 to 3**" for opening hours.

---

# Claims I checked and threw out

So nobody spends a day fixing a non-problem.

- **"Reply link. http://localhost:3000/r/…"** — a development address, not Joe's. `appUrl()` reads
  `NEXT_PUBLIC_APP_URL`, which is `http://localhost:3000` in `.env.local` and the real domain on Vercel.
  On the live site the same line shows `https://jollimo.com/r/…`. *(Still worth showing it as one
  unbroken copyable line — the wrapping is real.)*
- **"The money page's tables are empty while the totals say thousands"** — my transcript tool was blind to
  form fields, so the budget lines (which live inside text boxes) vanished from it. The rows are there:
  `<input name="title" defaultValue={l.title}>` for every line. **Not a bug.**
- **"No box to type a ticket name or a price"** — same cause. The source has both, unconditionally:
  `<input name="name" placeholder="General Admission" required>` and `<input name="price" …>`. **Not a
  bug.**
- **"/login redirects to the events list with no message"** — local mode is always signed in as Joe, so
  `/login` bounces. Signed out, it is a real sign-in page. *(The missing account/sign-out indicator is
  still a finding, above.)*
- **"/billing is a 404"** — the page genuinely does not exist, but nothing in the interface links to it;
  the fee goes through Stripe Checkout. The real gap is that Joe has nowhere to see a receipt or change
  a card. Keep it as a gap, not a broken link.
- **"/admin's telemetry" ("3 in the room last tick")** — that is Jollimo's own operator dashboard, not a
  page a committee organiser visits. Worth cleaning up, but it is not Joe's journey.

# Keep this — do not touch it

- **"Stuck? Reply to any email from us and a person answers."** The most reassuring line in the app. Put
  it everywhere, including the 404 and the dead ends in finding 8.
- **"Budget is the plan. Agreed is what you have said yes to paying. Spent is what has left your
  pocket."** and **"Supplier. We buy from them. Sponsor. They give us something."** and **"Agenda
  before. Minutes after. Promises become steps."** — plain-English definitions, exactly what "seat",
  "path" and "the door" are missing.
- **"The budget is approved."**, "Live", "Today", "24 days to go" — short status lines Joe can act on.
- **"A link works once, so press again for a fresh one."** — answers the question before it is asked.
- The what-goes-wrong list: every line has a **Spare**, a **Plan B** and a **named person**.

---

# If you only do one week

1. **Plurals, typos and the S$$** (finding 5). Half a day, and it removes the loudest "unfinished" signal.
2. **Say which currency the event is in, once, at the top of the money page**, and take the fee out of
   the A$ columns (finding 3). This is the confusion my own change created.
3. **One plain sentence at the top of the money page** and move the other three figures behind *Why*
   (finding 2). This is the one that makes Joe distrust the whole app.
4. **Stop saying "seat" to the user** (finding 1). A copy change, no data change — the metaphor can stay
   in the code.
5. **Name the organiser and the event on the email-linked pages and sign the invitations**
   (finding 7). Otherwise invitations look like spam, which is worse than any wording on a settings page.

The two panels' date bug (finding 10) is worth an hour as well, because "Nothing on this date" over a
full timetable is the kind of thing that makes somebody stop trusting the calendar entirely.
