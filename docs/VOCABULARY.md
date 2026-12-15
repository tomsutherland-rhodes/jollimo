# Jollimo vocabulary map

**Status:** approved by Tom, 15 December 2026. Implementation staged.  
**Machine-readable source:** [docs/vocabulary.yaml](vocabulary.yaml).

This is the **language layer**, not the data model. The data model already has two documents:

- [ONTOLOGY.md](ONTOLOGY.md) — current as-is model.
- [ONTOLOGY-V2.md](ONTOLOGY-V2.md) — proposed three-context target (Catalog / Reading / Learning).

The vocabulary map answers a different question: **what do we call each thing when we talk to readers, Club Leads, the Operator, and each other?**

## The collision to resolve first

`ONTOLOGY-V2.md` uses **Club** for the owned classroom container; it maps `sections.teacher_id` to `Club.owner_account_id`. Current code and UI have three other uses of the word:

| Use today | What it currently means |
|---|---|
| **Room** | the container a Club Lead owns (`sections`) |
| **Club** | a self-selected reader subgroup (`clubs`) |
| **Club tab** in the reader panel | the shared annotation feed (`/field`) |
| **Club Lead** | the adult owner (`teacher` / `steward`) |

That is the ontology problem. One word names three concepts, and the adult role is not what the reader Clubs are.

### Adopted resolution — Option A

```text
Club       = the owned classroom container (aligns with ONTOLOGY-V2)
Circle     = the reader-led subgroup currently stored in clubs
Club Lead  = the adult who owns a Club
Shared     = the shared annotation/Reply stream (currently /field)
Room       = retired UI word for Club
```

This is coherent: a **Club Lead** leads a **Club**; Readers form **Circles** inside it. It keeps `ONTOLOGY-V2.md` intact. It requires current UI/data called **Clubs** (the reader subgroups) to become **Circles**.

The alternative is Option B: keep reader **Clubs**, rename the owned container **Room**, and change `ONTOLOGY-V2.md` from Club to Room. That keeps today's reader-Club feature and changes the target data model instead.

**Approved:** Option A. The interface rename is staged: Shared/Annotation language first, then Club/Circle container language, then Text/Part and the profile-URL split.

## Canonical map

| ID | Reader / UI term | Data mapping | Definition | Do not call it |
|---|---|---|---|---|
| ROLE_READER | Reader | `accounts.role = pupil` | Person who reads, annotates and joins a Club with a six-digit code. | pupil, student in UI |
| ROLE_CLUB_LEAD | Club Lead | `accounts.role = teacher`, `provenance = steward` | Adult who owns a Club and sets Assignments. | teacher, steward in UI |
| ROLE_OPERATOR | Operator | `accounts.is_operator` | Shelf owner who runs the service. | super admin, master, admin in UI |
| CLUB | Club *(Option A)* | `sections`; `ONTOLOGY-V2 Club` | Owned classroom container. | Room, group, class, section |
| CIRCLE | Circle *(Option A)* | `clubs`; new V2 concept | Self-selected Reader subgroup inside one Club. | Club |
| SHARED_FIELD | Shared | `/field`; `notes.shared` | Shared Annotation/Reply stream for one Unit in a Club. | Club, class field |
| ASSIGNMENT | Reading assignment | `assignments`; `ONTOLOGY-V2 Assignment` | Unit set by a Club Lead for a Club. | reading |
| READING_PLAN | Reading plan | the active Assignments of one Club | The set of current Assignments. | reading |
| READING_PROGRESS | Reading progress | `reading`; `ONTOLOGY-V2 ReadingEvent`/`ReadingState` | Recorded time and position in a Unit. | reading, assignment |
| WORK | Text | `books.json` / CATALOGUE; `ONTOLOGY-V2 Work` | Catalogue entry (book, play, poem, essay). | book in mixed-genre UI |
| UNIT | Part | `book/<slug>/<n>/`; `ONTOLOGY-V2 Unit` | Reading unit of a Work/Publication. | chapter, section |
| ANNOTATION | Annotation | `notes` without parent; `ONTOLOGY-V2 Annotation` | Reader's anchored response to a Unit. | note, comment |
| REPLY | Reply | `notes` with parent/thread; `ONTOLOGY-V2 Annotation.thread_id` | Response to an Annotation or Reply. | comment |
| HELPFUL_VOTE | Helpful vote | `votes.value = 1` | Endorsement of a shared Annotation. | upvote, score |
| MODERATION_FLAG | Flag | `flags` | Safety/quality marker on content. | comment |
| PRIVATE_READING_PAGE | My reading | `/profile` | The signed-in Reader's private page. | profile |
| PUBLIC_PROFILE | Public profile | `/reader?id` for classmates | Class-safe Reader view. | reader detail |
| READER_RECORD | Reader record | staff `/reader?id`, `/console/<id>` | Staff/operator view of a Reader. | public profile |
| CONSOLE | Console | `/console` | Club Lead's desk. | admin |
| OPERATOR_DESK | Operator desk | `/operator` | Operator's shelf-wide desk. | super admin studio |

## Relationship map

```mermaid
flowchart TD
  Operator[Operator] -->|runs| Club
  ClubLead[Club Lead] -->|owns| Club
  Reader[Reader] -->|ClubMembership| Club
  Reader -->|CircleMembership| Circle
  Club --> Circle
  Club --> Assignment
  Assignment --> Unit
  Unit --> Work
  Reader --> ReadingProgress
  ReadingProgress --> Unit
  Reader --> Annotation
  Annotation --> Unit
  Annotation --> Reply
  Annotation --> HelpfulVote
  Annotation --> Flag
  Club --> SharedField
  SharedField --> Annotation
  Club --> MessageThread
  Club --> BoardThread
  Reader --> PublicProfile
  Operator --> OperatorDesk
```

## Language rules we can both follow

1. **Use IDs when a sentence is ambiguous.** Say “CLUB” or “CIRCLE”, then the UI label.
2. **UI copy uses only canonical terms.** Internal table names may stay legacy and are mapped in the YAML.
3. **`Reading` is not a noun alone.** Say **Reading assignment**, **Reading plan**, or **Reading progress**.
4. **`Comment` is retired.** Use **Annotation** for the anchored response and **Reply** for a response. “Top comments” should become **Top annotations**.
5. **`Note` is internal only.** The public word is **Annotation**.
6. **`Club` is never the shared feed.** The reader-panel switch should be **Shared / Mine**, not **Club / Mine**.
7. **`Club` is never a Reader subgroup under Option A.** That is a **Circle**.
8. **No silent synonyms.** A new synonym goes into the YAML as `legacy` or is rejected.
9. **A new feature starts with a vocabulary delta.** “What new concept, or what changed meaning?”
10. **Both of us ratify a term before it changes the interface.** After that, docs, UI, code and tests move together.

## Archive is the Club Lead's delete

When a Club Lead deletes interface structure, the product **archives** it; it does not erase it.

| Club Lead action | Effect | Operator control |
|---|---|---|
| Delete a Club | `archived_at` / `archived_by` set; Club leaves the active console and reader lists. Memberships, Assignments, messages and reading are kept. | Restore the Club. |
| Delete a Circle | Circle becomes inactive and leaves the active Circles list. Members and annotations are kept. | Restore the Circle. |
| Delete a Reader | Reader account becomes inactive and archived; memberships end and sessions are revoked. Reading, annotations, messages and history are kept. | Restore the Reader account. |

Only the Operator permanently removes core records. There is no Club Lead hard-delete of people or reading data.

## How the map is maintained

- `docs/vocabulary.yaml` is the source of truth for terms, IDs, mappings and decisions.
- `docs/VOCABULARY.md` is the human-readable view.
- `docs/ONTOLOGY.md` and `docs/ONTOLOGY-V2.md` remain the data-model documents.
- Each vocabulary change has an ID and a decision record; no UI string changes until the decision is accepted.
- Later we can add a small `tests/vocabulary.test.mjs` that fails if forbidden UI labels appear, and a generated glossary page for the Operator desk.

## Decisions — approved 15 December 2026

- **D0:** Option A — Club = container, Circle = subgroup. `Room` is retired.
- **D1:** Retire `comment`; use **Annotation** and **Reply**. Public “Top comments” becomes **Top annotations**.
- **D2:** Use **Text** for Work and **Part** for Unit in the UI.
- **D3:** Split **Public profile** and **Reader record** into separate URLs.

Implementation is staged: Shared/Annotation labels first; then Club/Circle language; then Text/Part; then the profile split.
