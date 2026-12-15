# Jollimo — Proof of Concept

*A quiet reading room where engagement is visible without surveillance or grades.*

## 1. What Jollimo is

Jollimo is a classroom reading application. It puts a library of real literature — **712 works and 5,030 reading units** — in front of students, lets each student read under a pen name, and gives the teacher a live desk that shows who is actually reading and what they are thinking as they read.

## 2. The problem

Reading is the one part of English that is invisible. A teacher can see an essay or a test score, but not the hour a student actually spent inside a book — and not the moment a line landed, or didn't. Without that visibility, teachers fall back on quizzes, reading logs that can be faked, or silence.

## 3. The idea

Measure engagement the way a good teacher already does: by what a reader **does**, not by what they say they did.

- **Time in the text** — real reading minutes, tracked by heartbeat.
- **Annotations** — notes a reader anchors to the exact words that stopped them.

That is the whole metric: **reading time plus annotation**.

## 4. How it works

Three roles, one shared shelf.

- **Reader** — signs in with a six-digit code, chooses a pen name, reads any text, and anchors notes to specific words. Notes can be shared with the class or kept private.
- **Club Lead** — the adult who owns a Club (a class). Their desk shows who is reading now, the reading plan, and one-click access to the text itself. They can set reading and archive structure and readers — but never delete anyone's work.
- **Operator** — the person who runs the shelf. They see everything, moderate safety, and hold the only permanent deletion. Nothing a Club Lead does destroys core data.

## 5. What has been built

- A live reader with a 712-work public-domain catalogue, windowed reading, and word-anchored annotations.
- A Club Lead desk: a reading plan, a live "reading now" list, one-click open-the-text, and archive-not-delete.
- An Operator desk: shelf-wide overview, moderation, requests, and restore.
- Engagement reports: weekly heat maps (Monday–Sunday), class-time versus own-time splits, and participation tables.
- A shared annotation feed with replies and helpful votes.
- Automatic safety screening on shared notes.

## 6. How engagement is measured

One line: **engagement is the time a reader actually spends inside the text, plus the annotations they leave on it** — not clicks, not completion, not page loads.

## 7. Privacy and safety

- Students read under pen names; the name-to-pen-name key stays with the teacher.
- No grades. "Read but no note" is a reading gate, not a punishment.
- Archive, not delete: a Club Lead removes structure; the Operator alone permanently deletes records.
- Shared notes are screened automatically for harm before they appear to the class.

## 8. Evidence from live use

In a real 16-student AP Literature class, over 12 days:

- **2,230 minutes** of reading.
- **77%** during class and **23%** on the students' own time.
- **376 annotations** across **24** different texts.
- On one Sunday, two students read independently: one spent **76 minutes** in *Frankenstein* late into the evening; the other worked through *A Midsummer Night's Dream* and *Frankenstein*.

## 9. What this proves

Jollimo turns reading from an invisible activity into a visible, measurable one — without surveillance, without grades, and without turning reading into a performance. It works today, at scale, with real students and real books.
