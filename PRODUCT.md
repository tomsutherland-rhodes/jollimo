# PRODUCT — Jollimo

A public-domain reading shelf, and a door behind it for one class.

## Who it is for

A teacher of English, and pupils of about fifteen to eighteen who read on a phone as often as on a laptop. The reader is
the person who matters. The teacher is the second reader, not the audience.

## What it does

1. **A shelf** at `/` of nineteen public-domain books — poems, plays, novels — set to be read, not browsed.
2. **Reading pages** that keep the edition's line breaks, with a note engine that marks a line and puts the note in the
   margin. Notes are private to the reader, or shared with the class on purpose.
3. **A door** at `/login` where a pupil joins with a class code and six digits, and a teacher has a console: who has read
   what, which notes were written, what the class has shared.
4. **A game**, being built, that asks a pupil to name what a sentence is doing, with feedback written for that sentence.

## The rules the product is held to

- **Paper, not screen.** Warm paper, ink, hairlines. No gradients, no dark mode, no colour scheme switching.
- **The text is not edited.** Poems and novels are certified by a text hash. Typography never changes a word, a capital or
  an em-dash.
- **Weekly GPA is public; the Atlas is not scored.** A pupil's public page shows the weekly GPA under a pen name. The Atlas carries no score, rank or percentage.
- **No school data.** No student numbers, no school papers, no marks, no school branding. Codes are minted by the site.
- **Nothing is public before the URL, the manifest and the hash are on the board.**

## Surfaces

| surface | intent |
|---|---|
| shelf, poet pages | a reader finds something and opens it |
| book pages | the reading itself, and the annotations beside it |
| front door | one pupil path, one teacher path, no fourth option |
| profile | what I have read, private |
| class wall, book room, teacher console | what the class is thinking and what the teacher needs to see |
| the game panel | one sentence, three names for what it is doing, one honest answer |

## What good looks like

A pupil reads a page without noticing the interface, marks one line because it did something to them, and can say what
that thing was. A teacher opens the console and sees, in ten seconds, who is reading and what they are noticing.
## Catalogue-first rule

**Every new text goes into the reader catalogue by default.** The reader is the product. A standalone/static
reading surface is never the delivery.

Installation briefs that ask for "no accounts", "nothing recorded", "no notes", "static only" or a separate
reading surface do not override this rule. Those constraints apply to an optional print/mirror copy; the reader
entry is still built first.

A text is not installed until it has:

1. a Book + Unit in the reader catalogue;
2. a working `/book/<slug>/<unit>/` page;
3. a shelf card and a search result pointing at that page;
4. notes, annotations, class field, ESL support and reading heartbeat;
5. a verified text hash and retained edition/provenance.

When instructions conflict, the reader wins. Report the conflict rather than shipping standalone-only.
