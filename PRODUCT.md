# What Jollimo is

A **planning engine**. Not a document, not a presentation, not a product you sign up for and admire.
You open it and you work: arrange the days, decide who is in on what, know what it costs, hand out the
parts.

**The engine is the plan itself** — the days and the blocks on them, who each thing is for, who is
looking after it, when it is, and the money that follows. Everything else in this app is a **product of
the engine**: the Overview, the budget page, the itinerary, the packing list, the print styles, the
front page. A product of the engine is something the plan is *read through*. They matter and they must
be right — and they are downstream. **None of them may ever drive a decision about the engine.**

Written down because it is the tie-breaker for every decision below it, and because it has already
been lost once — this file exists so the next person (or the next session) does not have to rediscover
it from the code.

## Three rules

**1. Engine first, products follow.** the planning surface is the product. When something has to give,
it is a reading surface that waits — the Overview, the printed itinerary, the front page. A plan nobody
can arrange is not improved by a beautiful page describing it.

Corollary, and it has already cost us once: **ceremony that gates the engine's output is a bug.** The
engine produces; it does not wait for permission. the plan-agreement gate was removed for exactly this
reason — the itinerary is a product of the plan, and a product that refuses to exist until five other
people press something is the tail wagging the dog.

**2. Easy to start, hard core to use.** These are not in tension; they belong to different phases, and
both are requirements.

- *Easy to start:* three fields, one tap, and no account for the people you are arranging for. The
  first five minutes decide whether a real person ever sees the second five. What a new event opens
  with is **the days its dates ask for and nothing in them** — a weekend is a weekend before it is
  anything else, and a template is a good answer to "show me what this could be" and a bad one to "I
  know what mine is", because the first job would be deleting somebody else's plan. The filled-in
  example is one tick away for anybody who wants to be shown one.
- *Hard core to use:* fast, dense, exact, forgiving. The money is per person down to the cent and it
  is asserted, not hoped for. Depth where the work is — not friction everywhere, and never a form where
  a press would do.

The failure mode to watch for is "hard core" collapsing into **more forms**, and "easy" collapsing into
**less truth**. Neither is allowed.

**3. Output comes last.** The itinerary, the print styles, the packing list and the budget page are
what the tool *produces*. They must be correct and readable, and they must never be the reason the
working surface is unfinished.

## Two audiences, and it is the first question

Every event is either **for us** — me and the people coming, planning it together — or **for other
people**, who are being arranged for and who may never open this app at all. The way in asks this
before anything else because it decides who may press, whose money the figures are, and what gate the
output waits on.

Not a third state: whether the organiser is *on* the trip is a fact about the roster, not a mode.

## What that means in practice

- A change to the working surface beats a change to a reading surface, every time, when they compete.
- The tool works on the device real people hold. A planning surface that only works on a laptop is a
  planning surface for people who plan on laptops.
- Every action has a way back. A tool that punishes a misfire is a tool people use timidly.
- **Home is the calendar, and it only reads.** Every event on its own dates, every block on the day it
  falls on, and the two gaps across all of them — nobody looking after it, nobody has said whether
  they are in. It is a product of the engine like the itinerary and the budget page, and every row on
  it is a link to the plan: a cockpit you can fly the aeroplane from is not a cockpit, it is a second
  set of controls. The engine's surface still comes first; this is what the engine's surface looks
  like when somebody has more than one thing on.
- **The front door is for the person who has not decided yet, and it is not the app.** `/` is the
  landing page to a visitor with no session and the calendar to anybody signed in: a rewrite, so the
  address does not change and home stays where the bullet above puts it. The landing is a reading
  surface like the itinerary, and it may show a real plan because the engine computed it — never a
  picture of one.
- **A reading surface may set the numbers it judges against.** The budget page owns its target, its
  flight estimate and its daily buffer, and it has a form because of it: those are inputs to a verdict,
  not changes to the plan, and a target nobody can set is a verdict that can never fire. What it may NOT
  do is change a cost, a day or a block — that is the plan's, and that is where rule 1 draws the line.
  Written down because the code has done this since 9 October and this document, until now, said the
  opposite without noticing.
- Plain words, exact numbers. "Who's in", "looking after it", "each" — and a figure that is right.

## The order work is done in

**Finish the engine's own surface before widening it.** Breadth on top of a tool that is not solid is
how a planning tool becomes a pile of features. So, in order:

1. **No ceremony gating the output.** the plan-agreement engine is being removed: the engine produces;
   it does not wait for permission.
2. **Undo.** An engine you cannot undo is one people use timidly — see above. This comes before any new
   event type, because it is a property of the surface every type will sit on.
3. **A second event type: a party.** A day, blocks, costs and owners it already has; what it adds is
   **guests** — a list of who is invited, which is a different list from who the money divides between,
   and the one thing travel never asked for.
4. **Then a wedding**: the same plus suppliers, deposits and payment dates.

   Out of that order, and worth recording because it argues with it: **hosting** — a friend coming to
   stay for a week — was asked for after the third type. It is the fourth test of the same claim, and
   it needed one thing the engine did not have (a type saying how long its own kind of event usually
   runs) and gave one page a second meaning (the packing list as the house, and as what to tell the
   guest to bring). Its money is the engine's, divided between two, and the pack's own words are what
   say the total is the host's bill — a sentence standing in for a "who pays" that the engine
   deliberately does not model.

A module is a **lens on the engine, never a second model** — pages, words, a seed, and which of the
engine's parts it shows. If a new type needs its own money or its own answers, the abstraction is wrong
and we want to find that out on the second type rather than the fifth.
- No accounts for participants, no enterprise ceremony, no dashboards about the planning rather than
  the plan.

## Deliberately not

Not a marketplace, not a booking engine, not a social network, not a replacement for the group chat
the trip already lives in. It arranges a thing and hands out the parts; the talking happens elsewhere.
