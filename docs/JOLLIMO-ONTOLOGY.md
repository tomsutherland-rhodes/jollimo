# Jollimo — full ontology

**Working draft v0.1 · 22 December 2026**  
For discussion. This is the conceptual map; it does not change a database, a route or a label.

This draft brings together three documents that answer different questions:

- [`ONTOLOGY.md`](ONTOLOGY.md) — the original as-is description;
- [`ONTOLOGY-V2.md`](ONTOLOGY-V2.md) — the proposed three-context data model;
- [`VOCABULARY.md`](VOCABULARY.md) — the reader-facing language approved on 15 December 2026.

When this document uses a word differently from the live code, the mapping is stated. When it describes a target that does not exist yet, it says so. The code and database remain the evidence for what is live; `ONTOLOGY-V2.md` remains the detailed target schema and migration.

**Status labels used here**

- **live** — exists in the running product.
- **live, legacy shape** — the thing is real, but currently stored as another class or a tag.
- **target** — agreed direction in `ONTOLOGY-V2.md`, not yet the whole runtime.
- **derived** — computed from other facts; not an independent source of truth.
- **local** — exists only in a reader's browser until it is accepted by the server.

## 1. What Jollimo is

Jollimo is a reading place with three centres of gravity:

1. **A public shelf of texts.** A reader can find a work, open a reading unit, and read the words without the interface getting between them.
2. **A private record of reading.** The reader's time, progress, annotations and working answers belong first to that reader.
3. **A small company of readers.** A Club lets a Club Lead set reading and lets readers share interpretations, questions and challenges with a named group.

Jollimo is not a school management system, a gradebook, an advertising profile, a social network ranked by popularity, or an AI author. Its records exist to help a person read and to help a Club Lead care for reading. They do not exist to sort children.

Three commitments follow:

- **The text is an object, not a prompt.** Its words are preserved and hashed. A changed text is a new publication, not a quiet edit.
- **An interpretation is not a verdict.** An annotation, claim or challenge is something a reader proposes. A model's output is evidence about that proposal, not truth.
- **Attention is not a debt.** Reading time is recorded in order to resume and to understand a reading week, never to shame an absence. The atomic units of success are the reader's own changes of attention, not prizes.

## 2. The whole map

```text
CATALOG — what is written
  Agent ── Contribution ──> Work ──> Expression ──> Publication ──> Unit ──> Block / Asset
  Publication ──> RightsStatement, PublicationEvent
  Work ──> Subject / Collection / Lens

READING — what a reader did or made
  Account ── ReadingEvent / leaf ──> ReadingState (derived) ──> Continue reading, progress, Atlas light
  Account ── Annotation ──> Unit (through a Selector / word span)
                 ├── Reply, Helpful vote, Flag, Lift, Trace
                 ├── Definition, Definition vote, Gloss debate
                 ├── StructureMark
                 └── CheckpointResponse
  Reading Boost ──> authored GameContent ──> attempts / results ──> derived standing

LEARNING — what a Club does together
  Account <── Membership ──> Club ──> Assignment ──> Unit
  Club ──> Circle ──> CircleMembership
  Club ──> Shared field, Class board, Conversation / Message, Handout, Discourse
  Claim ── Challenge ── Verdict

ASSESSMENT — what a system or person concluded
  Judgment ──> a subject in CATALOG, READING or LEARNING
  Human ──> JudgmentReview          Human ──> Verdict / review outcome

PROJECTIONS — what the product shows
  Shelf · search · reader pages · Atlas · weekly standing · habits / heat / wrapped
  common reads · Boost leaderboard · notifications · Continue reading
```

The contexts are not separate databases morally. They are separate sources of truth. Catalog never depends on reader activity. Reading may point at Catalog IDs. Learning may point at Catalog and Reading IDs. Assessment points at a subject and never becomes its owner. A page, score or graph is rebuilt from those records; it must not become a second fact.

## 3. Catalog — the written world

| Class | What it is | Identity and current state |
|---|---|---|
| **Work** | The abstract intellectual creation — a novel, play, poem, essay. | Target identity: stable ULID. Live catalogue uses `slug`; a FRBR-lite registry sidecar now gives stable IDs. |
| **Agent** | A person, organisation or pseudonym responsible for a work. | Target: ULID. Live `Author` is a display-name key plus `AuthorProfile` metadata. |
| **Contribution** | An Agent's role in a Work or Expression: author, translator, editor, illustrator, narrator, adaptor. | Target. Live code mostly uses `work.author_id` / author name. |
| **WorkDate** | A sourced first-publication or period claim about a Work. | Live as `WORK_DATES` / catalogue meta; separate from a book record's year. |
| **Expression** | A distinct intellectual realisation: original, translation, adaptation, revision, abridgement. | Target, with a generated registry sidecar. Important for self-translations such as Tagore's English Gitanjali. |
| **Publication** *(live "Book")* | A concrete edition or manifest: Gutenberg text, scan, print, audio. Holds source, text hash, rights, edition facts and reading order. | Target identity: ULID. Live `Book` is the content-store record in `books.json`; a publication and book are currently one object in practice. |
| **RightsStatement** | A structured statement of the publication's rights position and basis. | Target. Live `books[].rights` is free text; one of the registry checks treats it as present but not yet a rich rights row. |
| **PublicationEvent** | A dated event in a publication's history, such as this edition's publication. | Target. |
| **Unit** *(UI: Part)* | A reading division of a Publication: what a reader opens as one page. Not necessarily a chapter in the bibliographic sense. | Live runtime key was `slug::index::title`; the migration now prefers stable `slug::index` and a ULID registry. Titles must not be keys. |
| **Block** | A paragraph or stanza inside a Unit, preserving the edition's line breaks. | Live in the book content. |
| **Asset** | A concrete resource: text payload, OCR artefact, audio, cover or other file. | Target. Text hashes and word counts exist in the live registry sidecar. |
| **Collection** | An editorial grouping of works, such as a regional or thematic collection. | Live as a book metadata label; target as a first-class entity. |
| **Subject / Lens / Box** | An editorial frame through which a work is viewed. `Box` is the Atlas geography. A Lens is not an objective property of the author. | Live as `AuthorProfile.box`, `region`, collection metadata and lens lists. |
| **Identifier / SlugAlias** | External authority IDs (Wikidata, VIAF, Open Library, ISBN/OCLC) and redirect aliases for changed slugs. | Target; slugs remain URL aliases, never the underlying identity. |

**The reading chain.** `Work → Expression → Publication → Unit → Block → word tokens`. A Work can have several Expressions; an Expression can have several Publications; reading order belongs to the Publication. A Unit's words are preserved by the text hash. Word indices used by annotations are offsets into that specific publication.

**The provenance chain.** `Agent → Contribution → Work`, with `RightsStatement`, `PublicationEvent`, `Identifier` and editorially chosen Collections/Lenses attached to the catalog record. The Atlas is a projection of selected catalog facts; it is not a separate canon.

**The text rule.** Never silently fix a poem, change an em-dash or replace one edition with another. Correct a typo by creating a new publication/version with a new hash. An annotation survives withdrawal or replacement: the old target remains witnessable and the reader is told that the passage moved.

## 4. People, identity and belonging

### 4.1 Roles

| Canonical term | Internal fact | Definition |
|---|---|---|
| **Reader** | `accounts.role = pupil` | A person who reads, annotates and joins a Club with a six-digit code. |
| **Club Lead** | `accounts.role = teacher` (provenance `steward` for staff) | The adult who owns a Club, sets reading and sees its shared work. |
| **Operator** | `accounts.is_operator = true` | The shelf owner who runs the service. Not a classroom role. |

`pupil`, `teacher`, `steward` and `admin` are internal or retired words, not the public ontology. An **Account** is an authentication and pen-name identity. It is not the whole person; Jollimo deliberately stores no student number, school record, guardian file or mark.

Authentication objects — `Device`, `Session`, `EnrolmentToken`, seat/steward requests — belong to identity and access. A Device can be admitted or held; a Session has a day boundary; tokens are single-use. They authorize an Account but are not part of its reading identity.

### 4.2 Club, Circle, Shared

The approved vocabulary resolution (D0) is:

- **Club** — the owned classroom container. Live table: `sections`; its owner is the Club Lead.
- **Membership** — an Account's belonging to a Club.
- **Circle** — a self-selected reader subgroup inside one Club. Live table: `clubs` (the old name was the collision).
- **Shared** — the shared annotation and Reply stream for a Unit in a Club. Live endpoint: `/field`, driven by shared annotations. It is not a container and not a Circle.

“Room” is retired. “Club” must not name the Shared feed or a Circle. The data rename is staged; this document uses the approved names for concepts and gives the live table names where they collide.

Clubs and Circles are archived, not hard-deleted by a Club Lead. Members, Assignments, messages, reading and annotations survive withdrawal from view. Only the Operator permanently removes core records.

## 5. Reading — evidence, attention and interpretation

### 5.1 Reading as recorded time

**Target classes**

```text
ReadingEvent
  account, publication, unit, leaf, kind (open | heartbeat | complete | annotate)
  seconds, position?, occurred_at, client?, idempotency_key

ReadingState (derived)
  account, publication: completion, last_unit, last_position, updated_at

LeafRequirement
  unit, leaf, words, need
```

Live reading uses `reading` rows keyed by account + unit + leaf, plus `leaf_requirements`. A capped heartbeat advances the stored seconds; `last_beat` detects gaps. **Since 27 December 2026 the client sends engaged time (`beat_v2=1`)**: visible + focused + a meaningful interaction within the previous 120 s. A visible idle tab earns at most the 120 s grace window; hidden, unfocused and sleep gaps never backfill. After the window a non-modal `Still reading? Keep counting` control starts a new segment. Old protocol ticks receive zero credit and write no `beat` event. In sequential operation each accepted `beat` event's seconds equal the actual advance of `reading.seconds`; at the leaf requirement no more countable beat rows are written. Within one server process live and offline beats share a per-reader lock and a repeated live `beat_id` is refused before writing. **This is not yet a database transaction or unique constraint**: across concurrent serverless instances a race between the id lookup and the write can still double-credit or overspend remaining need. Treat event/progress equality and the remaining-need bound as verified sequential invariants, not a concurrency guarantee, until a DB-level RPC/constraint exists. The raw record is `events` (`kind: beat`, `meta.version: 2`); this is **gated engaged time**, not proof of attention or comprehension. Pre-cutover rows are **legacy recorded visible time** and may include idle tabs. `completionFor()` divides gained leaf-seconds by required leaf-seconds and caps each leaf; **“read” is a binary status at 80%**. Atlas brightness is a separate, continuous view.

`Continue reading` is a projection: the next place suggested from this evidence. It is not an Assignment or a distinct object.

**Live heartbeat and offline heartbeat are not the same evidence.**

- `beat` — a gated engaged-time heartbeat: v2 active milliseconds, capped at 8 seconds credit, bounded by server wall-clock gap and (sequentially) the leaf's remaining need; it contributes to `reading` state and therefore progress, weekly standing, habits and wrapped views. It is not a cryptographic proof or a grade. Same-process retries with the same `beat_id` are refused; the DB-level concurrency guarantee is still open.
- `beat-offline` — a delayed, self-reported engaged-time beat carrying the original timestamp and `active_ms`. Only v2 entries are admissible; old visibility-based queued entries are confirmed and dropped with zero credit. It is capped at 8 seconds per beat and 30 minutes per Asia/Shanghai day per reader, is deduplicated by a client beat id (including the originating live `beat_id`, so a lost live response is not credited again offline), and is stored as an engagement event. It contributes to weekly and lifetime standing and to the score badge's reading-activity window alongside live reading. It does **not** change `reading.seconds`, completion/Atlas progress, or the verified `beat` total. The daily cap is serialized per reader within one process, not atomically in the database across instances.

The client keeps pending beats and notes in IndexedDB. These are local queue entries, not canonical ReadingEvents until the server accepts them. The queue is account-bound and cleared on sign-out. Heartbeat retries use the same pending-only backoff as annotations.

### 5.2 Annotation and Reply

An **Annotation** is a reader's anchored response to a passage: a body, an anchor and optional lens metadata. Live table: `notes` with no parent. A **Reply** responds to an Annotation or another Reply. `comment` is retired.

Live anchor fields are `from_word`, `to_word`, `quote` and the unit. The target `Selector` carries quote + prefix/suffix + offsets + publication text hash, following W3C Web Annotation semantics. A selector must resolve to the publication/unit it targets; if a new edition changes offsets, the reader should see that the passage moved, not lose the annotation.

Annotations have:

- a **tag family and optional subtype** — live `literature` / `argument` families and legacy flat lens tags; tags classify the reader's move, not the reader's ability;
- **visibility** — live starts private and becomes shared via the normal review flow; target makes the visibility scope explicit (`private | club | public`);
- **moderation state** — `shared`, `held_at`, `deleted_at` and related flags; held content is not evidence that a reader is bad;
- **authorship** — always an Account. An auto-kept Reading Boost line is a real Annotation with `auto = yes` and its own provenance, not model authorship.

The reading surface separates three things that can share a table today:

1. a private working annotation;
2. a shared Annotation/Reply in a Club's Shared field;
3. a moderation or review event about either.

### 5.3 Other reading acts

These are real reading-context objects, not loose “notes” in the literary sense.

| Object | Meaning |
|---|---|
| **Helpful vote** | A reader's endorsement of a shared Annotation. `value` also has other states used by the live review flow. It is not a grade of the work. |
| **Annotation vote review** | A human outcome on a vote review, separate from an AI Judgment. |
| **Flag** | A safety or quality report about content; a workflow object, not a verdict about a person. |
| **Lift** | A reader's reason for putting a thread forward as common reading. A lift makes a thread eligible; it does not rewrite its score. |
| **Trace** | A typed, evidenced connection from a thread to another text or unit. It contributes to field-local standing; it is not a claim of objective intertextuality. |
| **IntertextLink** | A reader-made link between works or units. |
| **Definition** | A reader-contributed gloss for a word in a publication/unit/club context, with language and optional CEFR level. |
| **DefinitionVote** | A reader's vote on a Definition. |
| **Gloss debate** | An argument about what a word means here, attached to the Definition that caused it; live as a tagged note. |
| **StructureMark** | A reader's marked structural feature over a word span (for example a turn or a pattern). |
| **CheckpointResponse** | A reader's private answer to a checkpoint prompt. Target is its own entity; live as a `checkpoint:` tagged private note. |
| **Reading Boost content** | Authored practice material: a target passage, choices, a correct identification and explanatory feedback. Live `game_content` plus game registry. |
| **Reading Boost attempt / result** | A reader's response to that authored practice. Its leaderboard and standing are derived projections, not reading-time evidence. |

**Field standing** is a decaying, field-local projection built from reading acts such as lifts and traces. It is not a school mark and is not interchangeable with the weekly reading/annotation/connection standing.

## 6. Learning — what a Club does together

### 6.1 Assignment

An **Assignment** (UI: reading set / reading assignment) is a Club Lead's request that a Club read a Publication/Unit span, with optional title, instructions and due window. Live table: `assignments`; the target adds explicit `unit_start/unit_end`, opens/closes, status and ownership. Assignment progress is a derived per-reader view (completion, last event, notes/claims count). There are no marks in an Assignment.

### 6.2 Claim, Challenge, Verdict

These are three different speech acts and one of the places where live storage still hides ontology:

| Class | Meaning |
|---|---|
| **Claim** | A reader's provisional, class-scoped assertion about how a text works, attached to a unit and an element from the plot/craft vocabulary. |
| **Challenge** | Another reader's reasoned objection to a Claim, with evidence. |
| **Verdict** | A human decision about a Claim: sustained, revised or rejected, with rationale and decider. A Verdict is not an AI Judgment and not a mark of a reader. |

**Live, legacy shape:** all three are stored as rows in `notes` with tags `claim:<section>:<element>`, `challenge:<section>:<element>`, `claim-verdict:...` and quarantine variants. Ordinary annotation views filter them out. Target: first-class Claim, Challenge and Verdict entities. The distinction is real even while the storage is shared.

### 6.3 Conversation and shared life

Current surfaces map to target Conversation/Message families:

| Surface | Who it is for | What it is |
|---|---|---|
| **Shared** | Club members | Shared Annotations and Replies on a Unit. |
| **Class board** | Club members; pseudonymous; not indexed | Prompts, answers, comments, votes, polls and reports. Public within one Club, not public internet. |
| **Club chat** | Club readers | Club-scoped chat. |
| **Private message thread** | Reader and Club Lead/steward | Two-way private thread, with optional quote/note context and unread state. |
| **Discourse** | Reader and steward | Voluntary long-form prompt/response; working/done states. Not homework submission. |
| **Handout** | Club or Circle | A Club Lead's additional text with source, word count, permission and acceptance state. |
| **Notification** | one Account | A server-owned delivery/read row with kind, preview and target URL. Not content itself. |
| **PushSubscription** | one Account's device | Transport endpoint for generic alerts. Not a message and never the full private body. |

Live tables include `messages`, `chat_messages`, `notifications`, `push_subscriptions`; the target unifies conversation shapes under `Conversation` + `Message` with kinds. A message may be held for safety review, read, replied to, voted on or reported; its safety state is not its author's character.

### 6.4 Circle work

Circles are reader-led, inside a Club. They have membership, an optional charter, collective texts and their own discussion/score projections (live `clubs`, `club_members`, `club_texts`, `club_scores`). A Circle's “common reads” can be computed from readers' lifts. Circle standing is a local, decaying signal, not a global leaderboard.

## 7. Assessment — evidence about a proposal

Jollimo draws a hard line between three kinds of statement:

1. **A reader's act** — reading, annotating, asking, challenging.
2. **A Judgment** — a rule, model or hybrid concludes something about an act: is this safe to share, is this gloss apt, does this answer need explaining, is this claim worth reviewing.
3. **A human decision** — a Club Lead or Operator accepts, edits, rejects, holds, publishes, sustains or overturns.

Only (1) is the reader's work. (2) is fallible evidence about it. (3) is accountable but still revisable.

**Target `Judgment`:** immutable output with subject (`subject_type`, `subject_id`), kind (`gloss`, `safety`, `checkpoint_draft`, `claim_review`, `annotation_vote`, ...), producer kind (`model | rule | hybrid`), provider/model/prompt/rule/policy versions, input hash, structured output and schema version, confidence, disposition, fallback/error marker, timestamps and optional `supersedes`.

**Target `JudgmentReview`:** a human's accept/override/reject of a Judgment. It never rewrites the Judgment. **Target `Verdict`:** a classroom decision about a Claim; it is also not a Judgment.

**Live state:** there is no single Judgment ledger yet. Automated results are spread through `events` metadata, `flags`, message audit fields, `reviews`, `messages.audit_source` and Qwen configuration. Checkpoints are private notes plus an AI draft and a human checkpoint judgment. `check-ontology.mjs` reports the Judgment invariants I21–I24 as **not modelled**. That is the largest honest gap between Jollimo's ethics and its storage.

Operating rules for the target are in `ONTOLOGY-V2.md` §7: every automated disposition must leave a Judgment; model fallback and timeout are explicit; human overrides never mutate prior Judgments; no model result is exported as ground truth; a human Verdict is never manufactured from an automated Judgment.

## 8. Projections — what Jollimo shows

These are real product objects, but they are consequences of the records above. They may be cached; they are never the place to edit the underlying fact.

| Projection | Built from | Rule |
|---|---|---|
| **Shelf / search / reader page / print** | Catalog + publication content | Public; exactly the active public Units should appear. |
| **Continue reading / completion / “read”** | ReadingState + LeafRequirements | 80% threshold for the binary read; brightness is continuous. |
| **Atlas** | Catalog + author/date/box + reading coverage | No score, rank or percentage; progress changes light, not access. |
| **Weekly standing / reading score** | Bounded reading, annotation and connection components over the week; Asia/Shanghai Monday–Sunday | A product score under a pen name, not a school mark. Reading 6.0, annotation 2.5, connection 1.5. |
| **Habits / heat / wrapped / leaderboards** | Beat events, annotations, Reading Boost results and dates | Views for reflection; no permanent trait inferred from a quiet week. |
| **Common reads / field standing / club scores** | Lifts, traces, shared annotations and replies | Field-local and decaying; not a global popularity ranking. |
| **Notifications** | Domain events and assignments | Server-owned per-account delivery/read row. |
| **Reading Boost leaderboard** | Game attempts/results | About practice; separate from reading-time evidence. |

Visibility scopes:

| Scope | Belongs there |
|---|---|
| **Public** | Catalog works/publications/units, public collection and Atlas views, public source/rights metadata. |
| **Account-private** | Reading state, private annotations, checkpoint answers, notifications and own profile. Staff access is purpose-bound and never public. |
| **Private thread** | Visible only to the reader and the Club Lead/steward in that message thread; message state is not public. |
| **Club** | Memberships, Assignments, Shared annotations/replies, Class board, Club chat, Handouts, Claim/Challenge/Verdict. |
| **Circle** | Circle membership, Circle texts and Circle-scoped discussion. |
| **Operator** | Service health, safety reports, account and Club restoration, audit records. |

Archiving and visibility are different. A withdrawn or archived object can remain evidence for a reader's history while no longer appearing in the shelf, search, Atlas or active lists. No annotated publication is hard-deleted to tidy a catalogue.

## 9. Invariants of the whole

These are the rules the target model asserts. Section 10 records where the live implementation still falls short.

1. Every public reading Unit resolves to a published Publication/Work and a rendered page.
2. A text hash identifies the exact words an annotation anchors to.
3. Work, Expression, Publication and Unit identities are stable; slugs are aliases.
4. A Unit ordinal is unique within its Publication. No key contains a mutable title.
5. Reading is evidence, not an assignment; an Assignment points at reading, not the reverse.
6. Private notes and ReadingState cannot be inferred by the public catalogue.
7. A model or rule Judgment always names its subject, producer, policy and disposition; fallback is explicit.
8. A human decision never rewrites the evidence that preceded it.
9. Only the Operator hard-deletes core records; Clubs and readers are archived.
10. Derived projections (search, Atlas, scores) are reproducible from the records and carry their source/date.
11. Local outbox entries are not server truth. Replaying one is idempotent: an annotation by account + anchor, a reading beat by client id. A different signed-in reader cannot flush another reader's queue.
12. `beat-offline` never silently becomes `beat`.

The target schema gives the testable form of these rules as I1–I24 in `ONTOLOGY-V2.md`. The conformance gate currently separates **pass**, **partial**, **fail** and **not-modelled**; a proposed entity is not treated as already true.

## 10. Where the live model still differs from the target

| Area | Live today | Target direction |
|---|---|---|
| Catalog identity | Work slugs and Book content; generated registry sidecar adds Work/Agent/Contribution/Expression/Publication/Unit ULIDs and legacy-key resolution. | One registry of identity; live joins use IDs; slugs are aliases. |
| Editions | Book ≈ Publication; most have one text. | First-class Expression and Publication; translations/revisions get their own units and hashes. |
| Rights and dates | `books` free-text/metadata, `WORK_DATES`, `AUTHOR_META`; not every work fully sourced. | Structured RightsStatement, PublicationEvent and explicit unknown dates. |
| Annotation anchor | Word range + quote + unit; selector helper with quote/offsets/hash exists. | Every annotation has a resolvable Selector tied to a text hash. |
| Claims / checkpoints / gloss debates | Note rows with reserved tags; ordinary views filter them. | Distinct Claim, Challenge, Verdict, CheckpointResponse and GlossDebate entities. |
| Club/Circle vocabulary | Approved terms, but several live tables and screens still say clubs for reader subgroups. | `sections` = Club, `clubs` = Circle in the UI and eventual schema. |
| AI decisions | Distributed across events/flags/messages/reviews/settings. | Append-only Judgment + JudgmentReview ledger. |
| Offline reading | `beat-offline` events separate from verified `reading` seconds; not shown in current verified care views. | Deliberate boundary; may gain a separately labelled view. |

The current `scripts/check-ontology.mjs` run (22 December 2026) is the snapshot: I1–I5, I7, I9–I15 and I17–I20 pass, I6/I16 page/search coverage still have gaps, I8 is partial, and I21–I24 are not modelled. Counts in the older ontology documents are historical snapshots, not ontology constants.

## 11. Open questions to settle before this stops being a draft

- How much of the FRBR-lite catalog distinction will become live relational tables, and how much stays a build-time registry? A target that exists only in a sidecar is still useful, but must be labelled as such.
- Should `beat-offline` ever be visible in teacher care views as its own line, or remain only in the engagement export?
- Does the weekly standing remain indefinitely? If so, what stops a care measure becoming a student ranking? The ontology can record a score; policy must still decide its audience.
- Which support acts are enduring classes and which are temporary UI mechanics (for example field standing, lift, trace)?
- Which AI-producing operations are in the first Judgment ledger slice, and what are their stable policy identifiers?
- Who may see a reader's private annotations or checkpoints under a safeguarding request, and how is that access itself audited?

## 12. Where to change the model

| Change | Start here |
|---|---|
| Target classes, invariants and migration | [`ONTOLOGY-V2.md`](ONTOLOGY-V2.md) |
| Historical as-is description | [`ONTOLOGY.md`](ONTOLOGY.md) |
| Reader-facing names and retired aliases | [`VOCABULARY.md`](VOCABULARY.md), [`vocabulary.yaml`](vocabulary.yaml) |
| Catalog identity and sidecar | `lib/registry.mjs`, `lib/catalogue.mjs`, `rebuild-src/src/data/books.json` |
| Reading state and completion | `lib/reading-state.mjs` |
| Claims, checkpoints, gloss debates, field actions | `lib/claims.mjs`, `lib/checkpoints.mjs`, `lib/gloss-debate.mjs`, `lib/field-game.mjs` |
| Reading evidence, including offline beats | `lib/gateway.mjs` `/beat` and `/beat-offline`, `lib/offline-beats.mjs`, `reader-outbox.js` |
| Assessment gaps and conformance | `scripts/check-ontology.mjs`, `docs/ONTOLOGY-V2.md` §7 |

This is a draft to argue with. When a decision changes a class, its visibility or its name, change this map and the machine-checked source together; otherwise the ontology becomes another stale projection.
