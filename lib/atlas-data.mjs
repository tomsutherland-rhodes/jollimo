// The first Atlas slice: England, with a small curated set of dated poems.
// Reader-facing metadata lives here until it moves into the catalogue source.

import { CATALOGUE } from "./catalogue.mjs";

export const BOXES = [
  { slug: "england", name: "The English Sol", short: "England", color: "#d8b46c", status: "active" },
  { slug: "usa", name: "The American Sol", short: "USA", color: "#a9c7ff", status: "dormant" },
  { slug: "africa", name: "The African Sol", short: "Africa", color: "#d79b62", status: "dormant" },
  { slug: "australia", name: "The Australian Sol", short: "Australia", color: "#8fc8bd", status: "dormant" },
  { slug: "india", name: "The Indian Sol", short: "India", color: "#e0a56f", status: "dormant" },
  { slug: "world", name: "The World Sol", short: "World", color: "#cfd2d8", status: "dormant" },
];

export const ENGLAND_GATEWAY = "ozymandias";
export const GATEWAY_ATTENTION_SECONDS = 300;
export const GATEWAY_COMPLETION = 0.8;
export const WORK_ATTENTION_SECONDS = 45;
export const WORK_COMPLETION = 0.6;

const AUTHORS = {
  "percy-bysshe-shelley-1792-1822": { key: "percy-bysshe-shelley-1792-1822", name: "Percy Bysshe Shelley", born: 1792, died: 1822, box: "england" },
  "john-keats-1795-1821": { key: "john-keats-1795-1821", name: "John Keats", born: 1795, died: 1821, box: "england" },
  "william-blake-1757-1827": { key: "william-blake-1757-1827", name: "William Blake", born: 1757, died: 1827, box: "england" },
  "william-wordsworth-1770-1850": { key: "william-wordsworth-1770-1850", name: "William Wordsworth", born: 1770, died: 1850, box: "england" },
  "william-shakespeare-1564-1616": { key: "william-shakespeare-1564-1616", name: "William Shakespeare", born: 1564, died: 1616, box: "england" },
  "john-donne-1572-1631": { key: "john-donne-1572-1631", name: "John Donne", born: 1572, died: 1631, box: "england" },
  "alfred-tennyson-1809-1892": { key: "alfred-tennyson-1809-1892", name: "Alfred, Lord Tennyson", born: 1809, died: 1892, box: "england" },
  "matthew-arnold-1822-1888": { key: "matthew-arnold-1822-1888", name: "Matthew Arnold", born: 1822, died: 1888, box: "england" },
};

const SPECS = [
  { book: "ozymandias", author: "percy-bysshe-shelley-1792-1822", year: 1818, gateway: true },
  { book: "poem-percy-bysshe-shelley-ode-to-the-west-wind", author: "percy-bysshe-shelley-1792-1822", year: 1820 },
  { book: "poem-john-keats-ode-to-a-nightingale", author: "john-keats-1795-1821", year: 1819 },
  { book: "poem-john-keats-to-autumn", author: "john-keats-1795-1821", year: 1820 },
  { book: "poem-william-blake-the-tyger", author: "william-blake-1757-1827", year: 1794 },
  { book: "poem-william-blake-london", author: "william-blake-1757-1827", year: 1794 },
  { book: "poem-william-wordsworth-i-wandered-lonely-as-a-cloud", author: "william-wordsworth-1770-1850", year: 1807 },
  { book: "poem-william-wordsworth-the-world-is-too-much-with-us", author: "william-wordsworth-1770-1850", year: 1807 },
  { book: "poem-william-shakespeare-sonnet-18-shall-i-compare-thee-to-a-summer-s-day", author: "william-shakespeare-1564-1616", year: 1609 },
  { book: "poem-john-donne-no-man-is-an-island", author: "john-donne-1572-1631", year: 1624 },
  { book: "poem-alfred-lord-tennyson-ulysses", author: "alfred-tennyson-1809-1892", year: 1842 },
  { book: "poem-matthew-arnold-dover-beach", author: "matthew-arnold-1822-1888", year: 1867 },
];

export const ENGLAND_WORKS = SPECS.map((spec) => {
  const book = CATALOGUE.find((entry) => entry.slug === spec.book);
  if (!book) throw new Error(`Atlas fixture missing catalogue work: ${spec.book}`);
  const unit = book.units?.[0];
  if (!unit) throw new Error(`Atlas fixture has no unit: ${spec.book}`);
  return {
    ...spec,
    title: book.title,
    form: "poem",
    units: book.units,
    words: book.units.reduce((sum, item) => sum + Number(item.words || 0), 0),
    unitKey: `${spec.book}::${unit.index || 1}::${unit.title}`,
  };
});

export const ENGLAND_AUTHORS = [...new Set(ENGLAND_WORKS.map((work) => work.author))].map((key) => {
  const author = AUTHORS[key];
  const works = ENGLAND_WORKS.filter((work) => work.author === key).sort((a, b) => a.year - b.year);
  return { ...author, earliest: works[0].year, works };
});

export const GATEWAY_WORK = ENGLAND_WORKS.find((work) => work.gateway);

export function boxBySlug(slug) {
  return BOXES.find((box) => box.slug === slug) || null;
}

export function moonRadius(words) {
  return Math.max(5, Math.min(18, 3.2 * Math.cbrt(Math.max(1, words) / 500)));
}

export function completionFor(work, readingRows, requirementRows) {
  const rows = readingRows.filter((row) => row.unit === work.unitKey || row.unit === work.units[0].title);
  const requirements = requirementRows.filter(
    (row) => row.unit === work.unitKey || row.unit === work.units[0].title,
  );
  const required = requirements.reduce((sum, row) => sum + Number(row.need || 0), 0);
  const gained = rows.reduce((sum, row) => {
    const need = requirements.find((item) => item.leaf === row.leaf)?.need || Number(row.seconds || 0);
    return sum + Math.min(Number(row.seconds || 0), Number(need || 0));
  }, 0);
  return required > 0 ? gained / required : 0;
}

export function attentionFor(work, attentionRows) {
  return attentionRows
    .filter((row) => row.book === work.book || row.unit === work.unitKey)
    .reduce((sum, row) => sum + Number(row.seconds || 0), 0);
}

export function progressFor(work, readingRows, requirementRows, attentionRows) {
  const completion = completionFor(work, readingRows, requirementRows);
  const attention = attentionFor(work, attentionRows);
  return {
    completion,
    attention,
    discovered: work.gateway
      ? attention >= GATEWAY_ATTENTION_SECONDS && completion >= GATEWAY_COMPLETION
      : attention >= WORK_ATTENTION_SECONDS && completion >= WORK_COMPLETION,
  };
}
