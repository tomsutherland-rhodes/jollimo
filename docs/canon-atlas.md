# The Canon Atlas

**An exploratory model of ten literary systems.**

Status: live first slice · 10–11 December 2026  
Superseded draft: [`canon-atlas-superseded.md`](./canon-atlas-superseded.md)

---

## 1. The idea

The universe is already there.

Every system, every author and every work is visible from the first visit. Nothing is locked, cleared, issued or earned. Reading makes the map brighter.

```text
no gate
no clearance
no dormant system
no issued pass
no hidden works
```

The reader explores freely. Their reading is light.

---

## 2. Design principles

1. **Exploration is free.** Every system and work is open from the start.
2. **Reading is light, not a key.** Progress changes brightness, never access.
3. **The map is a record of attention.** A bright work is a read work.
4. **No scores, rankings or completion percentages.** Brightness is qualitative.
5. **No empty slots, no locked silhouettes.** Everything that exists is present.
6. **The fiction stays in the structure.** No adventure copy on the surface.
7. **One fact has one home.** Catalogue facts live in the catalogue; reading lives in the database.
8. **The reader can ignore the Atlas.** Losing nothing is a feature.

---

## 3. The ten systems

| Box | Working name | Authors | Works | State |
|---|---|---:|---:|---|
| England | The English Sol | 42 | 106 | visible |
| Ireland | The Irish Sol | 9 | 20 | visible |
| Scotland | The Scottish Sol | 4 | 8 | visible |
| Wales | The Welsh Sol | 4 | 4 | visible |
| North America | The North American Sol | 32 | 493 | visible |
| Africana | The Africana Sol | 15 | 24 | visible |
| Oceana | The Oceana Sol | 12 | 15 | visible |
| Near East | The Near Eastern Sol | 10 | 10 | visible |
| Far East | The Far Eastern Sol | 7 | 7 | visible |
| World | The World Sol | 16 | 25 | visible |

Near East covers the Arab world and India. Far East covers China, Japan, Korea and the Philippines. North America covers the United States, Canada and the Caribbean. Oceana covers Australia and New Zealand. England, Ireland, Scotland and Wales are independent systems.

Ten stars. No locks.

---

## 4. The bodies

```text
star       a literary system
planet     an author
moon       a work
unit       a reading division — code only
light      reading
thread     a reader-made link between two works
```

### The rule

- Every author is a planet.
- Every work is a moon.
- An author planet sits on the age ring of its curator first-public year.
- Where a work has a verified date, that date takes precedence.
- Every work is visible.
- Reading raises the moon’s light.
- Reading raises the author’s light.
- Reading raises the system’s light.

### Moon size

Size is length, not merit.

```text
< 500 words          tiny
500 – 2,000          small
2,000 – 10,000       medium
10,000 – 50,000      large
50,000+              very large
```

Use a compressed scale — cube root or logarithmic — from 5px to 18px. Tiny moons get an interaction radius of at least 18px. Reading never changes size.

### Moon forms

```text
poem        pearl
play        faceted
novel       banded
story       oval
letters     ringed
collection  clustered
```

Form is shape. Size is length. Surface is genre or lens.

### Rings

An author with more than 12 works gets a ring; each work is a point on it. Twelve or fewer orbit as individual moons.

Author planets are not identical: size follows catalogue presence with a cap; era supplies the tone; form supplies the surface bands; a seeded oblateness and spot pattern make each planet distinct. A ring appears only for a large body of work. None of this is a rank.

The ring threshold is based on the total catalogue works, so it never changes as the reader reads.

### Undated works

Thirty-three works currently have a sourced first-public date: twelve from the canon bibliography and twenty-one corroborated by Open Library. The other 560 sit on an **undated ring** around their author.

They are visible. They are not assigned a false century.

### Brightness

Work:

```text
light = 0.16 + 0.84 × completion
```

Author:

```text
light = 0.16 + 0.84 × (1 − e^(−worksRead / 3))
```

System:

```text
light = 0.16 + 0.84 × (1 − e^(−worksRead / 10))
```

The point is that **one reading visibly raises the place**. A catalogue of 485 works does not dilute one reader’s first book into nothing.

No number is printed. The light is the record.

---

## 5. National boxes

Each author has one curatorial home.

```text
primary box
zero or more secondary boxes
one author
one light
```

Secondary traditions appear as a visiting light or comet, never a second planet.

| Author | Primary | Also read in |
|---|---|---|
| Kipling | United Kingdom | Near East |
| Schreiner | Africana | Great Britain |
| Tagore | Near East | Great Britain |
| Eliot | North America | Great Britain |

The box is a reading lens, not a passport. Every author has one. There is no unboxed state.

Authors outside the five canons go to **World**:

```text
Ireland     Yeats, Joyce, Wilde, Swift, Stoker
Scotland    Burns, Stevenson, Conan Doyle
Canada      McCrae
Norway      Ibsen
```

The box is a curatorial choice. Publication place and author nationality do not decide it.

---

## 6. Metadata

Every work and author needs the same facts everywhere: shelf, reader, search and Atlas.

```text
AUTHOR
key                 slug plus birth/death where known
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
form
units[]             kind, label, words
word count
date source
date confidence
curator's note
```

A unit kind is one of `chapter`, `act`, `scene`, `section`, `poem`, `letter`, `part`, `prologue` or `epilogue`. It is inferred from the title and curated when ambiguous.

The reader never sees “unit”.

### The current gap

```text
593 works
81 authors
33 verified dates
560 undated
```

The undated ring is the honest interim.

---

## 7. The purple thread

Every reader-made intertextual link is a dotted purple thread between two moons.

```text
moon  · · · · · · · ·  moon
```

All works are visible, so there is no half-thread and no discovery gate. A thread exists when the link exists.

### Two scales

Galaxy:

```text
sun  ≈≈≈≈≈≈≈≈  sun
```

A **braid** per system pair. Width = number of links. Brightness = distinct readers. Click opens the **Weave view**.

System:

```text
moon  · · · ·  moon
```

Individual work threads.

### Relation

Keep every thread purple. Encode the relation in rhythm, not colour:

| Relation | Rhythm |
|---|---|
| echo | slow, even dots |
| source | opening pulse, fading tail |
| answer | double pulse |
| translation | mirrored dashes |
| adaptation | slightly heavier |

---

## 8. The traveler

The ship is a cursor with presence, not a character.

It travels anywhere. No fuel, no clearance, no locked destination.

```text
Docked       at the system being read
In transit   between systems
At rest      no current book
```

No ship model in the first slice.

---

## 9. The surface

```text
/atlas                          galaxy
/atlas-system?box=great-britain  one system
/atlas-gateway                  redirects to Great Britain
/atlas-england                  redirects to Great Britain
/atlas-clear                    redirects to Great Britain
```

The old gate URLs remain as redirects. They do not gate anything.

### Controls

```text
Tab / Shift+Tab     cycle systems
← / →               cycle moons
Enter               open
Esc                 close the panel
F                   fullscreen
```

### Devices

Desktop gets the 3D renderer. Phones get a static list of systems, authors and works. The same facts, no WebGL.

---

## 9a. Weekly GPA

The Atlas has no score. The week does.

```text
Reading       6.0
Annotation    2.5
Connection    1.5
```

| Component | Full value | Target |
|---|---:|---|
| Reading | 6.0 | 120 minutes + 5 completed works |
| Annotation | 2.5 | 10 first notes, further notes at a quarter weight |
| Connection | 1.5 | 3 intertext links |

```text
weeklyGPA = reading + annotation + connection
```

The GPA is public under a pen name. It resets Monday 00:00 Asia/Shanghai. The Atlas brightness is cumulative and never shows the GPA.

Peer votes and claim awards are recognition, not GPA.

---

## 10. The first slice

Built and live:

- six open systems;
- all 593 works present;
- author planets and work moons;
- moon size from word count;
- author rings for prolific authors;
- reading raises moon, author and system light;
- undated ring for 560 works;
- fullscreen;
- phone fallback;
- `/home` link.

Not yet:

- verified dates for the undated works;
- forms and unit kinds curated for all works;
- the ship;
- the braid and Weave renderer;
- the class thread layer;
- the final moon labels and motion polish.

---

## 11. Risks

1. **Visible means spoiled.** All titles are present. That is the chosen model: exploration over surprise.
2. **Brightness can become a score.** No numbers, no bars, no ranking.
3. **The North America system is Dickinson.** 449 of 485 works are hers. The ring is honest but dominant.
4. **Undated is the majority.** 560 works on one ring is a data problem, not a design solution.
5. **An empty system is still a system.** Near East is visible and open with no works.
6. **The Atlas can distract from reading.** It remains a view of reading, not a substitute.

---

## 12. The sentence to protect

> **Nothing is locked. Reading makes the map brighter.**

If a design decision turns brightness back into permission, the decision is wrong.
