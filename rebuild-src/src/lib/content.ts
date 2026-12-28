import rawBooks from "../data/books.json";
import arabyBook from "../data/araby-book.json";
import rawNotes from "../data/notes.local.json";
import { CATALOGUE } from "../../../lib/catalogue.mjs";

export type Line = string;
export type Block = { kind: "paragraph" | "stanza"; lines: Line[] };
export type Unit = { index: number; title: string; text: string; blocks: Block[]; words: number; lines: number };
export type Book = {
  slug: string; title: string; author: string; year: number | string | null;
  genre: string; section: string; source: string; units: Unit[];
  edition?: string; sourceUrl?: string; sourceTitle?: string; sourceType?: string;
  notes?: string; rights?: string;
};
export type Note = {
  id: string; account_id: string; unit: string; from_word: number; to_word: number;
  quote: string; body: string; tag: string; created_at: string; parent_id?: string | null; thread_id?: string | null;
};
export type Person = { penName: string; role: string };

const catalogueSlugs = new Set(CATALOGUE.map((book) => book.slug));
const shelfSection = (book: Book) => (book.section === "Drama" ? "Plays" : book.section);

// The production shelf is built from the same catalogue whose pages are staged
// by scripts/build-reader.mjs. Archive duplicates, removed works and the
// separate Araby redirect source must not appear as dead shelf cards.
export const books = [...(rawBooks as Book[]), arabyBook as Book]
  .filter((book) => catalogueSlugs.has(book.slug))
  .map((book) => ({ ...book, section: shelfSection(book) }))
  .sort((a, b) => a.section.localeCompare(b.section) || a.title.localeCompare(b.title));
export const sections = ["Poetry", "Plays", "Prose"].filter((section) => books.some((book) => book.section === section));
export const people = rawNotes.people as Record<string, Person>;
export const notes = rawNotes.notes as Note[];

export const bookBySlug = new Map(books.map((book) => [book.slug, book]));
export const unitKey = (book: Book, unit: Unit) => `${book.slug}::${unit.index}::${unit.title}`;
export const notesFor = (book: Book, unit: Unit) => notes.filter((note) => note.unit === unitKey(book, unit));

export function palette(slug: string) {
  let hash = 0;
  for (const char of slug) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const palettes = [
    ["#1b2634", "#0b1119", "#eef1f4"],
    ["#43121c", "#1e070c", "#f4e2e2"],
    ["#26382b", "#0c150f", "#edf2e6"],
    ["#3a3350", "#1b1728", "#ece7f5"],
    ["#4a3a1c", "#241b0c", "#f3e7c8"],
    ["#4a2334", "#241019", "#f2e3e9"],
    ["#303d48", "#11181d", "#e8eef1"],
    ["#4c6337", "#192415", "#eef0dd"],
  ];
  const [a, b, ink] = palettes[hash % palettes.length];
  return { a, b, ink };
}

export function wordsOf(block: Block) {
  if (block.kind === "stanza") return block.lines.flatMap((line) => line.split(/\s+/).filter(Boolean));
  return block.lines.join(" ").split(/\s+/).filter(Boolean);
}
