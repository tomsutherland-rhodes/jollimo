# The Canon Atlas

**A voyage of discovery through six literary solar systems.**

Status: design draft · 10 December 2026  
Not a build contract yet. This document is for pressure-testing the idea.

Revision, 10 December: the model changed from one planet per work to **authors as planets, works as moons**. Sections 4, 8 and 12 were rewritten for it.

Revision 2, 10 December: the structural decisions are now fixed. There are **six stars** — the five canons plus **World** — and the reading gates, moon model, discovery rules, thread hierarchy and interface rules are settled. Where older text in this draft disagrees with sections 4a–4d, 5–12 and the decision log at the end, the newer sections win.

Revision 3, 10 December: the England slice is built. “Ozymandias” is the first gateway, the attention counter is live, and `/atlas`, `/atlas-gateway` and `/atlas-england` are deployed.

---

## 1. The idea in one sentence

The reader is a space traveler moving between six literary solar systems; a system only becomes visible after the reader has read its gateway work to a fixed threshold, and an author’s moon only enters view after the reader has meaningfully read part of that work.

---

## 2. The fiction

```text
The shelf is the departure lounge.
The book is the destination.
The margin is the ship's log.
```

The reader is not browsing a catalogue. They are making a voyage.

The six stars are always visible from the galaxy. What lies inside each system is not.

A star is not a destination until the reader has read their way into its system.

---

## 3. Design principles

1. **Reading is the only key.** No purchases, points, streak gates or time locks.
2. **The map is a record, not a checklist.** It shows what has been read, not what has been completed.
3. **Do not hide the library.** The shelf can list every work. The Atlas hides the *map*, not the books.
4. **Two revelations, not one.** Clearing a system reveals the system; meaningfully reading part of a work reveals its moon.
5. **The gateway is an invitation, not a toll.** Each gateway is a first text, not a fee.
6. **No fake travel.** Movement is navigation, not a waiting mechanic.
7. **The ship is the reader, not a mascot.** No humanoid avatar. No combat. No economy.
8. **Keep the personal layer intimate.** The class layer is a set of threads, not a second map.
9. **No “discovered” language in the reader-facing copy.** Use *enters view*, *first light*, *visited*, *heard*.
10. **No scores, rankings or completion percentages.** Progress is language, light and phase.
11. **The fiction must never obscure the reading.** A reader who ignores the Atlas loses nothing.
12. **“Unit” is a code word.** The reader sees chapter, act, scene, section, poem or letter.

---

## 4. The six sols

Working names and visual identities — not flags:

| Canon | Working name | Palette direction | Character |
|---|---|---|---|
| England | The English Sol | brass, ink, cold gold | old light, close orbits |
| USA | The American Sol | blue-white, steel, pale fire | wide, restless, bright |
| Africa | The African Sol | copper, ochre, deep green | dense, warm, grounded |
| Australia | The Australian Sol | eucalyptus, salt, teal | dry light, long horizons |
| India | The Indian Sol | saffron, indigo, warm dusk | layered, cyclical, luminous |
| World | The World Sol | neutral white, ash, pale silver | unmapped traditions, held with care |

These are reading traditions, not nation-states. The interface should say so somewhere quiet and clear.

A writer may belong to more than one tradition. For the Atlas, however, every author has **one national box**, and every work orbits its author.

Africa, Australia and India have no catalogue authors today. Their stars are **dormant**: visible, no signal, no course. That is expected: the catalogue is a week old and the systems fill in as texts are added. A dormant star is a signal, not a failure.

---

## 4a. The author planet

```text
sol        a reading tradition
planet     an author
moon       a work
unit       a reading division inside a work — code only
ring       many works by one author
light      a note on a work
thread     a reader-made link between two works
```

### The rule

- An author is a planet.
- A work is a moon.
- A moon enters view when its **first unit** is meaningfully read.
- Further units light the moon’s phase.
- A planet enters view with its first moon.
- Nothing else is drawn.

### Meaningful reading

A unit is meaningfully read at:

```text
60% of its required reading time
and never less than 45 seconds of sustained reading
```

A moon is not revealed by opening a page, scrolling to the end or clicking the title.

The reader never sees the word “unit”. The interface says chapter, act, scene, section, poem, letter, part, prologue or epilogue. The kind is inferred from the unit title and curated when ambiguous.

### Moon size

Moon size is **length**, not merit.

```text
< 500 words          tiny
500 – 2,000          small
2,000 – 10,000       medium
10,000 – 50,000      large
50,000+              very large
```

Use a compressed scale: cube root or logarithmic. The moon is calculated from the whole work across all units. Reading progress never resizes it. Tiny moons get an interaction radius of at least 18px even when drawn at 5px.

### Moon phase

A moon’s phase shows the **proportion of its words read**.

Not units. A 10,000-word chapter lights more than a 20-word poem.

No percentage is printed. The phase belongs to the reader’s own view.

### Moon forms

Six silhouettes, never colour alone:

```text
poem        pearl
play        faceted
novel       banded
story       oval
letters     ringed
collection  clustered
```

Size is length. Shape is form. Surface carries genre or lens.

### Rings

An author with **more than 12 works** gets a ring instead of individual moons. Each discovered work is a light on that ring; undiscovered works have no point and no empty seat.

Twelve or fewer works orbit as individual moons.

The threshold is based on the author’s total catalogue works, so the representation never changes as the reader discovers more.

### Author planets

Every author planet uses the same capped scale: size may reflect the **number of works**, but it is never a measure of importance. The cap stops Dickinson’s 449 works from swallowing her system.

An author planet sits on the age ring of the author’s **earliest work in the catalogue**. Moons are ordered by their own first public dates.

### Single-work authors

36 of 64 authors in the catalogue today have exactly one work. They are a planet with one moon, drawn small and quiet.

### No empty slots

Undiscovered works do not exist visually. A planet never shows a count of unread moons, a dim placeholder or an empty seat. “12 moons, 1 lit” is a score, and the Atlas does not give scores.

### Notes

A note is a light on the moon it belongs to. Notes are never moons.

### Authors with no single writer

Works with no named author orbit an **Anonymous** planet inside the work’s box. A future anonymous work from another tradition gets its own Anonymous planet in that box; there is no global Anonymous state.

A work with two or more named authors orbits the **primary author** chosen by the catalogue and carries a thread to each collaborator. One moon, one discovery, one reading state.

### Undated works

A work with no verified first public date still exists on the shelf and in the reader. In the Atlas it sits on an **undated ring** around its author; it is never assigned a false century.

## 4b. The national box

A national box is the author's **curatorial home** in the Atlas.

It is not a passport. It is not a claim about the person. It is the tradition in which this author is being read, taught and orbited in Jollimo.

Every author gets exactly one box:

```text
NATIONAL BOX
ENGLAND
a reading tradition, not a passport
```

The box determines:

- which solar system the planet orbits;
- which age ring it occupies;
- which gateway work can open that system.

### One author, one decision

The box belongs to the author, not to each work. Kipling is placed once, and *Kim* and his poems carry the same box.

This is the main saving of the author model: about one placement per author, not one per work.

### One home, many traditions

An author can carry secondary traditions without getting a second planet.

```text
primary box       England
secondary boxes   India
```

The author exists once. Each work is discovered once and counted once. In a secondary tradition the planet appears as a **visiting light**, never as a second planet.

A secondary tradition does not need its own star. It is a label for the cross-link; if that tradition later gets a curated star, the visiting light becomes a proper destination.

Examples:

| Author | Primary box | Secondary |
|---|---|---|
| Rudyard Kipling | England | India |
| Phillis Wheatley | USA | Africa |
| Rabindranath Tagore | India | England |

These placements are arguments, not facts. The planet view should carry a curator's note explaining why this box was chosen and what the secondary traditions are.

### Authors from other traditions

Authors in the catalogue with no home among the five canons go to **World**:

```text
Ireland     Yeats, Joyce, Wilde, Swift, Bram Stoker
Scotland    Burns, Stevenson, Arthur Conan Doyle
Canada      John McCrae
Norway      Henrik Ibsen
```

World is a sixth ordinary star, neutral in colour. It is a real box, not a holding pen. Its authors get planets, moons, a gateway and age rings exactly like the other systems.

There is no `unboxed` state. The build fails if an author has no box.

### Current catalogue balance

The box audit on 10 December:

| Box | Authors | Works |
|---|---:|---:|
| USA | 19 | 484 |
| England | 34 | 74 |
| World | 10 | 15 |
| Anonymous | 1 | 1 |
| Africa | 0 | 0 |
| Australia | 0 | 0 |
| India | 0 | 0 |

449 of the 484 American works are Dickinson’s. That is a catalogue fact, not a design failure, but it will dominate the American system until the collection grows.

### The box as an object

The box should feel like a physical artifact in the planet view: a small catalogue card, a stamp, a seal. Not a flag. Not a border. Not a passport cover.

It belongs beside the author's name:

```text
MARY SHELLEY
1797–1851 · England
```

### The cost

The box is reductive. That is the point and the risk.

It makes the Atlas readable: one home, one orbit, one system. It also forces a curatorial choice on every writer between traditions. The box must therefore be:

- visible;
- explained;
- contestable by the reader;
- revisable by the curator.

### Recommendation

One primary box per author.

Secondary traditions as **visiting lights or comets**: no second planet, no moons, no duplicate discovery.

No duplicate planets, no duplicate discovery, no duplicate reading state.

### Hybridity is the default

The literary world is full of writers who cross traditions:

| Author | Primary box | Also read in |
|---|---|---|
| Olive Schreiner | Africa | England |
| Rudyard Kipling | England | India |
| Rabindranath Tagore | India | England |
| T. S. Eliot | USA | England |
| Jean Rhys | England | Caribbean / Americas |
| Chinua Achebe | Africa | England |

These are not edge cases. They are what canon-making looks like.

So the model should assume:

```text
one primary box
zero or more secondary boxes
one author
one discovery per work
```

Store boxes in a join table so the Atlas can query them:

```text
atlas_author_boxes
  author_key
  box
  role          primary | secondary
  note
  confidence
  reviewed_by
```

One author has exactly one `primary` row. They can have many `secondary` rows.

### Gateways and hybrid authors

A gateway text belongs to the **primary box** of the system it opens.

A work by an author with a secondary tradition can be read without opening that secondary system. It does not accidentally grant clearance.

### The future

The box is a reading lens, not a border. The cross-links should become as visually important as the orbits.

## 4c. Metadata belongs to the catalogue

The Atlas must not maintain a private metadata file that only the 3D view knows about.

There are two records, and every surface reads the same ones: the shelf, the reader, search and the Atlas.

```text
AUTHOR
key                 slug plus birth/death years, e.g. wb-yeats-1865-1939
name
primary box
secondary boxes
box note

WORK
title
author key
first public date
first public place
first public type
form                poem | play | novel | story | letters | collection
units[]             kind, label, words
word count          sum of unit words
source of the date
confidence
curator's note
```

A unit kind is one of `chapter`, `act`, `scene`, `section`, `poem`, `letter`, `part`, `prologue` or `epilogue`. It is inferred from the unit title and curated when ambiguous. The reader never sees the word “unit”.

The Atlas tables in section 12 hold only what a reader does. Author and work facts live in the catalogue and are not copied into the database.

### Fetched vs curated

| Field | Record | Source | Automatic? |
|---|---|---|---|
| name | author | catalogue | existing |
| primary box | author | editorial decision | **never automatic** |
| secondary boxes | author | editorial decision | **never automatic** |
| title | work | catalogue | existing |
| author key | work | catalogue | existing |
| first public date | work | OpenLibrary / Wikidata / Gutenberg / manual | fetch, then verify |
| first public place | work | OpenLibrary / Wikidata / Gutenberg / manual | fetch, then verify |
| first public type | work | book / serial / performance / collection | fetch or curate |
| form / genre | work | catalogue / manual | existing or curate |
| gateway status | work | editorial decision | **never automatic** |
| curator's note | both | editorial | manual |

The distinction matters. A publication date and place can be fetched. A national box cannot.

### Publication place is not the box

This is the *Story of an African Farm* problem.

```text
first published   1883
place             London
author's box      Africa
secondary box     England
```

Olive Schreiner's novel was first published in London, but it is a South African text. The place of first publication is evidence about the book trade, not a verdict on its tradition.

The box is a curatorial reading decision. It can consider:

- the author's formation and subjects;
- the work's reception;
- the tradition in which it is taught;
- the reader's own path into it.

It must not be reduced to:

```text
author born in X → box X
first published in Y → box Y
```

### What the date means

Store a **first public date** and its **type**, not a vague "first appeared":

- `book` — first publication in book form;
- `serial` — first serialisation, if earlier than book form;
- `performance` — first public performance of a play;
- `collection` — first collection publication of a poem.

Use the earliest verified public date. If the date is uncertain, store a range or `unknown`. Never invent a date to make an orbit look tidy.

Display the facts separately:

```text
first published 1883 · London
African tradition · also read in England
```

### Proposed manifests

An author record:

```json
{
  "author": "olive-schreiner-1855-1920",
  "name": "Olive Schreiner",
  "primaryBox": "Africa",
  "secondaryBoxes": ["England"],
  "boxConfidence": "high",
  "boxNote": "South African novelist, first published in London; central to South African literature."
}
```

A work record:

```json
{
  "book": "the-story-of-an-african-farm",
  "unit": "The Story of an African Farm",
  "author": "olive-schreiner-1855-1920",
  "firstPublicDate": "1883",
  "firstPublicPlace": "London",
  "firstPublicType": "book",
  "form": "novel",
  "units": [
    { "kind": "chapter", "label": "Chapter I", "words": 4200 }
  ],
  "dateSource": "OpenLibrary",
  "dateConfidence": "high",
  "gateway": false
}
```

### Pipeline

```text
1. Generate an author record and a work record for every work from the catalogue.
2. Fetch candidate dates and author records.
3. Infer unit kinds from titles; curate ambiguous units.
4. Flag conflicts and low-confidence dates.
5. Curate the box for each author and the form for each work.
6. Write the merged records back into the catalogue source.
7. Fail the build if an author has no box, a work has no form, a unit has no kind,
   or a work has no date and no explicit unknown date.
```

### Quality gates

- Every author has a primary box.
- Every author key is stable: name slug plus birth/death years.
- Every work points at an author key.
- Every work has one of the six forms.
- Every unit has a kind and a word count.
- Every work has a date or an explicit `unknown`.
- Every fetched date has a source and confidence.
- Every box placement has a one-line note.
- An author may have zero, one or several secondary boxes.
- No automatic nationality-to-box mapping.
- No automatic publication-place-to-box mapping.
- No date invented from an author's lifespan.

### Atlas fallback

Works without a date still exist on the shelf and in the reader. In the Atlas they sit in an **undated ring** around their own planet, rather than being silently omitted or assigned a false century.

Dates are ordered inside one planet. Two planets never share a time scale, so an undated ring is local and small.

## 4d. The purple thread

Every reader-made intertextual link becomes a **light between moons**.

Not a solid orbit. Not a data line. A **dotted purple thread**:

```text
moon  · · · · · · · ·  moon
```

The thread is a reading, not a fact. Its dotted rhythm says: *this is a connection someone made*, not a law of the system.

### What earns a line

A link is visible in full only when **both works have entered the reader's canon**.

```text
both works discovered  →  full purple thread
one work discovered    →  half-thread into darkness, creator only
neither discovered     →  no line
```

A half-thread has no target body and no label in space. It leaves the known moon, fades into the dark before the target star, and carries only:

```text
a thread leaves this text
```

If the reader made the link, hovering the half-thread reveals the target title, relation and evidence. They already know the destination. If someone else made it, they see nothing until they discover both ends.

That preserves the voyage for everyone else and keeps the creator’s own memory intact.

### The braid and the thread

Zoom is the reveal.

#### Galaxy: the braid

```text
sun  ≈≈≈≈≈≈≈≈  sun
```

At galaxy scale, every link between two systems collapses into one **braid**.

- thickness = number of links;
- brightness = number of distinct readers;
- hover = “England ↔ USA · 14 links · 9 readers”;
- click = open the **Weave view** for that pair.

No work titles. No individual endpoints. The galaxy stays readable.

#### System: the thread

```text
moon  · · · ·  moon
```

Inside a system, individual work threads appear.

A cross-system link leaves the moon as a dotted thread toward the system boundary, pointing at the other sun. The far endpoint is not shown until the Weave view opens or the other work is discovered.

#### Weave view: the full connection

The Weave view is the reveal of individual work threads between two traditions.

```text
ENGLAND                              USA
  Frankenstein  · · · · · · ·  The Waste Land
  Dracula       · · · · · · ·  The Raven
```

- one strand per link;
- relation rhythm;
- evidence on hover;
- click a strand for the side-by-side link detail.

The galaxy braid becomes a readable weave. The reader can see which works are actually holding the two traditions together.

### The braid’s meaning

The braid is not a summary of similarity. It is a count of **reader-made arguments**.

A thick braid means many readers found many connections. It does not mean the traditions are “close” or that the connections agree.

Hover copy:

```text
England ↔ USA
14 reader links
9 readers
4 source · 6 echo · 3 answer · 1 translation
```

### Stubs and half-threads

A cross-system thread in system view becomes a **stub** as it leaves the system.

- If the other work is discovered: the stub points toward its sun.
- If the work is undiscovered and the viewer made the link: it becomes a **half-thread** fading into dark.
- If neither: no line.

This is the same rule as the full thread, expressed at the system boundary.

### Visual language

- Purple: `#b9a6ff` / `#a78bfa`, warm lavender rather than neon.
- Dotted, not solid.
- Additive glow, with bloom carrying the halo.
- Curved paths, never straight rulers.
- Ends attach to the moon’s edge, not its centre.
- Lines pass behind planets and moons.
- Braids are not a single thick curve; they are several close, parallel dotted strands.
- Cross-system lines arc through the dark between suns.

### Relation without colour-coding

Keep every thread purple. Do not use red for “source” and green for “answer”; that turns interpretation into a traffic light.

Encode relation in the **rhythm**:

| Relation | Rhythm |
|---|---|
| echo | slow, even dots |
| source | brighter opening pulse, fading tail |
| answer | a double pulse |
| translation | mirrored dashes |
| adaptation | slightly thicker thread |

The relation label appears on hover and in the detail view.

### Interaction

- Hover a moon: its threads brighten; unrelated threads fade to 8%.
- Hover a thread: show the relation, evidence snippet and pen name.
- Click a thread: open the side-by-side link detail.
- Hover a galaxy braid: show system pair, link count, reader count and relation split.
- Click a galaxy braid: open the Weave view for that system pair.
- Click a moon: open the work; the existing link list sits below.
- Click a planet: open the author and the works read there.
- Half-thread hover: “A thread leaves this text. Follow it by reading onward.”
- In a system, a toggle:

```text
[ My threads ]   [ Our threads ]
```

Personal threads are brighter. Class threads are visible but quieter.

### First light

When the second work is discovered:

```text
the thread draws itself from the known moon to the new one
the purple pulse travels once along the line
then settles into a slow drift
```

Reduced motion: the line appears fully drawn, no pulse.

### What the line is not

- not an automated similarity score;
- not an authorial-intent claim;
- not a recommendation;
- not a completion edge;
- not a permanent verdict.

It is a reader’s argued connection, made visible.

### Scaling

At 574 works and hundreds of links, the rules are:

- render only threads where both endpoints are discovered;
- aggregate cross-system links in galaxy view;
- cull threads outside the current system;
- bundle multiple links between the same pair into one thread with a count;
- fade distant threads before removing them.

### Data

No new table is required. `intertext_links` already carries:

```text
source_book, source_unit
target_book, target_unit
relation
evidence
account_id
status
```

The Atlas draws only links whose `status` is `listed` or `contested`. The Atlas needs each link’s two books, the author key behind each book, and the reader’s discovery state for both.

### Accessibility

The 3D thread is never the only representation. The link detail remains a text page; the work view carries a list of linked passages; colour is not the only signal.

A reader who never opens the Atlas loses no links.

---

## 4e. Issued readings

A steward can open one text without opening its system.

```text
ISSUED READING
Ozymandias
Percy Bysshe Shelley · 1818
Issued by your steward.
```

### What it opens

- the text itself;
- one lantern beside the closed star;
- a card on `/home`;
- nothing else.

The system gate, age rings, author planets and every other work remain closed. The ship cannot enter.

The lantern sits at the edge of the dormant system, not inside its orbit. It carries the title, author and the steward’s note. Clicking it opens the reader.

### After reading

Reading the issued text to the work threshold lights its moon, even though the system is still closed.

If the system is cleared later, that moon takes its proper place on the author’s orbit. The reading is not duplicated.

### Who issues

- A steward issues to one reader or a whole section.
- A reader can request a text; the steward approves or declines.
- A reader cannot self-issue a locked text.
- Issuance does not expire. The steward can revoke it.
- Revocation removes the lantern and the home card. It does not remove reading history.

### What it does not do

- It does not clear the system.
- It does not reveal the system’s other authors or works.
- It does not count as a gateway.
- It does not create a second discovery.

### Data

```text
atlas_issued
  id, account_id, book, issued_by, note
  issued_at, revoked_at, source

atlas_issue_requests
  id, account_id, book, note, status
  created_at, decided_by, decided_at
```

An issued text needs the same box, date and form as any other Atlas work. Without those, it can appear as a home card and a reader link, but not as a lantern in space.

Existing assignments can mint issued rows; this is the natural integration point, not a second teacher workflow.

### Copy

```text
Issued by your steward.
This text is open. The system is not.
Return to the issued reading.
```

No “unlocked”, no signal language, no reward copy.

---

## 5. The two gates

### Gate 1: the system gate

A system has exactly one **gateway work**, chosen by curation.

Before clearance, the galaxy shows only:

- the star;
- its name and colour;
- the gateway work;
- qualitative progress through the gateway.

No planet list. No author list. No orbital detail.

```text
THE ENGLISH SOL
Ozymandias is the gateway.
Read it, then return here.
```

A dormant system has no gateway at all:

```text
THE AFRICAN SOL
Not yet open.
The star is visible. The system is not.
```

The star stays visible, but no course can be plotted.

### Gate 2: the work gate

Once a system is cleared:

- the system is visible;
- its age rings are visible;
- no moon slots are drawn;
- works remain hidden until their first unit is meaningfully read.

Clearing England does not reveal every English work. It reveals the **possibility** of England.

Reading the first meaningful unit of a work reveals its moon, and with it the author’s planet.

```text
Gateway work read   → the solar system enters view
First unit read     → that moon enters view, and its planet with it
```

### The thresholds

| Gate | Rule |
|---|---|
| System | 80% of the gateway work **and** a 5-minute floor |
| Work | 60% of the first unit **and** a 45-second floor |
| Completion | Every unit read; the moon is fully lit |

Calculated from the existing leaf and reading-heartbeat model. No separate timer.

### Clearance is personal

Every traveler reads their own way in.

- The class never grants passage.
- A teacher may assign the gateway work, but the assignment does not bypass the reading threshold.
- No `unboxed` state, no borrowed key, no steward override.

### Gateway selection

Gateways are chosen after the metadata audit. Each is:

- short enough to enter in one sitting;
- complete, not an excerpt;
- public domain;
- inviting without claiming to define the whole tradition;
- roughly five to thirty minutes of reading.

One gateway per system. Alternates can be added later without changing the model.

### First signals

| System | Gateway | Status |
|---|---|---|
| England | “Ozymandias” — Percy Bysshe Shelley | selected |
| USA | “The Raven” — Edgar Allan Poe | proposed |
| World | “The Second Coming” — W. B. Yeats | proposed |
| Africa | — | dormant until a gateway is imported |
| Australia | — | dormant until a gateway is imported |
| India | — | dormant until a gateway is imported |

England is the first build. “Ozymandias” is short, public domain and complete; the five-minute floor makes the gateway an act of attention rather than a click.

---

## 6. What counts as reading

There are two thresholds, and they do different jobs.

### The system threshold

```text
80% of the gateway work's required reading
and at least five minutes with it
```

This is why a 114-word poem cannot clear a system in thirteen seconds. The floor makes the gateway a deliberate reading, not a click.

### The work threshold

```text
60% of the first unit's required reading
and at least 45 seconds of sustained reading
```

A chapter, scene, poem or section counts as meaningfully read at that point. The moon enters view.

Progress inside the rest of the work is the moon’s phase: the proportion of its words read. No number is shown.

### Not enough

- opening the page;
- scrolling to the end;
- clicking the title;
- leaving one note;
- sitting idle;
- a single heartbeat.

### Enough

- sustained reading beats;
- the existing leaf and required-time rules;
- the threshold for the gate being crossed.

### The language

The interface never prints a percentage.

```text
THE SIGNAL
“Ozymandias”
faint
clearer
nearly audible
in view
```

The threshold is not a grade. It is passage.

### Attention is kept separately

`reading.seconds` is capped at each leaf’s required time, so it cannot prove a 45-second or five-minute floor. The heartbeat also writes **uncapped visible seconds** to `atlas_attention`, keyed by reader, book and unit. The Atlas uses that counter for its floors. The reader’s progress model is unchanged.

---

## 7. The starting position

A new reader begins at **Jollimo station**.

```text
six stars
six signals, some dormant
one ship
no clearance
```

The reader chooses their first gateway. The ship does not start inside a canon, and the first book opened does not grant passage.

A steward may point a class at a gateway. The reader still has to read it.

---

## 8. What the traveler sees

### Galaxy view

```text
six stars
one ship
six signals, some dormant
```

- Cleared systems carry a route line.
- Uncleared systems show only a star and a gateway.
- Dormant systems show a star and no signal.
- System-to-system intertext braids are visible.
- The ship is docked at the current system, or at the departure station.
- Visibility: all six stars, almost no detail.

### System view

```text
one star
age rings
the planets of the authors read
the moons of the works read
```

- An author’s planet sits on the ring of the author’s earliest work in the catalogue.
- A planet’s moons are ordered by the date of each work, around that planet only.
- Planets never share a time scale. *Frankenstein* and a short poem can be neighbours without one of them looking wrong.
- Undiscovered planets and undiscovered moons are not rendered.
- Labels appear only on what has been read.
- The star keeps a steady light after clearance. It does not fill like a progress bar.
- Cross-system threads leave the moon as stubs toward the boundary.

### Planet view

```text
one planet
the author
the box
the moons that have been read
```

- Moons are shown by form, so plays and poems look different around the same author.
- An author with more than 12 works shows a ring instead of individual moons.
- The moon phase shows the proportion of its words read.
- The planet never shows how many works are unread.

### Moon view

```text
one moon
title
first public date
my notes as lights
my links as threads
```

The work is not a trophy. It opens the reading.

### Weave view

```text
England                        USA
Frankenstein  · · · · · ·  The Waste Land
Dracula       · · · · · ·  The Raven
```

- one strand per link;
- relation rhythm;
- evidence on hover;
- click for the side-by-side link detail.

---

## 9. The ship

Ship details are deliberately deferred.

The ship is a **cursor with presence**, not a character. It exists only inside the Atlas.

Working visual:

- small brass-and-ink vessel;
- one thin sail or antenna;
- warm engine glow;
- faint trail of visited systems;
- no humanoid pilot.

Ship states:

```text
Docked       orbiting the star of the canon currently being read
In transit   moving between cleared systems
At rest      no current book
```

### Travel rules

- A course can only be plotted to a cleared system.
- Clicking an uncleared star opens the gateway signal, not a travel animation.
- Clicking a dormant star says it is not yet open.
- Travel is navigation, not a time gate.
- Reduced-motion readers jump instantly.
- The ship’s trail is the reader’s actual reading history.
- Leaving the Atlas does not move the ship.

---

## 10. Discovery layers

### My canon

Only what I have read:

- my systems;
- my planets and their moons;
- my notes as lights on the moons;
- my links as threads.

### Our threads

The class adds **threads**, not works.

- A classmate’s link appears only when both of its works are already in my canon.
- The class never reveals a work I have not read.
- The class never grants system clearance.
- There is no first-reader credit and no ranking.

My canon is the map. Our threads are a layer on top of it.

### Not in scope

- global anonymous discovery maps;
- class-wide work visibility;
- leaderboards for clearing systems;
- “completion percentage” as a public score;
- discovery as a currency;
- first-discoverer badges.

---

## 11. Visual rules

- Undiscovered works do not exist visually.
- A cleared system shows a star and age rings, with no moon slots.
- Discovered planets and moons fade in with a **first-light** animation.
- A cleared star keeps a steady light; it never brightens as a completion meter.
- Intertext links become dotted purple threads; system pairs become braids.
- Notes become lights on a moon, not new moons.
- The galaxy is a cluster, not a flat star map.
- Fullscreen is a first-class state, not a stretched card.
- Desktop is the full renderer; phones get a legible static fallback.
- The HUD uses the full screen: system, route, controls.

### Copy suggestions

```text
The Canon Atlas.
Six literatures. Six gateways.
England has a gateway. The other systems are not yet open.
Ozymandias is the gateway.
Read Ozymandias.
England opens after the whole poem and five minutes of reading.
Not yet open.
England is open.
```

Avoid:

```text
locked
unlock
discovered
conquered
completed
100%
```

---

## 12. Data model

The current catalogue has:

```text
slug, title, author, genre, units
```

On 10 December it holds 574 works by 64 authors. 36 authors have exactly one work.

It does not have:

```text
author key
national box
first public date
form
unit kind
gateway status
```

### Two kinds of data

- **What a work and an author are** lives in the catalogue source, as the records in section 4c. It is checked in and built with the site.
- **What a reader has done** lives in the database.

The Atlas must not copy author names, titles, boxes or dates into its own tables. One fact has one home.

### Proposed reader tables

```text
atlas_attention
  account_id, book, unit, seconds, last_beat

atlas_clearances
  account_id, box, gateway_book, cleared_at
  verified_seconds, threshold_version

atlas_discoveries
  account_id, book, author_key, first_unit
  first_read_at, source
```

Discovery can initially be derived from existing reading rows. Clearances need explicit rows because the gateway threshold is a moment, not a progress percentage forever.

Reading rows are keyed by unit and leaf (`book::chapter::title`). A discovery resolves to one book through `leaf_requirements`. Legacy rows that carry a title without a book cannot be resolved safely, because titles repeat across books.

`first_unit` records which unit opened the moon. It is not shown to the reader and is not a score.

Threads need no table. `intertext_links` already carries them, including a `status` field: only links that are listed or contested are drawn.

### Not in the database

- author boxes and secondary boxes;
- titles, dates, forms or unit kinds;
- moon sizes or phases;
- star brightness or system completion;
- ship position or route.

Those are catalogue facts or renderer state.

### Decisions still needed

- The six gateway works.
- The box and dates for every author and work.
- The form and unit kind for every work and unit.
- The source and confidence workflow for dates.

The reading thresholds are settled in section 6.

### Existing systems to reuse

- reading leaves and required time;
- `CATALOGUE`;
- `profileOf()` reading summary;
- Three.js scene, bloom, materials, labels;
- intertext links for threads.

## 13. Routing sketch

```text
/atlas                          galaxy view
/atlas-gateway?box=england      gateway reading / clearance
/atlas-england                  the England system
/atlas-clear                    POST: claim the gateway
```

The deployed routes are single-segment aliases. This Vercel deployment does not route nested serverless paths (`/api/clubs/board` is broken too), so `/atlas/gateway` became `/atlas-gateway` and `/atlas/england` became `/atlas-england`.

`/atlas/[box]` takes a box slug, not a national adjective. `world` is a valid box.

`/home` keeps the personal constellation and adds one ship’s-log card:

```text
CURRENT SYSTEM   England
DOCKED AT        Frankenstein
LAST VISIT       Dracula
ROUTE            England → USA → England
[ Open the Atlas ]
```

On phones, `/atlas` serves the static fallback rather than the full renderer.

---

## 14. MVP sequence

### Phase 0 — metadata audit

- fix the six boxes, including World;
- choose one gateway per active system;
- add author keys, boxes, dates, forms and unit kinds for a first slice;
- verify public-domain coverage in each tradition;
- leave Africa, Australia and India dormant if they have no gateway.

### Phase 1 — one system

- England as a static system;
- real authors and works, with moons ordered by date;
- author planets on the age ring of their earliest catalogue work;
- no ship, no galaxy.

### Phase 2 — the gate

- gateway page;
- 80% of the gateway work + 5-minute floor;
- 60% of the first unit + 45-second floor;
- clearance record;
- galaxy with six stars, one cleared system and dormant stars where needed.

### Phase 3 — discovery

- first-unit reveal;
- first-light animation;
- moon phase from words read;
- star and age rings only; no moon slots;
- personal map seeded from existing reading.

### Phase 4 — travel

- ship cursor inside the Atlas only;
- galaxy → system transition;
- route trail.

### Phase 5 — connection

- braids between systems;
- Weave view;
- My threads / Our threads toggle;
- secondary-box visiting lights.

---

## 14a. Taking in a new text

A new text follows the intake path the site already has, with one step added for the Atlas. Most of the path is automatic. The curator’s work is small and sits in two places.

### The path

```text
1. Import      source EPUB becomes a book folder with units.json
2. Provenance   edition kept, with a certified copy of the text and its hash
3. Atlas        author box and first public date decided
4. Build        build-content.mjs turns the book folders into the reader content
5. Package      the reader is built and copied into the site
6. Check        the installed-text checks below pass
```

The import step runs as a dry run by default and writes only when asked to. Today it is tied to one library on one machine.

### Step 3: the Atlas decisions

For each new text the curator decides:

- the author: does this author already have a planet? If not, which box is home and why;
- the work: when it first appeared in public, where, in what form, and how certain that is. `unknown` is allowed;
- the form: poem, play, novel, story, letters or collection;
- the unit kinds: inferred from titles, corrected when ambiguous.

The word count, moon size and reading time come from data the site already holds.

The build fails if a new author has no box, a work has no form, a unit has no kind, or a date is neither verified nor explicitly `unknown`. A text cannot be installed half-visible.

### What a text needs before it is installed

- a book and unit in the reader catalogue;
- a working reading page;
- a shelf card and a search result;
- notes, class features and the reading heartbeat;
- a verified text hash and a kept edition;
- an author with a box, a form, unit kinds, and a date or an explicit `unknown`.

### What should change to support growth

- **Fetch, then verify.** Look up first-publication dates when a text is imported, mark each as unverified, and let the curator confirm it. A bulk import of hundreds of poems is otherwise painful.
- **One intake command.** Import, fetch dates, build and run the checks, then list what the curator still has to decide.
- **A rule for duplicates.** The build currently skips duplicate works through a fixed list. New texts need a rule instead of a longer list.
- **An Atlas check in CI.** The CI build uses one fixture book. One fixture with a new author and an `unknown` date would prove the intake path end to end.

### What stays manual

- whether a text may be included, and which edition to use;
- the choice of a home for a new author. The box is an editorial decision by design.

---

## 14b. First slice, built

The England slice is live.

```text
/atlas                  six stars; England has a gateway
/atlas-gateway          “Ozymandias” and the five-minute gate
/atlas-england          England’s age rings, authors and discovered moons
/atlas-clear            checks attention + completion, then clears
```

What is working:

- six stars in the galaxy; five dormant;
- England’s gateway, refusal, and clearance;
- the uncapped attention counter behind the floors;
- twelve dated English poems ready in the fixture;
- author planets on the earliest-work ring;
- discovered moons only; no empty slots;
- fullscreen;
- static phone fallback;
- “The Canon Atlas” link on `/home`.

What is not there yet:

- the other five gateways;
- the full catalogue’s boxes, dates, forms and unit kinds;
- the ship;
- the braid and Weave views in the renderer;
- the class thread layer;
- issued readings and reader requests.

The first verification used a temporary reader session: five minutes of attention cleared England, the system rendered, and the test state was removed afterwards.

---

## 15. Risks

1. **The six canons are not balanced in the current public-domain catalogue.** Africa, Australia and India have no authors today. Their stars are dormant, not failed.
2. **The USA system is a Dickinson system.** 449 of 484 American works are hers. That is a catalogue fact, not a design failure, but it will dominate the galaxy until the collection grows.
3. **One gateway text can look like the definition of a tradition.** Use a clear “first text, not the whole tradition” framing.
4. **Gating can feel like a paywall.** Signal language, qualitative progress and readable gateway pages are essential.
5. **The map can become a completion contest.** Do not expose a public percentage, ranking or first-discoverer credit.
6. **The ship can become kitsch.** Keep it small, quiet and optional.
7. **“Discovered” carries colonial weight.** Use arrival and visibility language externally.
8. **Canon assignment is politically loaded.** A writer can belong to more than one tradition; do not pretend the boundaries are natural.
9. **The Atlas could distract from reading.** It must remain a view of reading, not a substitute for it.
10. **A phone fallback can become a second product.** Keep it static: the same systems, authors, gates and links, without the renderer.

---

## 16. Decisions

### Fixed

```text
six stars: England, USA, Africa, Australia, India, World
authors are planets; works are moons; units are internal
one national box per author; no unboxed state
outside the five goes to World
secondary boxes show a visiting light, no second planet
anonymous works get an Anonymous planet inside their box
co-authors orbit a primary author and carry a thread to collaborators
Africa, Australia and India are dormant until curated gateway works exist
one gateway work per active system
gateway: 80% of the work + 5-minute floor
work enters view at 60% of its first unit + 45-second floor
one gateway per system; chosen after the metadata audit
clearance is personal; assignments may choose the gateway but never bypass it
start at a departure station with six signals
a cleared system shows a star and age rings, no moon slots
moon size = word count, compressed
moon phase = proportion of words read
six forms: poem, play, novel, story, letters, collection
more than 12 works by one author = ring; 12 or fewer = moons
author planet sits on the earliest catalogue work’s age ring
star stays steady after clearance; no completion brightness
progress is qualitative; no percentages
no first-discoverer credit
class adds threads, not works
galaxy shows system-to-system braids; system shows individual threads
braid width = links; brightness = distinct readers
click a braid = Weave view
half-thread: creator only, fades before target star, hover reveals target/relation/evidence
Atlas is separate from /home
dark space; desktop renderer; phone static fallback
ship exists only in the Atlas
issued reading = one lantern, never a system key
stewards issue; readers request; no self-issued bypass
issued readings do not expire; stewards revoke
new stars only by explicit curation
```

### Still open

These are editorial and visual, not structural:

1. The remaining gateway works for USA, World, Africa, Australia and India.
2. The box for every author.
3. First-public dates and sources for all 574 works.
4. Author keys with birth/death years.
5. Forms for all 574 works and kinds for all units.
6. The World star’s exact colour and its first gateway.
7. Ship details.
8. Final copy and route names.
9. The moon-phase shader treatment.
10. The date confidence workflow.
11. The braid and Weave renderer.
12. The class thread layer.
13. The issued-reading and request UI, and its assignment integration.

---

## 17. Current recommendation

- Keep the personal constellation on `/home`.
- Build the Atlas as a separate, dark galaxy experience.
- Use six stars: England, USA, Africa, Australia, India and World.
- Use authors as planets and works as moons; order each planet’s moons by date.
- Give every author one national box; carry secondary traditions as visiting lights.
- Put the metadata in the catalogue itself, not in an Atlas-only sidecar.
- Start with England and “Ozymandias”, not the whole galaxy.
- Keep the first slice small; add the other systems only after their gateways and boxes exist.
- Use one curated gateway per system, chosen after the metadata audit.
- Use 80% of the gateway work + 5 minutes for clearance.
- Use 60% of the first unit + 45 seconds to reveal a moon.
- Build My canon before Our threads.
- Show a star and age rings after clearance; never empty moon slots.
- Draw reader-made links as dotted purple threads.
- Aggregate system pairs into braids; open a Weave view for individual links.
- Let the creator see a half-thread; show everyone else nothing until both ends are discovered.
- Keep progress qualitative; no percentages, rankings or first-reader credit.
- Treat the ship as a cursor, not a character.
- Use the desktop renderer with a static phone fallback.
- Do not add a new framework, database or asset pipeline.

---

## 17a. Controls

Keyboard navigation is first-class, not an accessibility afterthought.

```text
Tab / Shift+Tab     cycle systems in the galaxy
← / →               cycle moons in the current system
Enter               open the focused body
Esc                 close the panel, then leave the system
F                   fullscreen
```

A visible focus ring follows the focused body. Every body has a screen-reader label.

A locked or dormant destination states its condition:

```text
No course plotted.
Read “Ozymandias” to bring England into view.
```

The Atlas never silently refuses a selection. It also never respawns the reader; the ship stays where it was.

---

## 17b. Borrowed patterns

The Atlas may adapt these patterns from [The Long Silence](https://github.com/achimala/TheLongSilence), which is MIT licensed:

- quality detection and adaptive render resolution;
- the pixel-floor, depth-cued star field;
- label planes with ticks;
- panel dimming and contextual control hints;
- tone-statistic screenshot checks.

Attribution is recorded in [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md).

Not borrowed: the engine, post stack, ship, cockpit, flight model, procedural terrain, generated assets, logo or HUD styling.

---

## 18. The sentence to protect

> **A star is not a destination until you have read your way into its system.**

If a design decision makes that sentence less true, the decision is wrong.
