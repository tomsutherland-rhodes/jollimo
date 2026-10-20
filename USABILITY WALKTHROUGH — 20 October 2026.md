# Jollimo — first-time usability walkthrough

**20 October 2026 · Static and browser-harness review · Phone-first**

## Purpose and limits

The product owner reports that Jollimo is frustrating for Joe Public and needs substantial simplification. This is a walkthrough of the current application, not an assumption that its tests establish ease of use. I traced the documented first-time path through the current screens and ran a small subset of browser specs. I did **not** interview Joe, conduct a moderated usability test, or complete an independent visual inspection of every screen at phone width. Findings below are evidence-based hypotheses to validate with a real first-time planner.

## Scenario

Joe is arranging a three-day trip with a few friends. He has a phone, not a planning-tool mental model. He wants to make a plan, add a few things, see what they cost, share it with the group, and know what remains to do. He is not selling tickets or running a formal event.

## Walkthrough

### 1. First arrival

**What the product does:** A signed-out visitor lands on a long marketing page. It explains the product, shows a plan, lists four event types, and eventually offers a way to start. The signed-in home is a read-only calendar.

**Likely friction:** There are two front doors with different jobs: the marketing page for strangers and a calendar for returning users. A new user can see a lot of explanation before a clear next step. The marketing copy itself introduces many concepts—days, people, money, committees, guest links—before Joe knows what he needs to do.

**Simplification opportunity:** Make the first meaningful action unmistakable: **Plan something**. Keep the detailed product explanation and sample plan available, but do not make a new user read a product essay before starting.

### 2. Start an event

**What the product asks:** Who it is for; event type; name; first and sometimes last date; approximate headcount; whether to start with an example; and, for some events, ticketing and fee choices. The page says “Day 1,” “What is it?” and “Five things,” but the selected event type may reveal additional questions.

**Likely friction:** “For us” versus “For other people” is a product-model decision with consequences, not ordinary event setup. The type list mixes different mental categories (Travel, Party, BBQ, Hosting). Advanced ticket choices—seating and passing on a 5% fee—appear in the same creation flow as the name and dates. “Last day” is also a new decision even when the suggested default would be enough.

**Simplification opportunity:** Ask only what is needed to create a useful first draft: **What are you planning? When?** Use sensible defaults and let the plan type be inferred or changed later. Put ticketing, fee handling, and “for other people” setup behind an explicit “More options” path. Test whether an example plan or an empty plan helps Joe more; the interface should make the choice plain and reversible.

### 3. First view of the event

**What the product offers:** Event tabs are assembled from the selected type. Travel includes Overview, Plan, Budget, Packing, and People; party adds Guests; other types vary. The event page itself provides an overview, while the main working surface is Plan.

**Likely friction:** There is no single “next thing to do” flow. Joe has to infer which tab to use and what the sequence is. Labels such as Overview, Plan, Budget, Packing, People, Guests may be individually familiar but collectively leave him to design his own workflow. The product has useful facts in several places, but it does not clearly tell a novice where to begin.

**Simplification opportunity:** Give Joe one default route with a visible short checklist—**Add a few plans → Add people → Check the cost → Share**—and keep the specialist pages available without making all of them equally prominent. Clearly mark optional steps.

### 4. Build the plan

**What the product asks:** The Plan page describes blocks, a tray, days, Anytime/Morning/Afternoon/Evening rows, dragging, people on blocks, ownership, costs, and an itinerary. A new item can be created on a day and then edited; each block exposes separate controls for price, time, owner, details, kind, payment basis, moving, and who is included. Day details are in a disclosure.

**Likely friction (highest confidence):** The task is simple—write down what happens—but the interface exposes a planning-board vocabulary and many independent controls. Empty states such as “Nothing yet” and the Tray’s “Nothing here is counted” require interpretation. A blank block starts with a “What it is” disclosure; people, time, price, scope, and owner all have their own controls. The Plan hero’s computed per-person range and its explanation compete with the editing task. A novice can reasonably ask: *Where do I type the activity? Is the tray part of my plan? Do I need to set a time? Who is “owner”? What does “each” mean?*

**Simplification opportunity:** Start with a plain day-by-day list. Each day should offer one obvious **Add a plan** field that asks only for a name. Show the activity as a readable sentence/card; reveal time, cost, attendees, and person responsible only when Joe chooses to add them. Do not show empty time-of-day buckets or an idea tray until they are useful. Keep drag-and-drop as an optional shortcut, not the primary explanation.

### 5. Add people and decide who is doing what

**What the product separates:** People on the event (the roster, which determines who shares costs), Guests (invitees on applicable event types), who is included in each activity, and who is looking after it (one owner). These are different concepts in the data model.

**Likely friction:** The distinctions may be correct for the engine but are not obvious to a first-time organiser. “People,” “Guests,” “Who’s in,” “looking after it,” and a participant-specific “press” link are separate models and screens. Joe may not understand why invited guests are not the same as people sharing costs, or why he must set participants per activity.

**Simplification opportunity:** Use plain language and defer distinctions until the event needs them. Start with one simple people list. Ask “Who is this for?” on an activity only when it is not for everyone. Present responsibility as “Who will handle this?” If invited guests differ from the people paying, explain the distinction at the point Joe adds the first guest, not in advance.

### 6. Understand the money

**What the product offers:** A separate Budget tab, event-specific budget inputs, per-person or shared cost basis, participant-specific costs, and a headline range when people owe different amounts.

**Likely friction:** The same amount can be entered from a block card or on Budget; “each” versus “once between you” is a consequential choice. Money may depend on which people are included, whether they have answered, and what the roster contains. The result can be accurate yet still feel like a surprise if Joe does not understand which people a cost divides among.

**Simplification opportunity:** For every cost, state the default in ordinary words (“Split this between everyone”) and show the consequence beside the input (“about ¥X each”). Make “only some people” an explicit override. Avoid duplicating edit paths unless both behave identically and the interface explains that they change the same figure.

### 7. Share and invite

**What the product offers:** The People page manages collaborators and roster information; applicable event types have a Guests page for RSVP invitations. Some people get a sign-in invitation; guests receive a restricted RSVP link. Delivery depends on configured mail.

**Likely friction:** Sharing is split across People and Guests, and the links have different permissions and purposes. The invitation model can be opaque: collaborators can edit the event; guests can only answer; participant links can answer for an individual. A mail button that is disabled or not configured turns a core “share the plan” task into an operational dead end.

**Simplification opportunity:** Provide one clear **Share** action that first asks what the recipient should be able to do: **Help plan**, **RSVP**, or **Read the plan**. Tell Joe plainly whether Jollimo can send it now or whether he needs to copy a link. Ensure the send result is unmistakable.

## Findings, ranked

| Priority | Finding | Evidence in current flow | Direction |
|---|---|---|---|
| P0 | The planning surface asks Joe to understand too many concepts while adding one activity. | Plan has a tray, four time rows, drag/drop, per-block edit disclosures and separate controls for price, time, owner, attendees and movement. | Replace the default with a simple day list and minimal add; progressive-disclose the rest. |
| P0 | First-time users must choose between several product models and destinations before they have made a plan. | Event start asks audience/type/date/headcount/template, sometimes ticket configuration; subsequent tasks are spread over several tabs. | Reduce initial decisions; give one guided “next step” path and defer advanced setup. |
| P1 | “People,” “Guests,” attendees, cost-sharing participants and task owners are distinct but easy to conflate. | Separate roster and guest screens, plus per-block inclusion and owner controls. | Explain distinctions only where needed, using “Who is this for?” and “Who will handle it?” |
| P1 | Money is correct-looking but the model is not self-evident. | Per-person/once basis and scoped participants affect totals; the budget and plan both expose money. | Explain default split and resulting amount at the cost entry point. |
| P1 | Sharing is not a single obvious outcome. | Collaborators and RSVP guests use separate routes and different link permissions. | Create one Share entry with explicit recipient intent and delivery status. |
| P2 | Product explanation is long relative to the first action. | The signed-out welcome page contains multiple explanatory sections before/around start. | Keep the sample and details, but prioritize a clear first action and a short promise. |

## A simpler first-use target

Joe should be able to do this without understanding the internal model:

1. **Start:** “What are you planning?” and “When is it?”
2. **Make the plan:** see the right days; tap **Add a plan**; type “Train to the airport.”
3. **Add people:** name the people coming, with a clear default that shared costs are split between them.
4. **Add a cost if known:** enter the total; see the split immediately; adjust who shares it only if needed.
5. **Share:** pick “Help plan” or “RSVP,” then send or copy the appropriate link.

Everything else—event types, time slots, notes, responsibility, scopes, ticketing, packing, break-even and export—can remain available, but should not be a prerequisite for those five steps.

## What would validate this

Run a moderated, phone-only task with Joe (or a genuinely first-time equivalent). Give him a realistic scenario; do not explain the product or point to controls. Observe where he hesitates, backtracks, asks what a word means, or makes a wrong assumption. Record time-to-first-activity, time-to-share, help requests, misinterpretations, and completion. Ask him to explain in his own words who pays a cost and what a guest link allows. Do not call the simplification successful until the walk is repeated after changes.

## Verification performed

- Read current `PRODUCT.md`, `REVIEW.md`, `FIDELITY — the code as it stands (15 October 2026).md`, and `JOE — the audit, and the build to ship (17 October 2026).md`.
- Inspected current welcome, create, event tabs, plan, block controls, guest, and invitation flows in source.
- Ran the seven relevant welcome/landing browser specs: **7 passed**. These confirm current assertions, not usability.
- Confirmed the repo at `1aa71ea` and left the two untracked handover files untouched.

## Follow-up change — first slice

After this walkthrough, the Plan screen was simplified at the first-use point: a new day now shows one quiet empty-state message and a prominent **＋ Add a plan** action, rather than four empty time-of-day boxes and a vague “Add a thing” button. Empty periods are hidden on days that have items; untimed items remain visible in a plain list until someone assigns a time. Timing and movement still work through their existing controls.

Regression coverage: **18 board-render tests passed**, **4 targeted browser tests passed** (including the empty-day state and a phone-plan interaction), **ESLint passed** on changed TypeScript/test files, and **`tsc --noEmit` passed**. This is a first usability slice, not a claim that the broader first-time flow is now intuitive. The create flow, next-step guidance, people/guest mental model, money explanations, and unified sharing remain open priorities.

## Follow-up change — second slice

The create page now leads with **“What are you planning?”**, the plan type, name, and start date. Its short promise says the rest can be added later. “More options” holds the audience choice, headcount, sample-plan toggle, optional end date, ticket choices, and second-event pricing. The end-date control appears only when advanced options are open and the selected type spans multiple days. The welcome-page explanation was shortened to match this simpler path.

Regression coverage: **13 targeted browser tests passed**, including create defaults, advanced options, sample plans, spans/non-spans and the mobile welcome page; **ESLint and `tsc --noEmit` passed**. Remaining priorities: a clear first next-step inside a new event; simplification of the people/guest and money models; a coherent share entry; and moderated testing with a first-time planner.
