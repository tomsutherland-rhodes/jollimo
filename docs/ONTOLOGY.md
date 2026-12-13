# Jollimo data ontology

> **Superseded as target:** see [`ONTOLOGY-V2.md`](ONTOLOGY-V2.md) for the proposed three-context model and migration. This document remains the **as-is** description.

**Status:** as-is model · 2026-12-13  
**Scope:** the public catalogue, book content, Atlas, reader state and classroom layer.  
**Not:** a database DDL. The `door` schema lives in Supabase; this document describes the classes the code actually uses and the constraints it assumes.

## 1. The short version

Jollimo has three linked universes:

```text
PUBLIC LITERARY MODEL                 READER / CLASSROOM MODEL

Collection                            Account (pupil | teacher)
    │                                     │
   Work ── Author ── AuthorProfile        ├── Membership ── Section
    │        │           │                │
   Unit      │          Box               ├── Reading ── Unit / leaf
    │        │                             ├── Note ── Unit / word span
  Block      └── WorkDate                 └── Claim (a Note subtype)
                                              └── Challenge (threaded Note)

Work ── Book (edition/content) ── Unit
```

The **Work** is the catalogue identity. The **Book** is the content-store record. They share a slug but are not one record. The Atlas is a projection of Work + AuthorProfile + WorkDate. Search and pages are derived from the catalogue and content store.

## 2. Identity and keys

| Thing | Key | Current source |
|---|---|---|
| Work | `slug` | `lib/catalogue.mjs` |
| Book / edition | `slug` | `rebuild-src/src/data/books.json` |
| Unit | `index` within a Work; runtime key `slug::index::title` | catalogue + book |
| Author | exact display name string | catalogue / `AUTHOR_META` |
| Work date | `slug` | `WORK_DATES` |
| Atlas system | box slug | `BOXES` |
| Reader account | UUID `id` | `door.accounts` |
| Section / club | UUID `id` | `door.sections` |
| Note | UUID `id` | `door.notes` |
| Reading leaf | `unitKey::leaf` | reading rows |

**Identity warning:** `unitKeysForBook()` includes the unit **title**, not just `slug::index`. Renaming a unit silently breaks existing reading rows, notes and Atlas completion keys. Treat unit titles as immutable once a class has read them.

## 3. Classes

### 3.1 Collection

A curated set of works.

```text
Collection
  id / label
  works: Work[*]
```

Current values:

```text
African public domain          18 works
World Anglophone Open Texts    42 works
(no collection)               593 catalogue works
```

The field exists only on **Book**, not on **Work** in the catalogue. The public collection pages are currently static HTML.

### 3.2 Work

The catalogue's public identity for a text.

```text
Work
  slug: string            unique
  title: string
  author: string          → Author.name
  genre: string           poetry | prose | play | drama
  units: Unit[*]          at least 1
```

Source of truth: `lib/catalogue.mjs`. Search and the Atlas iterate this set.

### 3.3 Book / edition

The content-store record used to build reader pages.

```text
Book
  slug: string            intended = Work.slug
  title: string
  author: string
  year: integer | string
  section: string         optional legacy field
  genre: string
  source: string          provenance / rights note
  rights: string          free text, new corpora only
  collection: string      new corpora only
  region: string          World corpus only
  lazyWords: boolean
  units: Unit[*]
```

Source of truth: `rebuild-src/src/data/books.json`.

### 3.4 Unit

A reading division. A unit is not a chapter in the ontological sense; it is whatever slice the reader renders.

```text
Unit
  index: integer          1..N, unique within Work
  title: string
  text: string
  blocks: Block[*]
  words: integer
  lines: integer
```

### 3.5 Block

```text
Block
  kind: "paragraph" | "stanza"
  lines: string[*]
```

A paragraph block normally has one line. A stanza block preserves the edition's line breaks.

### 3.6 Author and AuthorProfile

```text
Author
  name: string            natural key, no author ID

AuthorProfile                # AUTHOR_META
  box: Box.slug
  born: integer | null
  died: integer | null
  firstPublic: integer | null
  source: string
  confidence: string
```

The Atlas fails the build if a catalogue author has no `AUTHOR_META`. This is a deliberate no-silent-fallback rule.

### 3.7 WorkDate

```text
WorkDate                    # WORK_DATES
  slug: Work.slug
  year: integer
  kind: "first-publication" | ...
  confidence: "verified" | ...
  sources: string[*]
  checkedAt: ISO timestamp
```

A WorkDate is not the same as `Book.year`. Only 93 of 653 works have a WorkDate; the book store has years for almost every book.

### 3.8 Box / Atlas system

```text
Box
  slug: string
  name: string
  short: string
  scope: string
  color: string
```

Six boxes: Great Britain, North America, Africana, Oceana, Near East, World. A Work belongs to exactly one box via its AuthorProfile.

### 3.9 Account / reader

```text
Account
  id: UUID
  identifier: string      login identifier
  role: "pupil" | "teacher"
  penName: string | null
  provenance: "school" | "outside" | ...
  active: boolean
  consentBy: UUID | null
```

Public language uses **reader** and **club lead**. `teacher` remains the internal role name. The product deliberately excludes school data, student numbers and marks.

### 3.10 Section / club, membership

```text
Section                    # a class or club
  id: UUID
  teacherId: Account.id    internal
  name: string

Membership
  sectionId: Section.id
  accountId: Account.id
```

A pupil may belong to more than one section. A section belongs to one teacher.

### 3.11 Reading and leaf requirements

```text
Reading
  accountId: Account.id
  unit: unitKey
  leaf: string
  seconds: number
  lastBeat: timestamp

LeafRequirement
  unit: unitKey
  leaf: string
  need: seconds
```

`completionFor()` sums capped seconds per leaf. `read` is binary at **80%** (`READ_THRESHOLD = 0.8`). Completion and Atlas light are separate signals.

### 3.12 Note

```text
Note
  id: UUID
  accountId: Account.id
  unit: unitKey
  fromWord: integer
  toWord: integer
  body: text
  visibility: private | class | ...
  tag: string | null
  threadId: UUID | null
  deletedAt: timestamp | null
```

Notes are anchored to word ranges, not page positions. This is what keeps them stable across typography.

### 3.13 Claim and Challenge

There is no separate claim table. Both are **Note subtypes encoded in the tag**:

```text
claim:<sectionId>:<element>
challenge:<sectionId>:<element>     threadId = claim note id
claim-verdict:...
claim-verdict-quarantine:...
```

Elements come from `PLOT_ELEMENTS` and `CRAFT_ELEMENTS` in `lib/claims.mjs`. Ordinary note views filter these tags out. This is a deliberate live-class migration compromise, not a clean ontology.

### 3.14 Social / annotation graph

```text
ChatMessage      section-scoped, book-scoped
IntertextLink    reader-made link between two works/units
Notification     per-account, delivered in the Paper popover
Attention        account + book + unit + seconds
AtlasClearance   account + box + gateway book + attention seconds
Session/Device   auth and held-device policy
```

## 4. Relationships

```text
Collection 1 ── * Work
Author     1 ── * Work
Author     1 ── 1 AuthorProfile
AuthorProfile * ── 1 Box
Work       1 ── * Unit
Work       1 ── 1 WorkDate          (optional; 93/653 present)
Work       1 ── 0..1 Book           (intended 1:1; currently broken)
Book       1 ── * Unit
Unit       1 ── * Block
Account    1 ── * Reading
Account    1 ── * Note
Account    * ── * Section           through Membership
Section    1 ── * Note / Claim / ChatMessage
Note       1 ── * Challenge          through threadId
```

## 5. Public / private boundary

| Class | Visibility |
|---|---|
| Work, Book, Unit, Block, Author, AuthorProfile, WorkDate, Box | public |
| Collection pages | public |
| Account, Reading, Note, Section, Membership | private |
| Claim / Challenge | section-scoped; shared only by action |
| ChatMessage | section/book-scoped |
| Notification | account-scoped |
| Attention / AtlasClearance | account-scoped |

The Atlas shows every work and gives no score, rank or percentage. Reading progress changes brightness, never access.

## 6. Lifecycle

```text
source text
   ↓ clean / split
Book + Unit records                    books.json
   ↓ catalogue entry
Work                                    catalogue.mjs
   ↓
AuthorProfile + WorkDate                catalogue-meta.mjs
   ↓
search-index.json / Atlas / reader pages
   ↓
collection page / shelf / Atlas
   ↓
Reading + Note + Claim                  door schema
```

A text is not fully installed until it has a Work, a Book, a reader page, a search row, an Atlas author profile and a rights/provenance record. The last two are currently incomplete for most legacy works.

## 7. Invariants the code assumes

1. `Work.slug` and `Book.slug` are unique.
2. A Work has at least one Unit.
3. Unit indexes are unique within a Work.
4. Unit words are positive and sum to the Work word count.
5. Every catalogue author has an `AUTHOR_META` entry.
6. Every dated Work has a `WORK_DATES` entry with at least one source.
7. Every catalogue Unit has one search row.
8. Every catalogue Unit has a reader page.
9. Atlas works = catalogue works.
10. A Work's unit keys are stable across edits.

## 8. As-is violations

| Invariant | Current state |
|---|---|
| Work ↔ Book 1:1 | **8** catalogue works have no book record |
| Every Book is catalogued | **81** `ap-*` books are outside the catalogue |
| Every catalogue Work has a page | **7** works have no page directory; **1** orphan page (`araby`) |
| Every Work has a year | catalogue has **no year field** |
| Every Work has a collection | only **60/653** |
| Every Work has rights metadata | only **60/653** |
| Every Work has a sourced date | only **93/653** |
| Unit size is reading-sized | one unit is **210,779 words** |
| Unit keys are immutable | title is part of the runtime key |
| Claims are a class | encoded as note tags |

The **7 dead search links** are the practical consequence: search returns a unit that has no page.

## 9. Target model

The smallest normalization that removes the current ambiguity:

```text
Work
  slug (PK)
  title
  author_id
  genre
  section
  year
  collection_id
  rights_id
  text_hash
  catalogue_status        public | archive | hidden

Edition / Book
  edition_id (PK)
  work_slug (FK)
  source
  year
  text_hash
  provenance

Unit
  work_slug + index (PK)
  title
  words

Collection
  collection_id (PK)
  label
  description

Rights
  rights_id (PK)
  status                  worldwide | us-only | life-plus-50 | ...
  note
```

Then derive search, Atlas and pages from the same Work registry. Keep the 81 `ap-*` books only with `catalogue_status = archive`; do not leave them as unlabelled page-only records. Split `robbery-under-arms` into reading-sized units. Add a JSON Schema or migration file so these constraints are enforceable, not just documented.

## 10. Where the current model lives

| Model | File |
|---|---|
| Work catalogue | `lib/catalogue.mjs` |
| Book content | `rebuild-src/src/data/books.json` |
| Author/date/box | `lib/catalogue-meta.mjs`, `lib/atlas-data.mjs` |
| Search projection | `search-index.json` |
| Reading/completion | `lib/reading-state.mjs` |
| Claims | `lib/claims.mjs` |
| Accounts/sections/notes | `lib/store.mjs`, `lib/auth.mjs` |
| Atlas design narrative | `docs/canon-atlas.md` |
| Product rules | `PRODUCT.md` |

This document is the first explicit **data** ontology. `docs/canon-atlas.md` is the conceptual/design model of the Atlas, not the shared catalogue schema.
