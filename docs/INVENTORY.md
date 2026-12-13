# Jollimo inventory

**Snapshot:** 2026-12-13 · source: `lib/catalogue.mjs`, `rebuild-src/src/data/books.json`, `search-index.json`, Atlas metadata, generated pages.

This is an **as-is** inventory. Jollimo has one public catalogue, one larger content store, and several derived layers. They are not the same set.

## 1. Surface counts

| Layer | Unit | Count |
|---|---:|---:|
| Public catalogue | works | **653** |
| Public catalogue | authors | **123** |
| Public catalogue | reading units | **1,771** |
| Public catalogue | words | **5,694,474** |
| Book content store | books | **726** |
| Book content store | reading units | **5,178** |
| Book content store | words | **9,438,356** |
| Search index | indexed units | **1,771** |
| Atlas | works | **653** |
| Atlas | dated works | **93** |
| Atlas | undated works | **560** |
| Atlas | authors / systems | **123 / 6** |
| Built pages | reader unit pages | **5,178** |
| Built pages | book index directories | **727** |
| Build report | total pages | **6,067** |

**Search is catalogue-complete:** 1,771 index rows = 1,771 catalogue units. The extra content in the book store is not in search.

## 2. Collections

| Collection | Works | Units | Words |
|---|---:|---:|---:|
| African public domain | 18 | 208 | 900,006 |
| World Anglophone Open Texts | 42 | 381 | 2,140,465 |
| Uncategorised legacy catalogue | 593 | 1,182 | 2,654,003 |

Only **60 of 653** catalogue works carry a `collection` field. Legacy works have no collection, no region and no rights label.

## 3. Genres and regions

Catalogue `genre` values:

```text
poetry      568
prose        76
play          6
drama         3
```

`poetry` is the catalogue default in several legacy paths; **568 poetry records is a schema artefact, not a reliable genre count**.

World corpus region labels (42 books):

```text
India                8
Caribbean            5
Ireland              4
Canada               4
Mid-century          4
Japan                3
Scotland             2
Wales                2
Transnational        2
China                2
Arab world           2
Australia            1
New Zealand          1
Philippines          1
Korea                1
```

African corpus books have no `region`.

## 4. Rights

| State | Books |
|---|---:|
| Labelled | **60** |
| Unlabelled | **666** |

All 60 labelled books are the two new corpora. Rights are free text, not an enum. Three World Anglophone exceptions are labelled:

- *A Child of Sorrow* — US PD, life+50 only.
- *Animal Farm* — life+70, US copyright to 2041.
- *Under Milk Wood* — life+70, US copyright to 2050.

## 5. Dates

The book store has years for 632 of 726 books (range **-750–1954**). The catalogue has **no year field at all**. The Atlas has sourced dates for only **93 of 653** works; the other **560** sit on the undated ring. A book year and a sourced Atlas date are not interchangeable.

## 6. Integrity findings

```text
catalogue works with no book record      8
book-store books with no catalogue entry 81  (all ap-*)
catalogue works with no page directory   7
page directories with no book record     1  (araby)
book records with no page directory      0
dead search links                        7
```

Catalogue-only slugs:

```text
araby
hope
poem-andrew-marvell-to-his-coy-mistress
poem-emily-dickinson-because-i-could-not-stop-for-death
poem-emily-dickinson-i-m-nobody-who-are-you
poem-gerard-manley-hopkins-god-s-grandeur
poem-percy-bysshe-shelley-ozymandias
poem-thomas-hardy-the-darkling-thrush
```

The 81 store-only books are all `ap-*` records. They are reachable as pages but are not in the catalogue, search or Atlas. That may be deliberate archive material; it is not labelled as such.

## 7. Unit shape

```text
median unit          438 words
largest unit         210,779 words
largest unit record  robbery-under-arms / unit 1 / Complete text
```

`robbery-under-arms` is one 210,779-word unit. That is far outside the reader's intended window and should be split.

Phase 0 also froze the current identities. It found *The Great Gatsby* split 1 unit in the catalogue vs 9 chapters in the reader, 39 catalogue/book word-count deltas, and 10 historical runtime unit references with no current record. See [`PHASE0.md`](PHASE0.md).

## 8. What is missing

- No single Work registry joining catalogue, content store, Atlas and pages.
- No explicit `catalogue_status` for the 81 `ap-*` books.
- No `collection`, `region`, `rights`, `section` or `text_hash` on legacy catalogue works.
- No year on catalogue works; no shared date source with Atlas.
- No formal rights enum or source/licence record.
- No JSON Schema or database DDL for the reader-side tables; the account/reading/note model lives in code.
- Seven catalogue works have no page even though search can return them.
- One orphan page (`araby`) has no book record.
