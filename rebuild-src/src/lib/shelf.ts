import { books, type Book } from "./content";

const slugify = (value: string) => value.normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").toLowerCase();

export type ShelfGroup = {
  kind: "poet" | "writer";
  author: string;
  slug: string;
  section: string;
  books: Book[];
  href: string;
};

export const shelfGroups: ShelfGroup[] = (() => {
  const map = new Map<string, ShelfGroup>();
  for (const book of books) {
    const kind = book.section === "Poetry" ? "poet" : "writer";
    const slug = slugify(book.author);
    const key = `${kind}:${slug}`;
    if (!map.has(key)) {
      map.set(key, { kind, author: book.author, slug, section: book.section, books: [], href: `/${kind === "poet" ? "poets" : "writers"}/${slug}/` });
    }
    map.get(key)!.books.push(book);
  }
  return [...map.values()].sort((a, b) => a.section.localeCompare(b.section) || a.author.localeCompare(b.author));
})();

export const groupsBySection = (section: string) => shelfGroups.filter((group) => group.section === section);
export const booksBySection = (section: string) => books.filter((book) => book.section === section);

export type CoverTheme = { a: string; b: string; ink: string; motif: number };
const coverPalettes: Record<string, string[][]> = {
  Poetry: [
    ["#1c2b3a", "#091019", "#f1ede1"],
    ["#243b32", "#0b1711", "#edf0df"],
    ["#402333", "#170a11", "#f4e8df"],
    ["#3d3422", "#171208", "#f4ead1"],
  ],
  Plays: [
    ["#251f1c", "#0b0908", "#f1e8d7"],
    ["#351d20", "#12090a", "#f0ded8"],
    ["#202b2c", "#080f10", "#e9eee7"],
  ],
  Prose: [
    ["#1d3142", "#09131c", "#eef0e9"],
    ["#3c2520", "#150c09", "#f2e7d8"],
    ["#29372b", "#0c150e", "#edf0e1"],
    ["#332b42", "#120e1a", "#eee9f1"],
  ],
};
const stringHash = (value: string) => {
  let hash = 0;
  for (const char of value) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
};
export const coverTheme = (book: Book): CoverTheme => {
  const family = coverPalettes[book.section] || coverPalettes.Prose;
  const year = Number(book.year) || 1900;
  const era = year < 1800 ? 0 : year < 1900 ? 1 : 2;
  const pick = family[(stringHash(book.slug) + era) % family.length];
  return { a: pick[0], b: pick[1], ink: pick[2], motif: (stringHash(book.slug) + era) % 5 };
};

export const groupForBook = (book: Book) => shelfGroups.find((group) => group.books.some((candidate) => candidate.slug === book.slug));
export const isStandalone = (book: Book) => (book.units?.length || 0) === 1;
export const bookHref = (book: Book) => isStandalone(book) ? `/book/${book.slug}/1` : `/book/${book.slug}/`;
export const unitHref = (book: Book, unit: { index: number }) => `/book/${book.slug}/${unit.index}`;

export type Neighbours = { prev: ShelfGroup | null; next: ShelfGroup | null };
export const neighboursFor = (group: ShelfGroup): Neighbours => {
  const list = shelfGroups.filter((candidate) => candidate.section === group.section);
  const index = list.findIndex((candidate) => candidate.slug === group.slug);
  return { prev: list[index - 1] || null, next: list[index + 1] || null };
};
