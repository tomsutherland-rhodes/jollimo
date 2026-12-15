# Jollimo ontology v2

**Status:** proposed · 2026-12-13  
**Supersedes as target:** `docs/ONTOLOGY.md` (the as-is model)  
**Scope:** catalogue, reading and classroom data.  
**Non-goal:** full FRBR/RDA, OWL reasoning, or a general-purpose library system.

> **Language layer:** [docs/VOCABULARY.md](VOCABULARY.md) maps these data entities to the words we use with readers, Club Leads and the Operator. **Club** is the owned container; the reader-led **Circle** is a separate concept added below (approved 15 December 2026).

## 0. Decision

Adopt **FRBR-lite** with three bounded contexts:

```text
CATALOG   Work → Expression → Publication → Unit → Asset
READING   Account → ReadingEvent / Annotation → Publication / Unit
LEARNING  Club → Membership → Assignment → Claim → Verdict
```

Use immutable IDs. Use slugs only as URL aliases. Put units under **Publication**, never under Work. Keep the public catalogue, the reading experience and the classroom as separate schemas joined by explicit IDs.

This is deliberately smaller than FRBR/LRM. It adds only the distinctions Jollimo actually needs:

- a work can have translations and revisions → **Expression**
- a work can have a Gutenberg text, an OCR scan and a print edition → **Publication**
- reading divisions differ by publication → **Unit under Publication**
- reading and classroom activity are events/annotations, not properties of the work

## 1. Why the current model is not enough

| Current issue | Consequence |
|---|---|
| `Work` owns `Unit` | editions cannot have different reading orders |
| `Work.slug` and `Book.slug` are joined by convention | 8 catalogue-only, 81 store-only records |
| slug is identity | URL changes break joins |
| `unitKey = slug::index::title` | title edits orphan notes and reading rows |
| `Book` owns rights, collection, region | four lifecycles in one row |
| rights are free text | no jurisdiction query |
| date is a year on a book | Atlas dated 93/653 |
| Atlas box is on the author | one editorial lens per author |
| claims are note tags | no lifecycle, challenge or verdict |
| no `Assignment` | class reading is not modelled |
| notes use word offsets only | notes do not survive edition changes |

The inventory should make these states visible. The ontology should make them **unrepresentable**.

## 2. Principles

1. **Identity before labels.** A ULID is identity; a slug is a route.
2. **Editions are real.** A text is not an abstract work.
3. **Reading order belongs to a publication.**
4. **Metadata is structured, not prose.** Rights, dates, collections and identifiers.
5. **Public and private are separate graphs.** No classroom rows on Work.
6. **Events are immutable; state is a projection.**
7. **Standards at the edges.** Internal schema first; export JSON-LD, manifests and annotations.
8. **Soft delete and withdraw.** Never delete something a reader has annotated.
9. **No title in a key.**
10. **One source of truth per fact.** Everything else is derived.

## 3. Context map

```text
┌──────────────────────── CATALOG ────────────────────────┐
│                                                         │
│  Agent ── Contribution ── Work ── WorkSubject ── Subject │
│                             │                           │
│                          Expression                     │
│                             │                           │
│                         Publication ── RightsStatement  │
│                          │      │                       │
│                       Unit      PublicationEvent        │
│                          │                              │
│                        Asset                            │
│                                                         │
│  Collection ── CollectionItem ── Work                   │
│  Lens ── WorkLens ── Work                               │
│  Identifier ── any catalog entity                       │
└─────────────────────────────────────────────────────────┘
              │ publication_id / unit_id
              ▼
┌──────────────────────── READING ────────────────────────┐
│  Account ── ReadingEvent ── Publication / Unit          │
│     │                                                   │
│     ├── Annotation ── Selector                          │
│     │        └── Sketch (text-anchored freehand)        │
│     ├── ReadingState (projection)                       │
│     └── IntertextLink                                   │
└─────────────────────────────────────────────────────────┘
              │ account_id / club_id
              ▼
┌──────────────────────── LEARNING ───────────────────────┐
│  Club ── Membership ── Account                          │
│    │                                                    │
│    ├── Assignment ── Publication / Unit                 │
│    ├── Claim ── Challenge ── Verdict                    │
│    └── Conversation ── Message                          │
└─────────────────────────────────────────────────────────┘
```

### Boundary rule

- **Catalog** never depends on reader state.
- **Reading** may reference Catalog IDs, never own Catalog rows.
- **Learning** may reference Reading annotations and Catalog IDs, never mutate them.
- A derived layer (search, pages, Atlas, completion) can be rebuilt from these three.

## 4. Catalog context

### 4.1 Work

The abstract intellectual creation.

```text
Work
  id                 ulid PK
  canonical_slug     text unique
  title              text
  original_language  bcp47
  first_publication  date?          -- display/query cache
  status             public | archive | withdrawn
  created_at         timestamptz
  updated_at         timestamptz
```

Rules:

- `status = archive` is for the 81 `ap-*` records; they are not public catalogue works.
- `status = withdrawn` keeps annotations and redirects.
- No `author` string, no `units`, no `rights`, no `collection` on Work.

### 4.2 Agent and Contribution

```text
Agent
  id                 ulid PK
  kind               person | organisation | pseudonym
  preferred_name     text
  sort_name          text
  birth              date?
  death              date?
  wikidata_id        text?
  viaf_id            text?
  openlibrary_id     text?

Contribution
  id                 ulid PK
  agent_id           ulid FK Agent
  work_id            ulid FK Work
  expression_id      ulid FK Expression?
  role               author | translator | editor | illustrator | narrator | adaptor
  ordinal            integer
```

Pseudonyms are Agents. Do not flatten “George Eliot” into “Mary Ann Evans” without an explicit pseudonym relation.

### 4.3 Expression

A distinct intellectual realisation.

```text
Expression
  id                 ulid PK
  work_id            ulid FK Work
  kind               original | translation | adaptation | revision | abridgement
  language           bcp47
  title              text
  date               date?
  derived_from       ulid FK Expression?
```

Use this for:

- *Gitanjali* as Tagore’s English self-translation.
- *Indian Home Rule* as Gandhi’s English self-rendering.
- future translations and classroom abridgements.

If Jollimo never adds translations, Expression still prevents “edition” from carrying language and adaptation.

### 4.4 Publication

A manifest publication: Gutenberg file, IA scan, print edition, audio edition.

```text
Publication
  id                 ulid PK
  expression_id      ulid FK Expression
  slug               text unique
  publisher          text?
  place              text?
  year               integer?
  format             text | epub | pdf | audio | print
  source             text?
  source_url         text?
  rights_id          ulid FK RightsStatement
  status             active | superseded | withdrawn
  text_hash          sha256
  ocr_status         none | raw | corrected
  proofread          boolean
  created_at         timestamptz
  updated_at         timestamptz
```

The current `Book` fields map here:

| Current | V2 |
|---|---|
| `books.slug` | `Publication.slug`; add `Work` mapping |
| `books.year` | `PublicationEvent` (this edition) + `Publication.year` cache |
| `books.source` | `Publication.source` + provenance row |
| `books.rights` | `RightsStatement` |
| `books.collection` | `CollectionItem` |
| `books.region` | `Subject` (`scheme='region'`) and/or `WorkLens` |
| `books.units` | `Unit` under this Publication |

### 4.5 Unit and Asset

```text
Unit
  id                 ulid PK
  publication_id     ulid FK Publication
  ordinal            integer
  title              text
  word_count         integer
  content_asset_id   ulid FK Asset
  text_hash          sha256
  UNIQUE(publication_id, ordinal)

Asset
  id                 ulid PK
  storage_key        text
  media_type         text
  bytes              bigint
  sha256             sha256
```

Rules:

- Stable key is `unit.id`, **not** `slug::ordinal::title`.
- `ordinal` is the reading order.
- Editing text creates a new Publication or a new Asset + hash; it does not silently mutate a Unit readers have annotated.
- Target unit size: 3,000–8,000 words. Split `robbery-under-arms` (210,779 words).

### 4.6 RightsStatement

```text
RightsStatement
  id                 ulid PK
  status             public_domain | licensed | unknown
  basis              life_plus_50 | life_plus_70 | publication_plus_95 | ...
  jurisdictions      text[]        -- ISO 3166-1 alpha-2
  available_from     date?         -- e.g. UK/EU 2039
  license_uri        text?         -- CC / rightsstatements.org URI
  source             text?
  confidence         verified | probable | unknown
  note               text?
```

Queries become possible:

```text
works readable in GB where status = public_domain and available_from is null
works readable in US but not GB
works whose term expires before 2035
```

Never infer “public domain” from a missing value. `unknown` is a valid state.

### 4.7 PublicationEvent

```text
PublicationEvent
  id                 ulid PK
  publication_id     ulid FK Publication
  kind               first_publication | this_edition | translation | reissue
  date               date
  place              text?
  publisher          text?
  confidence         verified | probable | unknown
  source             text?
  checked_at         timestamptz
```

`Work.first_publication` is a cache; the event is the fact. Atlas dates come from `first_publication` events only.

### 4.8 Subject, Collection, Lens

```text
Subject
  id, scheme, label, parent_id?

WorkSubject
  work_id, subject_id

Collection
  id, slug, title, kind (shelf | course | canon), description, visibility

CollectionItem
  collection_id, work_id, ordinal, note, added_by

Lens
  id, label, scope, color, description

WorkLens
  work_id, lens_id, weight, source
```

- A work can be in many collections and many lenses.
- “African public domain” and “World Anglophone” are Collections.
- “Africana”, “World”, “Great Britain” are Lenses, not author facts.
- An author can appear in multiple lenses.

### 4.9 Identifier and SlugAlias

```text
Identifier
  id, entity_type, entity_id, scheme, value, url?, confidence
  UNIQUE(scheme, value)

SlugAlias
  slug, entity_type, entity_id, is_canonical
  UNIQUE(slug, entity_type)
```

Use `Identifier` for ISBN, OCLC, Wikidata, VIAF, Open Library, Gutenberg ebook number. Use `SlugAlias` for redirects.

## 5. Reading context

### 5.1 Account

Account is identity, not a reader profile.

```text
Account
  id                 uuid PK
  identifier         text unique
  role               pupil | teacher
  pen_name           text?
  provenance         school | outside | ...
  active             boolean
  archived_at        timestamptz?      -- Club Lead archive; Operator restore
  archived_by        uuid?             -- Club Lead account
  consent_by         uuid?
  created_at         timestamptz
```

Public language: **reader**, **club lead**. Internal role remains `teacher`.

### 5.2 ReadingEvent and ReadingState

```text
ReadingEvent
  id                 ulid PK
  account_id         uuid FK Account
  publication_id     ulid FK Publication
  unit_id            ulid FK Unit
  kind               open | heartbeat | complete | annotate
  seconds            integer
  position           jsonb?
  occurred_at        timestamptz
  client             text?
  idempotency_key    text unique

ReadingState                         -- derived projection
  account_id, publication_id
  completion         numeric
  last_unit_id       ulid?
  last_position      jsonb?
  updated_at
```

`completion` is derived from capped seconds per leaf. `read` remains binary at 80%. Atlas brightness is a separate projection.

### 5.3 Annotation and Selector

```text
Annotation
  id                 ulid PK
  account_id         uuid FK Account
  publication_id     ulid FK Publication
  unit_id            ulid FK Unit
  body               text
  visibility         private | club | public
  thread_id          ulid?
  created_at         timestamptz
  deleted_at         timestamptz?

Selector
  annotation_id      ulid PK/FK
  quote              text
  prefix             text
  suffix             text
  start_offset       integer
  end_offset         integer
  text_hash          sha256
```

Use W3C Web Annotation semantics:

- `TextQuoteSelector` (quote + prefix + suffix)
- `TextPositionSelector` (start/end)
- `TextHash` to detect edition mismatch

Word offsets alone are not enough. If the publication changes, keep the annotation and show “this passage moved” rather than losing it.

### 5.4 Sketch (text-anchored freehand)

A freehand drawing pinned to a passage, not to pixels. The reader stays a
reflowable DOM text; the sketch is the whiteboard ink, and the ink is stored
relative to the passage so it follows reflow, font-size changes and edition
swaps instead of being lost to them.

```text
Sketch
  id                 ulid PK
  annotation_id      ulid FK Annotation   -- visibility, thread and account live on Annotation
  selector_id        ulid FK Selector     -- the passage anchor (quote + offsets + text_hash)
  strokes            jsonb                -- drawing, in a local frame relative to the anchor
  created_at         timestamptz
  updated_at         timestamptz
```

Rule — **relative, never absolute.** A stroke is a list of points in a local
coordinate frame whose origin is the anchored span's first-word box. The
renderer projects those points onto the span's *current* bounding box at paint
time. Absolute canvas coordinates are a derived render cache and are never
persisted.

The sketch reuses the same W3C selectors as §5.3 — `TextQuoteSelector`,
`TextPositionSelector` and `TextHash`. Its `text_hash` must equal the unit's
`text_hash`; on drift the sketch is shown as “this passage moved” next to its
annotation, not silently re-placed on the wrong words.

Rationale: a reader that is itself a fixed-layout canvas (the PDF model) would
lose text selection, search and accessibility. Keep the text in the DOM and
make the ink text-anchored instead — the drawing is a projection of the anchor,
so reflow re-anchors it for free.

### 5.5 IntertextLink

```text
IntertextLink
  id, from_publication_id, from_unit_id?, to_work_id, to_unit_id?
  created_by, note, status, created_at
```

### 5.6 Peripheral reading objects

These support the reading context but are not part of the literary graph:

```text
Notification
  id, account_id, kind, object_type, object_id, read_at?, created_at

AttentionEvent
  id, account_id, publication_id, unit_id, seconds, occurred_at

AtlasClearance
  id, account_id, lens_id, gateway_work_id, attention_seconds, created_at
```

Authentication objects (`Device`, `Session`, `EnrolmentToken`) belong to the identity/auth context and are referenced only by `account_id`.

## 6. Learning context

### 6.1 Club and Membership

```text
Club                                 -- internal table may remain sections
  id                 uuid PK
  name               text
  owner_account_id   uuid FK Account
  status             active | archived
  archived_at        timestamptz?      -- Club Lead archive; Operator restore
  archived_by        uuid?             -- Club Lead account
  created_at         timestamptz

Membership
  id                 uuid PK
  club_id            uuid FK Club
  account_id         uuid FK Account
  role               reader | club_lead
  status             active | left
  joined_at          timestamptz
  left_at            timestamptz?
```

### 6.1.1 Circle and CircleMembership

Approved 15 December 2026. A Circle is a self-selected group of readers inside
one Club. It is what the current `door.clubs` table becomes; it is not the
owned Club container.

```text
Circle                              -- current table: clubs
  id                 uuid PK
  club_id            uuid FK Club
  name               text
  charter            text?
  status             active | archived
  archived_at        timestamptz?      -- Club Lead archive; Operator restore
  archived_by        uuid?             -- Club Lead account
  created_at         timestamptz

CircleMembership                    -- current table: club_members
  circle_id          uuid FK Circle
  account_id         uuid FK Account
  role               host | member
  joined_at          timestamptz
  left_at            timestamptz?
```

### 6.2 Assignment

This is the missing core class.

```text
Assignment
  id                 ulid PK
  club_id            uuid FK Club
  publication_id     ulid FK Publication
  unit_start         integer
  unit_end           integer
  title              text
  instructions       text?
  opens_at           timestamptz?
  due_at             timestamptz?
  created_by         uuid FK Account
  status             draft | open | closed | archived
  created_at         timestamptz
```

`AssignmentProgress` is a derived view per reader:

```text
completion, last_event_at, notes_count, claims_count, status
```

Do not store marks in this table. Jollimo does not store school marks.

### 6.3 Claim, Challenge, Verdict

```text
Claim
  id                 ulid PK
  club_id            uuid FK Club
  assignment_id      ulid FK Assignment?
  publication_id     ulid FK Publication
  unit_id            ulid FK Unit
  annotation_id      ulid FK Annotation?    -- the evidence passage
  element            text                   -- plot/craft vocabulary
  status             provisional | challenged | settled | withdrawn
  created_by         uuid FK Account
  created_at         timestamptz
  settled_at         timestamptz?

Challenge
  id                 ulid PK
  claim_id           ulid FK Claim
  account_id         uuid FK Account
  argument           text
  evidence_id        ulid FK Annotation?
  status             open | upheld | rejected
  created_at         timestamptz

Verdict
  id                 ulid PK
  claim_id           ulid FK Claim
  verdict            sustained | revised | rejected
  rationale          text
  decided_by         uuid FK Account
  decided_at         timestamptz
```

Element vocabulary remains `PLOT_ELEMENTS` and `CRAFT_ELEMENTS`, but as a `ClaimElement` table or enum with labels, not a tag string.

### 6.4 Conversation and Message

```text
Conversation
  id, club_id, publication_id?, unit_id?, visibility, created_by, created_at

Message
  id, conversation_id, account_id, body, created_at, deleted_at?
```

## 7. Identity, versioning and deletion

| Concern | Rule |
|---|---|
| Public URL | `/book/{publication_slug}/{unit.ordinal}/` |
| Stable identity | ULID on Work, Expression, Publication, Unit, Annotation, Assignment, Claim |
| Slug changes | `SlugAlias` + 301 |
| Text changes | new Publication or new Asset; never silent mutation |
| Reading events | immutable |
| Annotations | soft delete; survive publication withdrawal |
| Withdraw work | status `withdrawn`; routes show notice, not 404 |
| Archive `ap-*` | Work `status=archive`; not search/Atlas/shelf |
| Orphan page | must either map to a Work or be removed |

## 8. Standards profile

| Concern | Standard | Use |
|---|---|---|
| Public book metadata | [Schema.org Book / CreativeWork](https://schema.org/Book) | JSON-LD on public pages, `sameAs` |
| Reading order | [W3C Publication Manifest](https://www.w3.org/TR/pub-manifest/) / Readium | manifest, `readingOrder`, resources |
| Notes | [W3C Web Annotation](https://www.w3.org/TR/annotation-model/) | target/selector/body |
| Rights | [rightsstatements.org](https://rightsstatements.org/) + local term table | machine-readable rights URIs |
| Bibliographic model | [FRBR-LRM](https://www.ifla.org/publications/node/11240) / [BIBFRAME](https://www.loc.gov/bibframe/) | conceptual reference, not full implementation |
| Cultural aggregation | [Europeana EDM](https://pro.europeana.eu/page/edm-documentation) | if Jollimo ever aggregates external collections |
| Learning events | [xAPI](https://xapi.com/) / Caliper | actor-verb-object reading events |
| Class roster | LTI 1.3 / OneRoster | import only; do not store school data |
| Authority IDs | Wikidata, VIAF, Open Library, ISBN/OCLC | `Identifier` + `sameAs` |

**Do not make any of these a runtime dependency.** Export them; keep the internal schema simple.

## 9. Invariants

The migration is not done until these are automated tests.

```text
I1   Every Work has ≥1 Expression.
I2   Every Expression has ≥1 Publication.
I3   Every Publication has ≥1 Unit.
I4   Unit ordinal is unique within Publication.
I5   Every Unit has a text hash and word count matching its Asset.
I6   Every public Work resolves to a Publication and every Unit to a page.
I7   Every public Work has a RightsStatement.
I8   Every public Work has a known date status; unknown is allowed but explicit.
I9   Every catalogue author is an Agent with a Contribution.
I10  Every Work's author set is derived from Contributions, not a string.
I11  Every Annotation selector resolves to the Publication/Unit it targets.
I12  Every Assignment references an existing Publication/Unit.
I13  Every Claim references an Assignment/Publication/Unit and an element.
I14  Every Challenge references a Claim; every Verdict references a Claim.
I15  No hard delete of a Publication with ReadingEvents or Annotations.
I16  Search contains exactly the active public Units.
I17  Atlas contains exactly the public Works.
I18  No slug is reused across entity types.
I19  No unit key contains a mutable title.
I20  The 81 `ap-*` books have explicit `status=archive`; they are not silently public.
I21  Every Sketch references an Annotation and a Selector that resolves to its Publication/Unit (as I11).
```

## 10. Current → v2 mapping

| Current | v2 target | Action |
|---|---|---|
| `catalogue.slug` | `Work.id` + `Work.canonical_slug` | mint ULID; keep slug alias |
| `catalogue.title` | `Work.title` | direct |
| `catalogue.author` | `Agent` + `Contribution(role=author)` | split names |
| `catalogue.units` | move to `Publication` | do not keep on Work |
| `books.slug` | `Publication` + `Work` link | reconcile 8/81 |
| `books.units` | `Unit` under Publication | mint unit ULIDs |
| `books.year` | `PublicationEvent` + cache | split first/this edition |
| `books.rights` | `RightsStatement` | parse 60; mark rest unknown |
| `books.collection` | `CollectionItem` | many-to-many |
| `books.region` | `Subject(region)` / `WorkLens` | not an author box |
| `AUTHOR_META.box` | `WorkLens` | many-to-many |
| `AUTHOR_META.born/died` | `Agent` | authority IDs |
| `WORK_DATES` | `PublicationEvent(first_publication)` | 93 current |
| `notes` word offsets | `Annotation` + `Selector` | generate quote from current text |
| (new) freehand sketches | `Sketch` + text-anchored `Selector` | ink relative to the anchor; no legacy |
| `notes.tag = claim:*` | `Claim` | migrate tags |
| `notes.tag = challenge:*` | `Challenge` | migrate thread IDs |
| `sections.teacher_id` | `Club.owner_account_id` | rename in public language only |
| `clubs` | `Circle` | reader subgroup inside a Club |
| `club_members` | `CircleMembership` | host/member, joined_at |
| `reading` rows | `ReadingEvent` + `ReadingState` | dual-write |
| `ap-*` books | `Work(status=archive)` | unlisted |
| `araby` orphan page | map to `Work(araby)` or remove | no orphan |
| 7 catalogue-only works | create Publication or withdraw | no dead search |

## 11. Migration

### Phase 0 — freeze and snapshot (0.5 day)

- Snapshot `catalogue.mjs`, `books.json`, Atlas metadata, search index, notes/readings.
- Mint ULIDs in a sidecar map; do not touch live keys.
- Freeze unit titles and slugs during migration.

**Done when:** every catalogue/book/unit has a sidecar ID and a reversible mapping.

### Phase 1 — Catalog registry (2–3 days)

- Create `Work`, `Agent`, `Contribution`, `Expression`, `Publication`, `Unit`, `Asset`.
- Import 653 catalogue + 726 books into one registry.
- Reconcile the 8 catalogue-only and 81 `ap-*` records.
- Mark `ap-*` archive; create Publications for the 7 dead catalogue works or withdraw them from public search.

**Done when:** 0 catalogue-only, 0 unlabelled store-only, every public unit has a page. No front-end changes yet.

### Phase 2 — Rights, dates, collections, lenses (1–2 days)

- Parse the 60 corpus rights into `RightsStatement`.
- Mark the other 593 as `unknown` and queue review.
- Convert `WORK_DATES` to `PublicationEvent`.
- Convert collections and regions to `CollectionItem` / `WorkLens`.
- Add authority identifiers for the 123 authors where available.

**Done when:** 100% of public works have a rights row (even if `unknown`), a date status, and at least one collection/lens decision.

### Phase 3 — Reading anchors (2 days)

- Dual-write reading events.
- Generate `Selector` rows from existing word offsets: exact quote + prefix/suffix + offsets + text hash.
- Add `publication_id` and `unit_id` to notes/readings.
- Keep legacy unit keys in a compatibility column.

**Done when:** a sample of 100 notes round-trips to the same passage; notes survive a simulated edition swap; old routes 301.

### Phase 4 — Learning (2–3 days)

- Create `Club`, `Membership`, `Assignment`.
- Migrate claim/challenge tags into real rows.
- Add `Verdict`.
- Derive assignment progress from reading events.

**Done when:** every claim has a status; every assignment resolves to a publication/unit; a club lead can see progress without reading raw notes.

### Phase 5 — Projections and standards (1 day)

- Rebuild search, pages, Atlas and collection pages from the registry.
- Emit schema.org `Book` JSON-LD.
- Emit W3C Publication Manifest per publication.
- Export annotations in W3C shape.
- Add `pnpm check:ontology` to CI.

**Done when:** all invariants I1–I21 pass; search/page/Atlas counts are derived, not hand-maintained.

### Rollback

- Keep `legacy_*` columns until Phase 5 acceptance.
- Dual-write until projections match.
- No destructive deletes; use `withdrawn`.
- Snapshot before each phase.
- Rollback is “read legacy projection”; never reverse-migrate annotations.

## 12. Risks and non-goals

| Risk | Mitigation |
|---|---|
| Over-modelling | FRBR-lite only; no Item/RDA |
| Migration pauses live classes | dual-write, no route changes until Phase 3 |
| Rights mistakes | `unknown` default; no inferred PD |
| Notes lost | quote + hash selectors; never hard-delete |
| 81 `ap-*` pages become public | explicit archive status and noindex |
| Unit titles break keys | ULIDs; title is label only |
| Too many standards | export only; internal schema remains small |

**Non-goals:** OWL reasoning, SPARQL endpoint, full RDA, multi-tenant school SIS, storing school marks, replacing Supabase, real-time streaming.

## 13. Open questions

1. **Expression now or later?** Recommended now: the corpus already contains self-translations and adaptations.
2. **Rights per Publication or Work?** Per Publication; a print edition and a digital edition can differ.
3. **Collections vs Lenses:** Collections are curated reading paths; Lenses are Atlas placements. Keep both.
4. **Club vs Section:** public label `Club`; internal table may remain `sections` to avoid a migration.
5. **Do we store full text in Postgres?** No; Unit metadata + Asset pointer. Text stays in the reader build.
6. **One database or three schemas?** One database, three schemas (`catalog`, `reading`, `learning`) with explicit IDs is enough at this scale.

## 14. Minimal JSON shapes

```json
{
  "work": {
    "id": "01J...",
    "slug": "dubliners",
    "title": "Dubliners",
    "status": "public",
    "authors": [{ "agent_id": "01J...", "role": "author" }]
  },
  "publication": {
    "id": "01J...",
    "work_id": "01J...",
    "expression_id": "01J...",
    "slug": "dubliners",
    "year": 1914,
    "rights_id": "01J...",
    "text_hash": "sha256:..."
  },
  "unit": {
    "id": "01J...",
    "publication_id": "01J...",
    "ordinal": 1,
    "title": "Part 1",
    "word_count": 5842,
    "text_hash": "sha256:..."
  },
  "annotation": {
    "id": "01J...",
    "account_id": "uuid",
    "publication_id": "01J...",
    "unit_id": "01J...",
    "selector": {
      "quote": "The Sisters",
      "prefix": "",
      "suffix": " An Encounter",
      "start": 0,
      "end": 11,
      "text_hash": "sha256:..."
    },
    "visibility": "club"
  }
}
```

```json
{
  "assignment": {
    "id": "01J...",
    "club_id": "uuid",
    "publication_id": "01J...",
    "unit_start": 1,
    "unit_end": 3,
    "due_at": "2026-12-20T12:00:00Z",
    "status": "open"
  },
  "claim": {
    "id": "01J...",
    "assignment_id": "01J...",
    "unit_id": "01J...",
    "element": "rising",
    "status": "provisional"
  }
}
```

## 15. Definition of done

```text
0 catalogue-only works
0 unlabelled store-only works
0 dead search links
0 orphan pages
100% public works with rights + date status + collection/lens
100% units with stable IDs and text hashes
100% notes with quote + position + hash selectors
100% claims with lifecycle
100% assignments resolvable to publication/unit
all routes 200 or explicit 410/withdrawn
all invariants automated
```

Until then, `docs/ONTOLOGY.md` remains the honest as-is description. This document is the target, not a claim that the target is already built.
