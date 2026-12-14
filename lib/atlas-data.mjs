// The Canon Atlas: an exploratory map.
//
// Every system, author and work is visible. Reading changes brightness, never
// access. Works without a verified first-public date sit on an undated ring.

import { CATALOGUE } from "./catalogue.mjs";
import { AUTHOR_META, WORK_DATES } from "./catalogue-meta.mjs";
import { completionFor, readFor } from "./reading-state.mjs";

export { completionFor } from "./reading-state.mjs";

export const BOXES = [
  { slug: "england", name: "The English Sol", short: "England", scope: "England", color: "#d8b46c" },
  { slug: "ireland", name: "The Irish Sol", short: "Ireland", scope: "Ireland", color: "#7fb18a" },
  { slug: "scotland", name: "The Scottish Sol", short: "Scotland", scope: "Scotland", color: "#8fb0d8" },
  { slug: "wales", name: "The Welsh Sol", short: "Wales", scope: "Wales", color: "#c98b7e" },
  { slug: "north-america", name: "The North American Sol", short: "North America", scope: "The United States, Canada and the Caribbean", color: "#a9c7ff" },
  { slug: "africana", name: "The Africana Sol", short: "Africana", scope: "Africa and the African diaspora outside the Caribbean", color: "#d79b62" },
  { slug: "oceana", name: "The Oceana Sol", short: "Oceana", scope: "Australia and New Zealand", color: "#8fc8bd" },
  { slug: "near-east", name: "The Near Eastern Sol", short: "Near East", scope: "The Arab world and India", color: "#e0a56f" },
  { slug: "far-east", name: "The Far Eastern Sol", short: "Far East", scope: "China, Japan, Korea and the Philippines", color: "#c98fa6" },
  { slug: "world", name: "The World Sol", short: "World", scope: "Beyond the six systems", color: "#cfd2d8" },
];

/**
 * An author without metadata is a build error, not a silent World entry.
 */
export function authorBoxFor(name) {
  const meta = AUTHOR_META[name];
  if (!meta) throw new Error(`Atlas metadata missing for author: ${name}`);
  return meta.box;
}

const slugify = (value) =>
  String(value || "")
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();

const hashOf = (value) => {
  let hash = 2166136261;
  for (const char of String(value)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
};

export const ATLAS_WORKS = CATALOGUE.map((book) => {
  const authorKey = slugify(book.author);
  const units = book.units || [];
  const meta = AUTHOR_META[book.author];
  if (!meta) throw new Error(`Atlas metadata missing for author: ${book.author}`);
  const box = meta.box;
  const date = WORK_DATES[book.slug];
  const year = date?.year ?? null;
  const genre = String(book.genre || "poetry").toLowerCase();
  return {
    book: book.slug,
    title: book.title,
    author: book.author,
    authorKey,
    box,
    year,
    undated: year === null,
    dateConfidence: date?.confidence || "undated",
    dateSources: date?.sources || [],
    form: genre.includes("drama") || genre.includes("play") ? "play" : genre.includes("prose") ? "novel" : "poem",
    units,
    unitKeys: units.map((unit, index) => `${book.slug}::${unit.index || index + 1}::${unit.title}`),
    words: units.reduce((sum, unit) => sum + Number(unit.words || 0), 0),
  };
});

const byBox = new Map(BOXES.map((box) => [box.slug, new Map()]));
for (const work of ATLAS_WORKS) {
  const authors = byBox.get(work.box);
  if (!authors.has(work.authorKey)) {
    authors.set(work.authorKey, {
      key: work.authorKey,
      name: work.author,
      box: work.box,
      born: AUTHOR_META[work.author]?.born || null,
      died: AUTHOR_META[work.author]?.died || null,
      firstPublic: AUTHOR_META[work.author]?.firstPublic || null,
      source: AUTHOR_META[work.author]?.source || "curator",
      confidence: AUTHOR_META[work.author]?.confidence || "unknown",
      works: [],
    });
  }
  authors.get(work.authorKey).works.push(work);
}

export const ATLAS_AUTHORS = [...byBox.values()].flatMap((authors) =>
  [...authors.values()].map((author) => {
    const dated = author.works.filter((work) => work.year !== null).sort((a, b) => a.year - b.year);
    const forms = author.works.reduce((counts, work) => {
      counts[work.form] = (counts[work.form] || 0) + 1;
      return counts;
    }, {});
    const form = Object.entries(forms).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || "poem";
    return {
      ...author,
      earliest: dated[0]?.year || author.firstPublic || null,
      workCount: author.works.length,
      form,
      seed: hashOf(author.key),
      works: author.works.slice().sort((a, b) => (a.year || 9999) - (b.year || 9999) || a.title.localeCompare(b.title)),
    };
  }),
);

export function boxBySlug(slug) {
  const key = slug === "usa" ? "north-america" : slug === "australia" || slug === "australasia" || slug === "new-zealand" || slug === "nz" ? "oceana" : slug === "uk" || slug === "united-kingdom" || slug === "great-britain" ? "england" : slug === "africa" ? "africana" : slug === "india" || slug === "south-asia" ? "near-east" : slug === "east-asia" || slug === "china" || slug === "japan" || slug === "korea" || slug === "philippines" ? "far-east" : slug;
  return BOXES.find((box) => box.slug === key) || null;
}

export function moonRadius(words) {
  return Math.max(5, Math.min(18, 3.2 * Math.cbrt(Math.max(1, words) / 500)));
}

export function lightFor(completion) {
  return 0.16 + 0.84 * Math.max(0, Math.min(1, Number(completion) || 0));
}

/** A few works should visibly raise a place; a large catalogue should not dilute them. */
function presenceLight(readCount, scale) {
  return 0.16 + 0.84 * (1 - Math.exp(-Math.max(0, readCount) / scale));
}

export function systemFor(box, readingRows = [], requirementRows = []) {
  const authors = ATLAS_AUTHORS.filter((author) => author.box === box.slug).map((author) => {
    const works = author.works.map((work) => {
      const state = readFor(work, readingRows, requirementRows);
      return { ...work, radius: moonRadius(work.words), completion: state.completion, read: state.read, light: lightFor(state.completion) };
    });
    const readCount = works.filter((work) => work.read).length;
    return { ...author, works, light: presenceLight(readCount, 3) };
  });
  const works = authors.flatMap((author) => author.works);
  const readCount = works.filter((work) => work.read).length;
  return { ...box, authors, works, light: presenceLight(readCount, 10) };
}

export function galaxyFor(readingRows = [], requirementRows = []) {
  return BOXES.map((box) => {
    const system = systemFor(box, readingRows, requirementRows);
    return { ...box, light: system.light, works: system.works.length, authors: system.authors.length };
  });
}
