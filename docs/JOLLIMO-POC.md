# Jollimo — Proof of Concept (Technical)

*A quiet classroom reading room where engagement is visible without surveillance or grades. This document is the complete technical description: product, ontology, features, safeguards, infrastructure and evidence.*

## 1. What Jollimo is

Jollimo is a reading application for English classrooms. It hosts a public-domain literary catalogue, lets each student read under a pen name, and gives teachers a live desk that shows who is actually reading and what they are thinking as they read — measured by **time inside the text plus the annotations a reader leaves on it**, never by grades, completion, or page loads.

## 2. The problem

Reading is the invisible part of English. A teacher can see an essay or a test score, but not the hour a student actually spent inside a book, nor the moment a line landed. The normal substitutes — quizzes, reading logs, "did you read?" — are easy to fake and tell you nothing about the reading itself.

## 3. The engagement metric

**Engagement = reading time (heartbeats) + annotations.**

- **Reading time** is captured as heartbeat events while a reader is inside a text.
- **Annotation** is a note anchored to a specific word range, not a page position.

`read` is binary at **80% completion** (`READ_THRESHOLD = 0.8`). Completion is one signal; annotation is a separate, stronger signal. They are never conflated.

## 4. Roles and permissions

| UI term | Internal | What they can do |
|---|---|---|
| **Reader** | `accounts.role = pupil` | Sign in with a six-digit code, choose a pen name, read, annotate, reply, vote, join a Club. |
| **Club Lead** | `accounts.role = teacher`, `provenance = steward` | Own a Club, set reading, see the live desk, archive structure and readers. Never delete core data. |
| **Operator** | `accounts.is_operator` | Run the whole shelf: moderation, requests, restore, and the only permanent deletion. |

## 5. Product surface

### Reader

- Six-digit code sign-in; pen name (pseudonymous).
- Windowed word hydration; find-in-text; ESL support (student-written glosses and definitions).
- Print edition — a unit, or the whole text.
- Annotations anchored to word ranges; **shared** (class) or **private**; **replies**; **helpful votes**.
- **Claims / Challenges** — literary attention anchored to selected words.
- **Checkpoints** — a teacher prompt with an AI first-pass draft the Club Lead judges.
- Public profile (class-safe) and Reader record (staff view), split into separate URLs.

### Club Lead — Console

- **Today** dashboard, **Reading** workspace (one-click open-the-text), **People** roster, **Board**, **Reports**, **Manage**.
- Club code and invitation slips; set a reading plan; archive (not delete) Clubs, Circles and Readers.

### Operator desk

- **Overview / People / Clubs / Circles / Flags / Requests / Activity** tabs.
- Ban / unban / delete / reset password / release held devices / restore / bulk ban.
- Seat requests and deletion requests; create a Club Lead seat.

### Reports

- Weekly heat maps (Monday–Sunday), class-time vs own-time splits, participation tables, CSV export.

## 6. Data ontology — current (as-is)

Three linked universes:

```text
PUBLIC LITERARY MODEL                 READER / CLASSROOM MODEL
Collection                            Account (pupil | teacher)
    │                                     │
   Work ── Author ── AuthorProfile        ├── Membership ── Section
    │        │           │                │
   Unit      │          Box               ├── Reading ── Unit / leaf
    │        │                             ├── Note ── Unit / word span
  Block      └── WorkDate                 └── Claim (Note subtype)
                                               └── Challenge (threaded Note)
```

Key classes:

```text
Work       slug, title, author, genre (poetry|prose|play|drama), units[*]
Book       slug, title, author, year, source, rights, collection, region, units[*]
Unit       index, title, text, blocks[*], words, lines
Block      kind (paragraph|stanza), lines[*]
Author     name (natural key)
AuthorProfile  box, born, died, firstPublic, source, confidence
WorkDate   slug, year, kind (first-publication), confidence, sources
Box        slug, name, short, scope, color   (six Atlas systems)
Account    id, identifier, role, penName, provenance, active, consentBy
Section    id, teacherId, name
Membership sectionId, accountId
Reading    accountId, unit, leaf, seconds, lastBeat
Note       id, accountId, unit, fromWord, toWord, body, visibility, tag, threadId
```

Claims and Challenges are **not separate tables** — they are Note subtypes encoded in the tag (`claim:<section>:<element>`, `challenge:<section>:<element>`, `claim-verdict:…`). This is a deliberate live-class migration compromise, not a clean ontology.

Identity: a `Work` is the catalogue identity; a `Book` is the content-store record. They share a slug but are not one record. The runtime unit key is `slug::index::title`, which means **renaming a unit silently orphans notes and reading rows**.

### As-is violations (the honest inventory)

| Violation | State |
|---|---|
| Work ↔ Book 1:1 | 8 catalogue-only works; 81 `ap-*` store-only books |
| Every catalogue work has a page | 7 works with no page; 1 orphan page |
| Every work has a year / collection / rights | catalogue has no year field; only 60/653 have collection/rights |
| Every work has a sourced date | 93/653 |
| Unit size is reading-sized | one unit is 210,779 words |
| Unit keys immutable | title is part of the key |
| Claims are a class | encoded as note tags |

## 7. Data ontology — target (V2)

**FRBR-lite** with three bounded contexts, joined by explicit immutable IDs (ULIDs); slugs are URL aliases only.

```text
CATALOG   Work → Expression → Publication → Unit → Asset
READING   Account → ReadingEvent / Annotation → Publication / Unit
LEARNING  Club → Membership → Assignment → Claim → Verdict
```

Boundary rule: Catalog never depends on reader state; Reading may reference Catalog IDs but never own Catalog rows; Learning may reference Reading and Catalog but never mutate them. Search, pages, Atlas and completion are derived projections.

### Catalog context

```text
Work          id, canonical_slug, title, original_language, first_publication, status
Agent         id, kind, preferred_name, sort_name, birth, death, wikidata/viaf/openlibrary ids
Contribution  agent_id, work_id, expression_id?, role, ordinal
Expression    work_id, kind (original|translation|adaptation|revision|abridgement), language, title
Publication   expression_id, slug, publisher, place, year, format, source, rights_id, status, text_hash, ocr_status, proofread
Unit          publication_id, ordinal, title, word_count, content_asset_id, text_hash
Asset         storage_key, media_type, bytes, sha256
RightsStatement  status (public_domain|licensed|unknown), basis, jurisdictions, available_from, license_uri, confidence
PublicationEvent  publication_id, kind, date, place, publisher, confidence, source
Subject / WorkSubject / Collection / CollectionItem / Lens / WorkLens
Identifier / SlugAlias
```

### Reading context

```text
Account        id, identifier, role, pen_name, provenance, active, archived_at, archived_by, consent_by
ReadingEvent   account_id, publication_id, unit_id, kind (open|heartbeat|complete|annotate), seconds, position, occurred_at, idempotency_key
ReadingState   account_id, publication_id, completion, last_unit_id, last_position   (derived)
Annotation     account_id, publication_id, unit_id, body, visibility (private|club|public), thread_id, deleted_at
Selector       annotation_id, quote, prefix, suffix, start_offset, end_offset, text_hash
IntertextLink  from_publication_id, from_unit_id?, to_work_id, to_unit_id?, note, status
Notification / AttentionEvent / AtlasClearance
```

Selectors follow **W3C Web Annotation** semantics (`TextQuoteSelector`, `TextPositionSelector`, `TextHash`). If a publication changes, the annotation is kept and flagged "this passage moved", never lost.

### Learning context

```text
Club             id, name, owner_account_id, status (active|archived), archived_at, archived_by
Membership       club_id, account_id, role (reader|club_lead), status (active|left), joined_at, left_at
Circle           id, club_id, name, charter, status, archived_at, archived_by        (current table: clubs)
CircleMembership circle_id, account_id, role (host|member), joined_at, left_at
Assignment       club_id, publication_id, unit_start, unit_end, title, instructions, opens_at, due_at, status (draft|open|closed|archived)
Claim            club_id, assignment_id?, publication_id, unit_id, annotation_id?, element, status (provisional|challenged|settled|withdrawn)
Challenge        claim_id, account_id, argument, evidence_id?, status (open|upheld|rejected)
Verdict          claim_id, verdict (sustained|revised|rejected), rationale, decided_by, decided_at
Conversation / Message
```

### Invariants (I1–I20)

Examples: every Work has ≥1 Expression; every Publication has ≥1 Unit; every Annotation selector resolves to its Publication/Unit; no hard delete of a Publication with ReadingEvents or Annotations; no slug reused across entity types; no unit key contains a mutable title; the 81 `ap-*` books carry explicit `status=archive`.

### Current → V2 mapping

| Current | V2 |
|---|---|
| `catalogue.slug` | `Work.id` + `canonical_slug` |
| `catalogue.author` | `Agent` + `Contribution(role=author)` |
| `catalogue.units` / `books.units` | `Unit` under `Publication` |
| `books.rights` | `RightsStatement` |
| `books.collection` | `CollectionItem` |
| `notes` word offsets | `Annotation` + `Selector` |
| `notes.tag = claim:*` | `Claim` |
| `sections.teacher_id` | `Club.owner_account_id` |
| `clubs` | `Circle` |
| `reading` rows | `ReadingEvent` + `ReadingState` |

Migration is phased (snapshot → catalog registry → rights/dates/collections → reading anchors → learning → projections), dual-writes throughout, and rollback is "read the legacy projection" — annotations are never reverse-migrated.

## 8. Vocabulary / language layer

The data model and the words are separate. The canonical terms:

```text
Club       = the owned classroom container (sections)
Circle     = the reader-led subgroup inside a Club (clubs)
Club Lead  = the adult owner
Shared     = the shared annotation/reply stream (/field)
Annotation / Reply   (comment is retired)
Text / Part          (Work / Unit in the UI)
Public profile / Reader record   (split URLs)
```

Decisions approved 15 December 2026: **D0** Club = container, Circle = subgroup, Room retired; **D1** retire "comment", use Annotation/Reply; **D2** Text/Part in the UI; **D3** split Public profile and Reader record.

### Archive is the Club Lead's delete

A Club Lead never destroys core data. "Delete" in the UI **archives**:

| Action | Effect | Operator |
|---|---|---|
| Delete a Club | archived; memberships/assignments/messages/reading kept | Restore |
| Delete a Circle | inactive; members and annotations kept | Restore |
| Delete a Reader | account archived, membership ended, sessions revoked; reading/notes/messages kept | Restore |

Only the Operator permanently deletes records.

## 9. Reading & annotation model

- Words are hydrated in windows; a word is the stable anchor, so annotations survive typography changes.
- A reader's note carries `from_word`/`to_word` (the current model) and will carry a full `Selector` (quote + prefix/suffix + offsets + text hash) in V2.
- Annotations are soft-deleted; they survive publication withdrawal.

## 10. Assessment & recognition

- **Reading gate**: "read, no note" is a flag to the teacher, not a punishment.
- **Standing**: a weekly score bounded 0–10; peer notes and claims count, but no grades are stored.
- **Claims / Challenges / Verdicts**: a claim anchors a literary element to a passage; a challenge disputes it; a verdict settles it.
- **Checkpoints**: the teacher writes a prompt, an AI drafts a first pass, the teacher judges it.
- **Helpful votes**: peer endorsement of a shared annotation.

## 11. Safeguards

- **Auth**: identifiers are HMAC-SHA256 of a six-digit code (the database cannot be reversed into pupil numbers); passwords are argon2id; one uniform error for wrong code/password/unenrolled (no oracle); sessions end at end-of-day; a second device is **held** for the teacher, never a silent kick.
- **Privacy**: pen names only; the name↔pen-name key stays with the teacher; no school marks, student numbers or photos are stored.
- **Safety**: shared annotations are screened automatically for self-harm, threats, bullying and personal details before they reach the class; a hit raises a flag and can hold the note for the Club Lead.
- **Moderation**: flags, held notes, address bans (by hash, surviving account deletion).
- **Data rights**: deletion requests require steward approval then operator execution; JSON/CSV export of a reader's own notes and reading.
- **Consent**: `consent_by` records who confirmed enrolment.

## 12. Infrastructure & operations

- **Runtime**: Vercel serverless (`api/[...path].js`), pinned to `sin1` (Singapore) to sit beside the database.
- **Data**: Supabase PostgREST, `door` schema, `ap-southeast-1`, pooled connections.
- **Static content**: generated reader pages (`book/<slug>/<unit>/`) and search index.
- **Deploy**: git deploy hook; release audit gate.
- **Health**: `/health?deep=1` performs a real DB write (catches PostgREST/connection stalls).
- **Monitoring**: GitHub Actions live monitor (every 5 minutes); local worker/monitor loop.

## 13. Catalogue

- **712 works**, **5,030 reading units**, **158 author pages**.
- Genres: poetry 588 · prose 75 · play 46 · drama 3; ~9.33M words.
- Collections: African public domain (18), World Anglophone Open Texts (42), uncategorised (593).
- Atlas: six systems (Great Britain, North America, Africana, Oceana, Near East, World); brightness reflects reading progress, never access.

## 14. Evidence from live use

A real 16-student AP Literature class, over 12 days:

- **2,230 minutes** of reading; **77%** during class, **23%** on the students' own time.
- **376 annotations** across **24** texts.
- A Sunday: two students read independently — one spent **76 minutes** in *Frankenstein* late into the evening; the other worked through *A Midsummer Night's Dream* and *Frankenstein*.
- Weekday heat map: activity concentrated Monday–Tuesday (971 + 786 minutes), collapsing mid-week, with a small Sunday bump.

## 15. Roadmap

1. Migrate to the three-context V2 ontology (phased, dual-write).
2. Turn the 20 invariants into automated tests (`pnpm check:ontology`).
3. Emit standards at the edges (Schema.org JSON-LD, W3C Publication Manifest, W3C Web Annotation, xAPI) without making them runtime dependencies.
4. Split oversized units (e.g. `robbery-under-arms`, 210,779 words) to reading size.

## 16. Definition of done

```text
0 catalogue-only works · 0 unlabelled store-only works · 0 dead search links · 0 orphan pages
100% public works with rights + date status + collection/lens
100% units with stable IDs and text hashes
100% notes with quote + position + hash selectors
100% claims with lifecycle · 100% assignments resolvable
all routes 200 or explicit 410/withdrawn · all invariants automated
```

*Until then, `docs/ONTOLOGY.md` is the honest as-is model; `docs/ONTOLOGY-V2.md` is the target, not a claim that it is already built.*
