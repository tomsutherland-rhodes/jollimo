# Jollimo ontology v2

**Status:** proposed · 2026-12-13  
**Supersedes as target:** `docs/ONTOLOGY.md` (the as-is model)  
**Scope:** catalogue, reading, classroom data and the automated assessments made about them.  
**Non-goal:** full FRBR/RDA, OWL reasoning, or a general-purpose library system.

> **Language layer:** [docs/VOCABULARY.md](VOCABULARY.md) maps these data entities to the words we use with readers, Club Leads and the Operator. **Club** is the owned container; the reader-led **Circle** is a separate concept added below (approved 15 December 2026).

## 0. Decision

Adopt **FRBR-lite** with three domain contexts plus a cross-cutting assessment ledger:

```text
CATALOG   Work → Expression → Publication → Unit → Asset
READING   Account → ReadingEvent / Annotation → Publication / Unit
LEARNING  Club → Membership → Assignment → Claim → Verdict
ASSESSMENT Judgment → subject reference → producer / policy   (cross-cutting)
```

Use immutable IDs. Use slugs only as URL aliases. Put units under **Publication**, never under Work. Keep the public catalogue, the reading experience and the classroom as separate schemas joined by explicit IDs. Automated judgments never become a fourth source of truth: they are append-only evidence that references those entities.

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
11. **Judgments are evidence, not facts.** Record the producer, policy, input and output; never overwrite the subject or an earlier judgment.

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

The cross-cutting **ASSESSMENT** ledger sits beside these contexts. It records
automated judgments about their objects, but it does not own or mutate any of
them:

```text
ASSESSMENT   Judgment -> subject reference (Catalog / Reading / Learning)
```

### Boundary rule

- **Catalog** never depends on reader state.
- **Reading** may reference Catalog IDs, never own Catalog rows.
- **Learning** may reference Reading annotations and Catalog IDs, never mutate them.
- **Assessment** may reference IDs from any context, never own or mutate them.
- Only the owning context applies a disposition; a **Verdict** remains a human classroom decision and is never synthesized from a Judgment.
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
  consent_mode       self | guardian | school | unknown?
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
  tag                text
  subtype            text?         -- e.g. literature/theme, argument/thesis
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

Reader annotation taxonomy (phase 6 first pass): `tag` may name an annotation
family (`literature` or `argument`), with an optional `subtype` scoped to that
family. Existing Jollimo lens tags remain valid legacy tags with no subtype.

### 5.4 IntertextLink

```text
IntertextLink
  id, from_publication_id, from_unit_id?, to_work_id, to_unit_id?
  created_by, note, status, created_at
```

### 5.5 Peripheral reading objects

These support the reading context but are not part of the literary graph:

```text
Notification
  id, account_id, kind, object_type, object_id, read_at?, created_at

AttentionEvent
  id, account_id, publication_id, unit_id, seconds, occurred_at

AtlasClearance
  id, account_id, lens_id, gateway_work_id, attention_seconds, created_at

CheckpointResponse
  id                 ulid PK
  account_id         uuid FK Account
  publication_id     ulid FK Publication
  unit_id            ulid FK Unit
  prompt_key         text
  prompt             text
  response           text
  created_at         timestamptz
  updated_at         timestamptz
  deleted_at         timestamptz?
  UNIQUE(account_id, unit_id, prompt_key)
```

CheckpointResponse is the reader's private answer to a checkpoint prompt.
Teacher acceptance/override/rejection is an assessment decision (the
`JudgmentReview` path), not an edit to the reader's response. The final
teacher-facing checkpoint judgment still needs a decision — see open question 7.

Authentication objects (`Device`, `Session`, `EnrolmentToken`) belong to the identity/auth context and are referenced only by `account_id`.

### 5.6 Reading support entities

These support the current reader experience and are part of the same ontology,
not legacy exceptions. They keep UUID identity where the current row IDs are
already UUIDs; core entities remain ULIDs.

```text
Definition
  id                    uuid PK
  publication_id        ulid FK Publication
  unit_id               ulid FK Unit?
  club_id               uuid FK Club?
  word                  text
  language              text
  cefr                  text?
  body                  text
  example               text?
  quote                 text?
  contributor_account_id uuid FK Account?
  active                boolean
  created_at            timestamptz

DefinitionVote
  id                    uuid PK
  definition_id         uuid FK Definition
  account_id            uuid FK Account
  value                 integer       -- -1 | 0 | 1
  created_at            timestamptz
  UNIQUE(definition_id, account_id)

AnnotationVote
  id                    uuid PK
  annotation_id         ulid FK Annotation
  account_id            uuid FK Account
  value                 smallint      -- -1 | 0 | 1
  reason                text?
  restatement           text
  q                     numeric?
  created_at            timestamptz
  updated_at            timestamptz

AnnotationVoteReview                      -- human outcome; not an AI Judgment
  id                    uuid PK
  annotation_vote_id    uuid FK AnnotationVote
  outcome               upheld | failed
  note                  text?
  reviewed_by           uuid FK Account
  created_at            timestamptz

AnnotationLift
  id                    uuid PK
  annotation_id         ulid FK Annotation
  account_id            uuid FK Account
  reason                text
  created_at            timestamptz

AnnotationTrace
  id                    uuid PK
  account_id            uuid FK Account
  source_annotation_id  ulid FK Annotation
  target_publication_id ulid FK Publication
  target_unit_id        ulid FK Unit?
  relation              text
  evidence              text?
  status                text
  created_at            timestamptz

StructureMark
  id                    uuid PK
  publication_id        ulid FK Publication
  unit_id               ulid FK Unit
  kind                  text
  from_word, to_word    integer
  quote                 text?
  label                 text?
  account_id            uuid FK Account?
  active                boolean
  created_at            timestamptz

LeafRequirement
  unit_id               ulid FK Unit
  leaf                  integer
  words                 integer
  need                  real
  PRIMARY KEY (unit_id, leaf)

LeafState                                  -- derived projection
  account_id            uuid FK Account
  unit_id               ulid FK Unit
  leaf                  integer
  seconds               integer
  last_beat             timestamptz?
  PRIMARY KEY (account_id, unit_id, leaf)

GameContent
  id                    text PK
  kind                  text
  publication_id        ulid FK Publication
  unit_id               ulid FK Unit?
  slug                  text
  body                  jsonb
  published             boolean
  version               integer
  updated_at            timestamptz
```

`AnnotationVoteReview` is a human decision about a vote. A Qwen vote-review
proposal lives in `assessment.judgment` with subject type `annotation_vote`.
`LeafState` is a projection from `ReadingEvent` and `LeafRequirement`; it is
not an independent source of truth. `Standing` is a decaying field-local
projection kept as a support read model; it is not a source-of-truth ontology
table.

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

MembershipHistory
  id                 uuid PK
  club_id            uuid FK Club
  account_id         uuid FK Account
  role               reader | club_lead
  joined_at          timestamptz
  left_at            timestamptz?
  UNIQUE(club_id, account_id, joined_at)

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
  id                 ulid PK
  club_id            uuid FK Club
  kind               thread | private | class_chat | ...
  publication_id     ulid FK Publication?
  unit_id            ulid FK Unit?
  context_annotation_id ulid FK Annotation?
  context_quote      text?
  visibility         text
  created_by         uuid FK Account
  created_at         timestamptz

ConversationParticipant
  conversation_id    ulid FK Conversation
  account_id         uuid FK Account
  role               text
  PRIMARY KEY (conversation_id, account_id)

Message
  id                 ulid PK
  conversation_id    ulid FK Conversation
  account_id         uuid FK Account
  body               text
  read_at            timestamptz?
  held               boolean
  kind               text          -- message | private_message | class_chat | discourse_prompt | discourse_response | board_answer | board_comment
  state              text?         -- discourse working | done
  created_at         timestamptz
  deleted_at         timestamptz?

MessageVote                       -- support entity for votes on Learning messages
  id                 uuid PK
  message_id         ulid FK Message
  account_id         uuid FK Account
  value              smallint        -- -1 | 0 | 1
  reason             text?
  restatement        text
  q                  numeric?
  created_at         timestamptz
  updated_at         timestamptz
```

The Qwen audit of a message belongs in `assessment.judgment`; `held` and
`read_at` are message state. A private reader/steward thread and a class chat
are both Conversations with different `kind` values. Discourse prompts and
responses are also Conversations, with `Conversation.kind = discourse`.

### 6.5 Classroom support entities

```text
CircleText
  circle_id          uuid FK Circle
  publication_id     ulid FK Publication
  added_by           uuid FK Account?
  added_at           timestamptz
  PRIMARY KEY (circle_id, publication_id)

Handout
  id                 uuid PK
  club_id            uuid FK Club?      -- current section_id
  circle_id          uuid FK Circle?    -- current club_id
  created_by         uuid FK Account?
  title, source, body text
  words              integer
  permission         boolean
  accepted_at        timestamptz?
  created_at         timestamptz
  archived_at        timestamptz?
```

## 7. Assessment context: AI judgment ledger

The three domain contexts describe what exists and what readers and clubs do.
They do not record what a model or rule concluded about those objects. Qwen
currently classifies glosses, screens annotations and messages, drafts
checkpoint feedback and can contribute to claim moderation. Those decisions
are spread across `events.meta`, `flags`, `messages.audit`,
`messages.audit_source` and `settings`; they are not one queryable,
reproducible ledger.

This is also a data-packaging requirement. A downstream consumer must be able
to distinguish a Qwen proposal, a rule fallback and a human decision without
reverse-engineering application-specific `meta` strings.

### 7.1 Decision

Add a cross-cutting **ASSESSMENT** context. It references objects owned by
CATALOG, READING and LEARNING and never owns or mutates them.

```text
ASSESSMENT   Judgment -> subject reference -> producer / policy
```

- A **Judgment** is one immutable output from one producer invocation.
- A producer is a model, a rule set, or a hybrid. A rule result that stands
  after a model timeout or failure is still a Judgment; record
  `fallback = true`.
- The owning context applies the disposition (publish, hold, flag, propose,
  ...). A Judgment records what was decided and what was done; it is not a
  second source of truth for the subject.
- A classroom **Verdict** is not a Judgment. Human review of a Judgment is a
  separate `JudgmentReview`; no review rewrites an earlier Judgment.

### 7.2 Judgment and JudgmentReview schema

```text
Judgment
  id                     ulid PK
  subject_type           annotation | message | claim | checkpoint | ...
  subject_id             text (uuid/ulid; validated by the application)
  kind                   gloss | safety | checkpoint_draft | claim_review | ...
  producer_kind          model | rule | hybrid | unknown (legacy only)
  provider               text?             -- e.g. qwen
  model                  text?             -- e.g. qwen3.8-flash
  model_version          text?
  prompt_version         text?
  prompt_hash            sha256?
  rule_version           text?
  policy_version         text              -- thresholds and decision policy
  input_hash             sha256
  output                 jsonb
  output_schema_version  text
  confidence             numeric?          -- 0..1
  disposition            published | held | flagged | proposed | no_action | error
  held_reason            text?             -- gloss | review | policy reason
  fallback               boolean
  latency_ms             integer?
  error_code             text?
  occurred_at            timestamptz
  created_at             timestamptz
  supersedes             ulid? FK Judgment

JudgmentReview
  id                     ulid PK
  judgment_id            ulid FK Judgment
  reviewer_id            uuid FK Account
  decision               accept | override | reject
  note                   text?
  created_at             timestamptz
```

`subject_type` + `subject_id` is a polymorphic reference validated by the
application. The subject stays in its owning context. A Judgment never copies
the subject body; `input_hash` plus the subject reference is the replay
handle. A short excerpt needed to explain a decision can live in `output`,
bounded and producer-authored.

Subject types initially in scope:

- `annotation` - Reading; a shared reader annotation.
- `message` - Learning; a conversation or chat message.
- `claim` - Learning; a claim under discussion.
- `annotation_vote` - Reading; a vote on an annotation, including a Qwen review
  proposal. The human outcome is `reading.annotation_vote_review`, not a second
  Judgment.
- `checkpoint` - a reader checkpoint response (Reading `CheckpointResponse`).
  Phase 6 target DDL includes the table. Current checkpoints are private notes
  behind a `checkpoint:` tag, so the migration must create CheckpointResponse
  rows rather than silently treating them as annotations. The teacher's final
  checkpoint judgment is still open question 7.

### 7.3 Operating rules

1. Every automated output that can affect reader-visible state creates a
   Judgment before or with the state change. The two-phase note flow saves the
   annotation first; review then writes the Judgment and changes visibility.
2. A timed-out or unavailable model still produces a rule or hybrid Judgment
   with `fallback = true` and an `error_code`; it never disappears from the
   audit trail.
3. Policy versions are immutable. Change the model, prompt, thresholds or rule
   set and a new `policy_version` is required.
4. Human overrides are `JudgmentReview` rows plus a new action in the owning
   context. They never mutate the original Judgment, an annotation, or a
   classroom Verdict.
5. A Judgment is evidence, not a fact or a human verdict. Exports must keep
   its producer, policy, confidence, fallback state and disposition attached.
6. A Judgment stores no credentials or secrets and does not duplicate full
   reader body text; use the subject reference and `input_hash`.

### 7.4 Packaging and downstream dependence

An assessment snapshot is a separately versioned export:

```text
manifest.json
  contract               jollimo.judgments
  schema_version         e.g. 1.0
  generated_at           timestamptz
  source_commit          git revision
  policy_versions        { moderation, gloss, checkpoint_draft, ... }
  counts                 { judgments, reviews, by_kind }
  sha256                 { judgments.jsonl, judgment_reviews.jsonl }
judgments.jsonl
judgment_reviews.jsonl
```

Subject tables are exported separately and joined by immutable ID. Settings,
API keys, model endpoints and access-control data are never part of the
snapshot. A snapshot is append-only; a later snapshot may add or supersede
Judgments but must not silently rewrite an earlier exported row.

Downstream consumers may use a Judgment as evidence only when they keep its
producer, policy, confidence, fallback flag and disposition. They must not
turn it into a human Verdict or present it as ground truth. Replaying a
Judgment requires the policy version, prompt/rule version and `input_hash`;
model nondeterminism is expected, so store both the recorded output and the
replay conditions.

### 7.5 Current data mapping

| Current record | Target Judgment |
|---|---|
| `events.kind = note-review` (`meta.note`, `meta.state`, `meta.source`) | `kind = gloss` or `safety`; subject = annotation; disposition from `state`; `source = rules` is rule, `rules+qwen` is hybrid |
| `events.kind = checkpoint-draft` (`meta.checkpoint`, provider, output) | `kind = checkpoint_draft`; subject = checkpoint; `output` holds the bounded draft fields |
| `flags` | safety Judgment for an annotation; `flags.reviewed_by` becomes a `JudgmentReview` |
| `messages.audit` / `audit_source` | safety Judgment for a message when model or rule produced the audit; a human `steward-announcement` is not a Judgment |
| `settings.moderation_model`, `settings.qwen_*` | policy/model configuration snapshot; not a Judgment |
| `reviews` | Qwen proposal rows (`reviewed_by` null) become an `annotation_vote` Judgment; human outcome rows become `reading.annotation_vote_review` |
| `verdicts` | existing human classroom decisions; not Judgments |

Legacy mapping must be honest: today some `note-review` events record
`source` only when a note is published; gloss holds have no producer. Backfill
those as `producer_kind = unknown` and flag them for review. Do not infer a
model decision that is not recorded.

## 8. Identity, versioning and deletion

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

## 9. Standards profile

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
| AI/provenance metadata | [W3C PROV-O](https://www.w3.org/TR/prov-o/) | export-only model, policy and input provenance |

**Do not make any of these a runtime dependency.** Export them; keep the internal schema simple.

## 10. Invariants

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
I21  Every automated disposition on an Annotation, Message, Claim or Checkpoint
     has an append-only Judgment with subject, kind, producer and policy.
I22  Every model-backed Judgment records provider, model, prompt/policy
     version, input hash, structured output and confidence; fallback and
     timeout are explicit.
I23  Human Verdicts and JudgmentReview decisions are separate from Judgments;
     neither mutates an earlier Judgment.
I24  Every Judgment resolves to an existing subject and never mutates that
     subject or its owning context.
```

## 11. Current → v2 mapping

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
| `notes.tag = claim:*` | `Claim` | migrate tags |
| `notes.tag = challenge:*` | `Challenge` | migrate thread IDs |
| `sections.teacher_id` | `Club.owner_account_id` | rename in public language only |
| `clubs` | `Circle` | reader subgroup inside a Club |
| `club_members` | `CircleMembership` | host/member, joined_at |
| `reading` rows | `ReadingEvent` + `ReadingState` | dual-write |
| `ap-*` books | `Work(status=archive)` | unlisted |
| `araby` orphan page | map to `Work(araby)` or remove | no orphan |
| 7 catalogue-only works | create Publication or withdraw | no dead search |

## 12. Migration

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

### Phase 4.5 — Assessment ledger (1 day)

- Create `Judgment` and `JudgmentReview`.
- Backfill from `events` (note-review, checkpoint-draft), `flags` and
  `messages.audit`. Where the producer is not recorded, use
  `producer_kind = unknown`; do not infer a model decision.
- Dual-write every new model or rule decision that affects a disposition.
- Export `judgments.jsonl`, `judgment_reviews.jsonl` and a manifest.

**Done when:** every new automated disposition has a Judgment; a sample can be
replayed from policy version and input hash; classroom Verdicts remain separate.

### Phase 5 — Projections and standards (1 day)

- Rebuild search, pages, Atlas and collection pages from the registry.
- Emit schema.org `Book` JSON-LD.
- Emit W3C Publication Manifest per publication.
- Export annotations in W3C shape.
- Add `pnpm check:ontology` to CI.

**Done when:** all invariants I1–I24 pass; search/page/Atlas counts are derived, not hand-maintained.

### Phase 6 — Single live ontology (after shadow rehearsal)

- Review and sign off on `migrations/phase6/001_target_schema.sql` and
  `migrations/phase6/002_support_schema.sql`.
- Write the ID/key migration program and its split-row transforms; rehearse
  both migrations in a shadow database, then backfill and dual-write from
  `door`.
- Cut reads over to `catalog`, `reading`, `learning` and `assessment`; retire
  the `migrations/phase0/ids.json` runtime sidecar and the as-is `ONTOLOGY.md`.
- Keep authentication/session/device infrastructure outside the ontology.

**Done when:** the target schemas are the source of truth, the invariant gate
runs against live target tables, and there is one ontology document. Applying
the cutover requires a snapshot and explicit approval.

### Rollback

- Keep `legacy_*` columns until Phase 5 acceptance.
- Dual-write until projections match.
- No destructive deletes; use `withdrawn`.
- Snapshot before each phase.
- Rollback is “read legacy projection”; never reverse-migrate annotations.

## 13. Risks and non-goals

| Risk | Mitigation |
|---|---|
| Over-modelling | FRBR-lite only; no Item/RDA |
| Migration pauses live classes | dual-write, no route changes until Phase 3 |
| Rights mistakes | `unknown` default; no inferred PD |
| Notes lost | quote + hash selectors; never hard-delete |
| 81 `ap-*` pages become public | explicit archive status and noindex |
| Unit titles break keys | ULIDs; title is label only |
| Too many standards | export only; internal schema remains small |
| AI judgment mistaken for a classroom verdict | Judgment is evidence only; keep human Verdicts and JudgmentReviews separate |
| Model drift or timeout | record provider, model, prompt/policy version and `fallback`; keep the rule path |
| Judgment export leaks reader text or secrets | subject reference + input hash; bounded output; exclude settings and credentials |

**Non-goals:** OWL reasoning, SPARQL endpoint, full RDA, multi-tenant school SIS, storing school marks, replacing Supabase, real-time streaming.

## 14. Open questions

1. **Expression now or later?** Recommended now: the corpus already contains self-translations and adaptations.
2. **Rights per Publication or Work?** Per Publication; a print edition and a digital edition can differ.
3. **Collections vs Lenses:** Collections are curated reading paths; Lenses are Atlas placements. Keep both.
4. **Club vs Section:** public label `Club`; internal table may remain `sections` to avoid a migration.
5. **Do we store full text in Postgres?** No; Unit metadata + Asset pointer. Text stays in the reader build.
6. **One database or four schemas?** One database, four schemas (`catalog`, `reading`, `learning`, `assessment`) with explicit IDs is enough at this scale. The assessment schema is the cross-cutting judgment ledger.
7. **Teacher checkpoint judgment:** CheckpointResponse is now a first-class Reading target (Phase 6 DDL). Where does the teacher's final checkpoint decision live — JudgmentReview, a separate checkpoint verdict, or another Learning entity?
8. **Judgment payload retention:** keep structured output and bounded excerpts, or also retain raw prompts/model responses in a restricted audit store? Recommended: structured output + input hash; raw prompts only where policy requires.
9. **Policy registry:** export immutable policy versions with the judgment snapshot (recommended), or also store policy rows in the database?
10. **Event migration:** how do current `events` rows split across `reading.reading_event`, `assessment.judgment` and infrastructure audit by kind?
11. **Reading history:** current `reading` rows are per-leaf aggregates; how do we reconstruct `ReadingEvent` history and publication-level `ReadingState`?
12. **Derived read models:** do `club_scores` and `standing` become materialized tables, views, or recompute-on-read projections?
13. **Selector offsets:** convert current word offsets to character offsets, or support a word-offset selector mode?
14. **Legacy Qwen vote-review proposals:** reviews with `reviewed_by` null were overwritten by the old update flow; mark them unknown, or recover whatever proposal text still remains?
15. **Discourse notes — resolved in the phase 6 draft:** `discourse_prompt`, `discourse_working`, `discourse_done`, `board_answer` and `board_comment` notes map to Conversation(kind=discourse) and Message(kind/state), not passage annotations.
16. **Removed-work orphans — resolved in the phase 6 draft:** `araby` is retained as a withdrawn Work/Publication/Unit so live notes, definitions, readings, claims and verdicts keep their referents. It is not shown on the public shelf.
17. **Membership history — resolved in the phase 6 draft:** target Membership remains current-state; `learning.membership_history` stores join/leave history. Current source rows can all be retained.
18. **Account consent — resolved in the phase 6 draft:** `Account.consent_mode` stores the explicit consent mode (`self`, `guardian`, `school`, `unknown`); `consent_by` remains an Account reference. Current `self` values are no longer forced into a UUID.

## 15. Minimal JSON shapes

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

```json
{
  "judgment": {
    "id": "01J...",
    "subject": { "type": "annotation", "id": "01J..." },
    "kind": "safety",
    "producer": {
      "kind": "hybrid",
      "provider": "qwen",
      "model": "qwen3.8-flash",
      "model_version": "2026-12-16",
      "prompt_version": "moderation-1",
      "prompt_hash": "sha256:...",
      "rule_version": "rules-1"
    },
    "policy_version": "moderation-2026-12-16.1",
    "input_hash": "sha256:...",
    "output": {
      "categories": ["threat"],
      "rationale": "The text names a direct threat."
    },
    "output_schema_version": "1",
    "confidence": 0.97,
    "disposition": "flagged",
    "held_reason": "review",
    "fallback": false,
    "latency_ms": 842,
    "occurred_at": "2026-12-16T09:17:41.064Z",
    "created_at": "2026-12-16T09:17:41.100Z",
    "supersedes": null
  }
}
```

## 16. Definition of done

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
100% automated dispositions with an append-only Judgment (producer + policy + input hash)
0 classroom Verdicts stored or exported as Judgments
all routes 200 or explicit 410/withdrawn
all invariants automated
```

Until then, `docs/ONTOLOGY.md` remains the honest as-is description. This document is the target, not a claim that the target is already built.
