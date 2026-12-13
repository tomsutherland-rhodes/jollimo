# Jollimo inventory

**Snapshot:** 2026-12-13, after Phase 1 consolidation.  
**Rule:** one public catalogue. No duplicate title/author pairs.

## 1. Surface counts

| Layer | Unit | Count |
|---|---:|---:|
| Public catalogue | works | **713** |
| Public catalogue | authors | **151** |
| Public catalogue | reading units | **5,048** |
| Public catalogue | words | **9,362,985** |
| Book store | books | **726** |
| Book store | reading units | **5,178** |
| Book store | words | **9,438,356** |
| Search index | units | **5,048** |
| Atlas | works | **713** |
| Atlas | authors / systems | **151 / 6** |
| Atlas | dated / undated | **621 / 92** |
| Public page directories | books | **713** |
| Archived duplicate books | not public | **13** |

The book store has 13 more books than the catalogue because duplicate book records are explicitly archived:

```text
public books       713
archive duplicates  13
total books        726
```

## 2. Collections

| Collection | Works | Units | Words |
|---|---:|---:|---:|
| African public domain | 18 | 208 | 900,006 |
| World Anglophone Open Texts | 42 | 381 | 2,140,465 |
| AP English Literature | 77 | 3,286 | 3,672,457 |
| Uncategorised legacy catalogue | 576 | 1,173 | 2,650,057 |

The AP book store contains 81 records, but four are archived duplicates; the public AP collection is 77.

## 3. Integrity

```text
duplicate public (title, author) pairs    0
duplicate public slugs                    0
catalogue works with no book              0
book-store public works with no catalogue 0
catalogue works with no page              0
page directories with no catalogue work   0
dead search links                         0
archived duplicate book records          13
retired URLs redirected                  21
```

The retired fragments and duplicates are mapped to canonical works. There is no second AP catalogue.

## 4. Genres

```text
poetry      588
prose        75
play         47
drama         3
```

`poetry` is still the catalogue default in some legacy paths; treat it as a schema artefact, not an exact literary classification.

## 5. Dates

```text
Atlas dated works     621
Atlas undated works    92
verified dates          93
probable dates         528
```

Book years exist for most works, but catalogue Works still do not carry a year field. Atlas dates are the authority.

## 6. Rights

```text
Book-store labels      141
Book-store unlabelled  585
Public catalogue labels 137
```

The 77 public AP works carry `Public domain in the US (AP corpus)`. Jurisdiction-specific terms have not been independently reviewed. The four archived AP duplicates also carry labels but are not public.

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
- Ten historical runtime unit references with no current target.
- AP page quality varies; some AP texts include source front matter.
- No assignment or claim entity yet.

## 9. Phase links

- [Phase 1 record](PHASE1.md)
- [Phase 0 freeze](PHASE0.md) — historical snapshot; its validator fails by design after Phase 1.
- [Ontology v2 target](ONTOLOGY-V2.md)
- [As-is ontology](ONTOLOGY.md)
