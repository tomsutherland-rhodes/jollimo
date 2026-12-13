# Phase 1 — one public catalogue

**Status:** complete · 2026-12-13  
**Rule:** one public catalogue. No repeats. No external exam-board branding.  
**Live:** 712 works · 5,030 units · 712 book directories

## Result

```text
PUBLIC CATALOGUE
works                 712
authors               151
reading units        5,030
words            9,328,098

BOOK STORE
books                 721
reading units        5,039
words            9,328,524
archive duplicates      9

SEARCH                5,030
ATLAS                 712 works · 620 dated · 92 undated
PUBLIC PAGES          712 book directories
```

The nine archived duplicate books are existing legacy duplicates, not public, searchable, in the Atlas or page-linked.

## Consolidation

- Added 76 unique public-domain works.
- Removed five duplicate work records whose content is represented by canonical works.
- Removed eight legacy catalogue fragments.
- Removed nine pre-existing duplicate catalogue works.
- Deduplicated by `(normalized title, normalized author)`.
- Gave every added public work an ordinary catalog slug with no exam-board prefix.
- Removed the separate collection page and all exam-board labels.

## Integrity

```text
duplicate public title/author pairs    0
duplicate public slugs                 0
catalogue works with no book           0
public books with no catalogue entry   0
catalogue works with no page           0
page directories with no work          0
dead search links                      0
archive duplicate books                9
```

## Dates and rights

```text
Atlas dated works     620
Atlas undated works    92
verified dates         93
probable dates        527
```

The 76 added works carry:

```text
Public domain in the US
```

Jurisdiction-specific terms have not been independently reviewed. No exam-board name appears in the public catalogue, book metadata, rights label or URL.

## Gatsby

The nine-chapter reader structure is the catalogue structure:

```text
The Great Gatsby
units 9
words 48,208
```

## Tests

```text
Atlas works      712
dated works      620
verified dates    93
wrapped fixture  uses a live catalogue work
71 tests passed
```

## Still open

1. Historical runtime unit references with no current target.
2. Rights review outside the US for the added works.
3. Page-quality review for works that still contain source front matter.
4. The 210,779-word `robbery-under-arms` unit.
5. Phase 2: publication/unit separation and stable annotation selectors.

There is one public catalogue. No second collection and no page-only public work.
