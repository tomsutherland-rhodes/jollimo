# Jollimo inventory

**Snapshot:** 2026-12-13, after Phase 1 consolidation.  
**Rule:** one public catalogue. No duplicate title/author pairs. No external exam-board branding.

## 1. Surface counts

| Layer | Unit | Count |
|---|---:|---:|
| Public catalogue | works | **712** |
| Public catalogue | authors | **151** |
| Public catalogue | reading units | **5,030** |
| Public catalogue | words | **9,328,098** |
| Book store | books | **721** |
| Book store | reading units | **5,039** |
| Book store | words | **9,328,524** |
| Search index | units | **5,030** |
| Atlas | works | **712** |
| Atlas | authors / systems | **151 / 6** |
| Atlas | dated / undated | **620 / 92** |
| Public page directories | books | **712** |
| Archived duplicate books | not public | **9** |

## 2. Collections

Only two curated collections remain:

| Collection | Works | Units | Words |
|---|---:|---:|---:|
| African public domain | 18 | 208 | 900,006 |
| World Anglophone Open Texts | 42 | 381 | 2,140,465 |
| Uncategorised catalogue | 652 | 4,441 | 6,287,627 |

The added public-domain works are ordinary catalogue entries, not a separate collection.

## 3. Integrity

```text
duplicate public (title, author) pairs    0
duplicate public slugs                    0
catalogue works with no book              0
public books with no catalogue entry      0
catalogue works with no page              0
page directories with no catalogue work   0
dead search links                         0
archived duplicate book records           9
```

All eight legacy fragments and all duplicate works are out of the public catalogue. No exam-board prefix remains in a public slug or page path.

## 4. Genres

```text
poetry      588
prose        75
play         46
drama         3
```

`poetry` is still the catalogue default in some legacy paths; treat it as a schema artefact, not an exact literary classification.

## 5. Dates

```text
Atlas dated works     620
Atlas undated works    92
verified dates         93
probable dates        527
```

Book years exist for most works, but catalogue Works still do not carry a year field. Atlas dates are the authority.

## 6. Rights

```text
Book-store labels      136
Book-store unlabelled  585
Public catalogue labels 136
```

The 76 added works carry `Public domain in the US`. Jurisdiction-specific terms have not been independently reviewed. No exam-board name appears in any rights label.

## 7. Unit shape

```text
median unit          438 words
largest unit         210,779 words
largest record       robbery-under-arms / unit 1 / Complete text
```

`robbery-under-arms` is still one huge unit and needs splitting.

## 8. What is still missing

- No stable publication/unit IDs wired into the reader or notes; the Phase 0 sidecar is historical.
- No normalized rights enum; rights remain free text.
- No publication-level date/provenance entity.
- No `collection`, `region`, `section`, `year` or `text_hash` on catalogue Works.
- Historical runtime unit references have no current target.
- Some added texts still contain source front matter.
- No assignment or claim entity yet.

## 9. Phase links

- [Phase 1 record](PHASE1.md)
- [Phase 0 freeze](PHASE0.md) — historical snapshot; its validator fails by design after Phase 1.
- [Ontology v2 target](ONTOLOGY-V2.md)
- [As-is ontology](ONTOLOGY.md)
