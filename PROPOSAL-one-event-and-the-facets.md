# One Event, and the facets

A proposal. Nothing here is built yet; nothing in the app has changed for it. It exists so the
shape can be argued with before it is code.

Written after measuring the knowledge base rather than guessing at it. The numbers are below and
they are the whole argument.

---

## 1. What this decides

Today an event IS a kind. `events.type` is one of seventeen, it is chosen when the event is made,
and everything Jollimo knows is looked up by it. The ask is to delete the categories so that one
thing remains — **Event** — and this proposes what replaces the lookup.

The trap is that "one kind" can mean two very different things, and one of them is not survivable:

| | What it means | What it costs |
|---|---|---|
| The shared core | every event gets the 43 jobs and the base plan all seventeen kinds share | deletes 121 jobs, 91 budget lines, 56 what-goes-wrong entries and 100 running-order lines |
| Everything | every event gets all 941 job slots | 941 lines of noise on a birthday |

Neither is wanted. So the specificity has to **move**, and the thing it moves into is a facet.

---

## 2. What the knowledge base actually is

Measured across all seventeen kinds, by facet:

| | Distinct | Used by **one** kind | Slots across 17 kinds |
|---|---|---|---|
| Jobs | 182 | 121 (66%) | 941 |
| Budget lines | 108 | 91 (84%) | 183 |
| Shopping rules | 47 | 32 (68%) | 216 |
| What-goes-wrong | 69 | 56 (81%) | 217 |
| Running-order lines | 114 | 100 (88%) | 248 |

Two facts sit side by side and both matter.

**941 job slots come from 182 jobs, and 43 of them are in every single kind.** The seventeen kinds
are overwhelmingly the same plan with a different fifteen lines bolted on. As a taxonomy it is a
poor fit: an average job appears in five kinds.

**But most of the specific knowledge is specific.** 121 jobs, 91 budget lines, 56 wrong entries and
100 running-order lines are each used by exactly one kind. That is the part the handover calls
"worth the most", and a scheme that throws it away is not a simplification, it is an amputation.

The third fact is the one that shapes the design. Listing the 121 unique jobs by kind and reading
them together, they **repeat by theme across kinds**:

```
Birthday      Order the cake · Cake, candles, lighter, knife, and a plate ready
Anniversary   Choose the menu and the cake · The toast
Baby shower   Plan the games · The gift opening · Send the thank-you notes
Wedding       Book the photographer and the music · The bag
Reunion       Ask for old photos · Name tags · Find everyone

Competition   Open entries · Make the draw and the heat sheet · Find the judges
Fun run       Open registration · Recruit marshals · Decide the route · Publish the results

Market        Set the stall prices · Draw the stall layout · Send stallholder information pack
Festival      Recruit stallholders and acts · Order the infrastructure
Open day      Recruit hosts for each location · Print the map and the signage

Show          Make the rehearsal schedule · Tech run, then dress rehearsal · Brief front of house
Conference    Confirm the speakers and what they need · Test the room and the technology
Corporate     Confirm the speakers and the AV run sheet · Tech run and table check
```

**Cake and vows and gifts are one theme. Entries and heats and marshals are one theme. Stalls and
plots and pitches are one theme.** The kinds are named for the occasion; the knowledge is organised
by what the day contains. That gap is the opportunity.

---

## 3. The model

**The event has no kind.** Not in the database as an identity, not in the interface, not on the
create form. It is an Event: a name, a date, a number, and — new — **a set of facets**.

A facet is a small, named body of knowledge that switches on. Formally it is a partial event
knowledge:

```ts
export interface Facet {
  key: string;
  name: string;             // "Cooking outside"
  asks: string;             // "Is anybody cooking over fire?"
  why: string;              // one line: what turning it on actually does
  tier: "condition" | "programme";
  words?: Partial<GatheringWords>;   // a wedding facet still says guests
  palette?: string;                  // a facet may propose a look, the event decides
  icon?: string;
  extraSeats?: SeatKey[];            // the fundraiser facet adds sponsorship
  wantsTarget?: boolean;             // the money target appears for raising money
  steps?: StepTemplate[];
  budget?: BudgetTemplate[];
  quantities?: QuantityRule[];
  wrong?: WrongTemplate[];
  sections?: OrderSection[];         // the parts of the day it adds
  runningOrder?: RunningOrderTemplate[];
}
```

and the knowledge for an event is one base plus every facet that is switched on:

```ts
knowledgeFor(facets: string[]): EventTypeKnowledge    // was knowledgeFor(type: EventTypeKey)
```

**Two tiers, because the two kinds of knowledge are asked for differently.**

**Tier 1 — the conditions.** Six, and all six already exist as named step families in `base.ts`,
which is the strongest evidence that this is the shape the knowledge already wanted:

`Outdoors` · `Power` · `Alcohol` · `Children` · `First aid` · `Tickets`

These are yes/no questions with consequences for the *arithmetic* as much as the job list. Note
that `TICKETED_STEPS` is already documented as "a decision a committee makes rather than a property
of the event" — that sentence is this proposal, written a year early.

**Tier 2 — what the day contains.** Seven, composed from the unique jobs above:

| Facet | Absorbs | Asks |
|---|---|---|
| A person at the centre | birthday, anniversary, baby shower, wedding, reunion | Is there someone the day is for — a cake, a toast, a gift, a vow? |
| Cooking outside | braai | Is anybody cooking over fire? |
| Raising money | fundraiser, gala, fun run | Is money being raised, from sponsors or a collection? |
| A field of play and a result | competition, fun run | Is there a contest with entries, rules and a result? |
| Something arranged for an audience | show, conference, corporate, gala | Is there a programme people watch — a stage, speakers, an awards run? |
| A meal served at a table | wedding, anniversary, corporate, gala | Are people being fed at a table, seated and served? |
| A site with things on it | market, festival, open day | Is there a site with stalls, pitches, hosts or exhibits? |
| People are staying over | retreat, reunion | Is anybody staying the night? |

That is eight, and with the six conditions it is **fourteen**. I said "twelve or so" before
measuring; the data says thirteen or fourteen and I would rather name fourteen than force twelve by
welding together two things that have nothing to do with each other.

**And there is one more question hiding in the base, which is the most important one.** Read the
base plan — ice, cups, serviettes, a door list, a float, a first-aid tent — and it is plainly *a
venue with three hundred strangers in it*. That is why it read wrong on a trip; the trip knowledge
said so in as many words. So the base is not neutral today. It has to be rewritten to be **a
gathering of people you know**, and the venue-with-a-crowd material becomes a fifteenth facet —
**Anyone can come** — carrying the door, the list, the float, the signage and the three hundred
cups. Until that is done, "one Event" means "one kind: a school fair", which is the opposite of the
ask.

So: **six conditions and eight or nine programme facets.**

---

## 4. The merge, and the bug it fixes

`knowledgeFor` dedupes jobs by title and **concatenates everything else**. That is a live bug today,
and facets would make it constant. From a seeded copy:

```
The Plankie Braai            Ice (kg)        117 + 58.5     -> 175.5 kg, two lines
English Department PD Day    Water (litres)  54 + 54        -> 108 litres, two lines
```

The base says ice `perHead 1, hot 1.6`; the braai says `perHead 0.5, hot 1.6, spare`. Both are
stamped. A merge that runs every time an event is made, and again whenever a facet is switched on,
needs one rule per facet, and they are not all the same rule:

| Facet of knowledge | Rule | Why |
|---|---|---|
| Jobs | first title wins, then dedupe | as today; a kind's own words beat the generic version |
| Shopping rules | **the facet's replaces the base's for the same item and unit** | summing is how you order 175 kg of ice |
| Budget lines | the facet's replaces the base's for the same direction and title | two lines for the venue is a wrong total |
| What-goes-wrong | union by problem | two worries are two worries |
| Running order | union by `phase: what`; a facet's line with the same `what` **replaces** the base's | so a facet can re-time "Doors open" rather than add a second one |
| Sections | union by key; the base's three remain the default | the committee's parts of the day |

The shopping rule is not a detail. It is the difference between a list and a wrong order.

---

## 5. The interview

The create form today: name, kind, date, how many, currency, and a target for the kinds that want
one. After: name, date, how many, currency — and then, **all optional and all off by default**:

```
Is any of it outdoors?                    [ ]
Are you feeding people at a table?        [ ]
Is there alcohol?                         [ ]
Are children coming?                      [ ]
Is anybody staying the night?             [ ]
Are you selling tickets?                  [ ]  (already asked)
```

and a second page, or the to-do page later:

```
What is your day made of?     A person at the centre · Cooking outside ·
                              Raising money · A field of play · Something for an audience ·
                              A site with things on it
```

**The default — nothing ticked — must be a perfectly good event.** That is the promise of "one
Event": a dinner for twelve is a name, a date and a number, and the plan that comes with it is a
plan for a dinner, not for a fair. Every facet after that is the organiser saying "more like *this*
than like that".

That is more work at creation than one click on a tile. It buys two things a kind never could:
**every question has a visible consequence**, and **facets compose**. A fundraiser that is outdoors,
cooking over fire, with children about, is impossible to say today and is three ticks tomorrow.

---

## 6. The drift test

The risk is obvious and I am the one who named it: that fourteen facets are seventeen kinds with new
names.

**A facet is legitimate only if switching on two at once produces a sensible plan.** Outdoors and
cooking outside compose. Raising money and a field of play compose — that is a charity run. A stage
and a meal at a table compose — that is a gala. **If two facets can never sensibly co-occur, they
are a kind and must be merged.** That test is the whole safeguard, and it is checkable: for every
pair, either there is a real event that is both, or one of them is wrong.

The hard cases, named now rather than discovered later:

- **"The bag"** (wedding) — a day-bag of pins and plasters and spare everything. Belongs to *a person
  at the centre*, or to nothing.
- **"Find everyone"** (reunion) — the only job in the corpus about not knowing where people are. No
  facet owns it; either *a person at the centre* takes it or it goes.
- **"Ask for old photos"** (reunion) — same shape.
- **"The toast"** and **"The vows"** — one facet or two? If the answer is two, "a ceremony" is a
  kind wearing a facet's clothes.
- **"Count the fires and the braai space"** — *cooking outside* is a one-kind facet with six jobs. It
  passes the pair test (an outdoor fundraiser braais) but only just.

---

## 7. What else changes

**The words.** Seventeen rows become one — `guests` — with an optional override on the event, and a
facet may carry the word (a wedding facet says guests, a conference facet says delegates). The
resolution: the most specific switched-on facet's word, else the override, else the default.

**The look.** One default palette and icon; a facet may propose one; the event's own look page
already overrides it.

**The start time.** One base default. It is already a field on the event, so a facet does not need
to carry one; where a facet implies an evening it can propose it and the organiser decides.

**The landing page.** Eighteen tiles and thirteen emoji become one **Start**. This is the clearest
loss in the whole proposal: the tiles are the one place a stranger recognises themselves. The
compensation is that the create form's questions are the new recognition, and they are honest
questions rather than labels.

**The catalogue.** `catalogue()` currently returns "this kind's jobs" and "every other job". With no
kind it is one list — 182 jobs, take what you want — and the facets are what *curate* it.

**`jobs:census`** loses its per-kind table and keeps the corpus count.

---

## 8. Migration

**Additive and safe**, which is the good news.

1. `events.facets jsonb` — migration 0032. Nullable, written only when set, so nothing that exists
   is touched and an event that was never asked the questions never mentions the column. This is the
   project's own deploy-safety rule and it applies unchanged.
2. `events.type` **stops being read.** It stays on the database, unread. That also retires the
   `EVENT_TYPES[event.type].name` lookup that would 500 on a type the code no longer knows.
3. A compatibility map, `facetsForLegacyType(type)`, so an event made before this can still be
   rebuilt from knowledge: `braai → [outdoors, cooking-outside]`, `show → [audience, tickets]`,
   `market → [site, anyone-can-come]`, and so on. Fourteen lines, and they are the proposal written
   as data.
4. **No event is re-stamped.** Knowledge is applied at creation and never read back to display an
   event, so every existing event keeps exactly the plan it has.

---

## 9. The work, and what it costs

The code is the easy part. The cost is editorial and it should be said plainly: **roughly 370 items
that belong to exactly one kind have to be re-attributed by hand across fourteen facets**, and about
forty of them will resist. Some will be dropped. That is the price of the scheme and there is no
mechanical way to avoid it, because the whole finding is that the kinds' names do not predict where
their knowledge belongs.

| Step | Size |
|---|---|
| `Facet` type, `knowledgeFor(facets)`, the five merge rules, and the bug fix | a day |
| Split `events.ts` (951 lines) into a base and fourteen facets | two to three days, mostly reading |
| Rewrite the base as a gathering of people you know, and give the venue-crowd material to *anyone can come* | half a day |
| The create form and its questions | half a day |
| Words, look, icon resolution | half a day |
| `facetsForLegacyType`, migration 0032, `migrate:check` | half a day |
| Then: nothing is a category anywhere — grep `EventTypeKey` to zero | a day, and the compiler finds it all |

Roughly a week. The compiler is the ally it was when travel came out: delete the type, read the
errors, and every use site is named.

---

## 10. What is lost, said out loud

- **The per-kind identity copy** — seventeen blurbs, examples and emoji. It survives only as facet
  descriptions.
- **The landing page's tiles.** One button where there were eighteen.
- **A single click at creation.** Fourteen possible questions instead of one choice.
- **Some knowledge.** The forty-odd items that fit no facet go, and "the app knows something about
  *my* kind of event" becomes "the app knows something about *this* kind of day".

---

## 11. Open questions

1. **Does the door belong to the base or to a facet?** This is the same question as "is fourteen the
   right number", and it decides whether a small dinner party is stamped with a float and a list.
2. **Are the conditions asked at creation or later?** Asked at creation they shape the first plan;
   asked later they are a correction. Creation is better and it lengthens the form.
3. **Is a facet's word allowed to override the event's?** A wedding facet says guests; if the
   organiser has typed "travellers" by hand, who wins. The override should, and then the facet is
   only a default.
4. **Can a facet be switched off after the fact?** Jobs already stamped and probably worked on
   cannot be un-stamped. Either switching off only stops new knowledge arriving, or it drops the
   facet's jobs reversibly the way turning ticketing off drops the ticket jobs — which is the
   precedent, and it is already built.
