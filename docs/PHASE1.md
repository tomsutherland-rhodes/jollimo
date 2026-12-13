# Phase 1 — one public catalogue

**Status:** complete · 2026-12-13  
**Target:** one public catalogue, all available texts, no repeats  
**Live pages:** 713 book directories · 5,048 reader units  
**Tests:** 71 passed

## Result

```text
PUBLIC CATALOGUE
works                 713
authors               151
reading units        5,048
words            9,362,985

BOOK STORE
books                 726
reading units        5,178
words            9,438,356

SEARCH                5,048
ATLAS                 713 works · 621 dated · 92 undated
PUBLIC PAGES          713 book directories
```

`books` is larger than `catalogue` only because **13 duplicate book records are explicitly archived**. They are not public, not searchable, not in the Atlas and have no live page.

```text
public books          713
archive duplicates     13
total books           726
```

## What changed

### Added

```text
AP English Literature   77 works
                        3,286 units
                        3,672,457 words
```

The four AP duplicates were **not** added as new works:

```text
ap-the-importance-of-being-earnest
ap-the-playboy-of-the-western-world
ap-gitanjali
ap-harlem-shadows
```

They point at the existing canonical works.

### Removed from the public catalogue

Eight legacy catalogue-only fragments:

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

Nine pre-existing duplicate catalogue works:

```text
prayer → a-prayer
the-storm → storm
a-book-2 → a-book
dawn-2 → dawn
dying-2 → dying
sunset-2 → sunset
the-wind-2 → the-wind
with-a-flower-2 → with-a-flower
with-flowers-2 → with-flowers
```

All retired URLs redirect to the canonical work.

### Deduplication rule

Public identity is:

```text
(normalized title, normalized author)
```

Not slug. Not title alone. This matters: *A Tempest* by Emily Dickinson and *The Tempest* by Shakespeare are different works.

Final invariant:

```text
duplicate title/author pairs        0
duplicate slugs                     0
catalogue works with no page        0
page directories with no work       0
dead search links                   0
search units / catalogue units      5,048 / 5,048
```

## Gatsby

The existing nine-chapter reader structure is now the catalogue structure:

```text
The Great Gatsby
units 9
words 48,208
```

The old one-unit “Complete text” record is gone.

## Rights

The 77 AP works carry:

```text
Public domain in the US (AP corpus)
```

The AP collection page states that jurisdiction-specific terms have **not been independently reviewed**. This is the honest rights position; no claim of UK/EU clearance is implied.

Public catalogue labels:

```text
labelled      137
unlabelled    576
```

## Atlas

```text
works        713
dated        621
undated       92
authors      151
authors meta 151
```

All catalogue authors have metadata. The 77 AP works have probable first-publication dates; 93 works retain verified dates.

## Tests updated

```text
Atlas works              713
dated works              621
verified dates            93
wrapped fixture           uses a live catalogue work
```

All 71 tests pass.

## Phase 0 status

The Phase 0 sidecar is a **historical snapshot**. Its freeze now fails by design because Phase 1 changed the catalogue, book status and page set.

Do not treat a Phase 0 validator failure as a current defect. The sidecar remains useful for tracing original IDs; Phase 2 needs a new baseline.

## What is still open

1. Ten historical runtime unit references (`campbell` and `discourse`).
2. Rights review for the AP corpus outside the US.
3. AP page-quality review: some AP texts begin with source front matter.
4. The 210,779-word `robbery-under-arms` unit.
5. Phase 2: stable annotation selectors and publication/unit separation.

The public catalogue is now the single source of truth. There is no second AP catalogue, no page-only public work and no duplicate public work.
