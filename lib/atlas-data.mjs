// The Canon Atlas: an exploratory map.
//
// Every system, author and work is visible. Reading changes brightness, never
// access. Works without a verified first-public date sit on an undated ring.

import { CATALOGUE } from "./catalogue.mjs";

export const BOXES = [
  { slug: "great-britain", name: "The Great British Sol", short: "Great Britain", scope: "England, Scotland and Wales", color: "#d8b46c" },
  { slug: "north-america", name: "The North American Sol", short: "North America", scope: "The United States and Canada", color: "#a9c7ff" },
  { slug: "africana", name: "The Africana Sol", short: "Africana", scope: "Africa and the African diaspora", color: "#d79b62" },
  { slug: "oceana", name: "The Oceana Sol", short: "Oceana", scope: "Australia, New Zealand and the Cook Islands", color: "#8fc8bd" },
  { slug: "near-east", name: "The Near Eastern Sol", short: "Near East", scope: "The Near East", color: "#e0a56f" },
  { slug: "world", name: "The World Sol", short: "World", scope: "Beyond the five systems", color: "#cfd2d8" },
];

const BOX_BY_AUTHOR = new Map();
const add = (box, names) => names.forEach((name) => BOX_BY_AUTHOR.set(name, box));

add("north-america", [
  "Anne Bradstreet", "Carl Sandburg", "Edgar Allan Poe", "Edna St. Vincent Millay",
  "Edwin Arlington Robinson", "Emily Dickinson", "Emma Lazarus", "Ernest Hemingway",
  "F. Scott Fitzgerald", "Henry Wadsworth Longfellow", "John McCrae", "Joyce Kilmer",
  "Oliver Wendell Holmes Sr.", "Paul Laurence Dunbar", "Ralph Waldo Emerson",
  "Robert Frost", "Wallace Stevens", "Walt Whitman", "William Carlos Williams",
  "William Cullen Bryant",
]);

add("great-britain", [
  "Alfred, Lord Tennyson", "Andrew Marvell", "Ben Jonson", "Charles Dickens",
  "Christopher Marlowe", "Edmund Waller", "Elizabeth Barrett Browning",
  "George Herbert", "Gerard Manley Hopkins", "James Henry Leigh Hunt",
  "Jane Austen", "John Donne", "John Keats", "John Milton", "Lewis Carroll",
  "Robert Burns", "Robert Louis Stevenson", "Arthur Conan Doyle",
  "Lord Byron", "Mary Shelley", "Matthew Arnold", "Percy Bysshe Shelley",
  "Richard Lovelace", "Robert Browning", "Robert Herrick", "Rudyard Kipling",
  "Rupert Brooke", "Samuel Taylor Coleridge", "Sir John Suckling", "Thomas Gray",
  "Thomas Hardy", "Walter de la Mare", "Wilfred Owen", "William Blake",
  "William Shakespeare", "William Wordsworth", "William Ernest Henley",
  "Anonymous",
]);

add("africana", [
  "Solomon T. Plaatje", "Olive Schreiner", "Herman Charles Bosman", "J. Percy FitzPatrick", "Roy Campbell",
]);

add("oceana", [
  "Marcus Clarke", "Miles Franklin", "Ethel C. Pedley", "Rolf Boldrewood",
  "Henry Handel Richardson", "Joseph Furphy", "A. B. Paterson", "C. J. Dennis",
  "Henry Lawson", "Katherine Mansfield", "Julius Vogel", "Edward Shortland",
]);

add("world", [
  "Bram Stoker", "Henrik Ibsen", "James Joyce",
  "Jonathan Swift", "Oscar Wilde",
  "W. B. Yeats",
]);

const YEAR_BY_BOOK = {
  ozymandias: 1818,
  "poem-percy-bysshe-shelley-ode-to-the-west-wind": 1820,
  "poem-john-keats-ode-to-a-nightingale": 1819,
  "poem-john-keats-to-autumn": 1820,
  "poem-william-blake-the-tyger": 1794,
  "poem-william-blake-london": 1794,
  "poem-william-wordsworth-i-wandered-lonely-as-a-cloud": 1807,
  "poem-william-wordsworth-the-world-is-too-much-with-us": 1807,
  "poem-william-shakespeare-sonnet-18-shall-i-compare-thee-to-a-summer-s-day": 1609,
  "poem-john-donne-no-man-is-an-island": 1624,
  "poem-alfred-lord-tennyson-ulysses": 1842,
  "poem-matthew-arnold-dover-beach": 1867,
};

const AUTHOR_DATES = {
  "Percy Bysshe Shelley": [1792, 1822],
  "John Keats": [1795, 1821],
  "William Blake": [1757, 1827],
  "William Wordsworth": [1770, 1850],
  "William Shakespeare": [1564, 1616],
  "John Donne": [1572, 1631],
  "Alfred, Lord Tennyson": [1809, 1892],
  "Matthew Arnold": [1822, 1888],
};

// Curator working dates for the author planet's age ring. These are first
// public years, not birth dates. Work-level dates are still being verified.
const AUTHOR_FIRST_YEAR = {
  "Solomon T. Plaatje": 1930,
  "Olive Schreiner": 1883,
  "Herman Charles Bosman": 1930,
  "J. Percy FitzPatrick": 1907,
  "Roy Campbell": 1924,
  "Marcus Clarke": 1874,
  "Miles Franklin": 1901,
  "Ethel C. Pedley": 1899,
  "Rolf Boldrewood": 1888,
  "Henry Handel Richardson": 1910,
  "Joseph Furphy": 1903,
  "A. B. Paterson": 1895,
  "C. J. Dennis": 1915,
  "Henry Lawson": 1896,
  "Katherine Mansfield": 1911,
  "Julius Vogel": 1889,
  "Edward Shortland": 1882,
  "Anne Bradstreet": 1650,
  "William Cullen Bryant": 1817,
  "Edgar Allan Poe": 1827,
  "Ralph Waldo Emerson": 1837,
  "Henry Wadsworth Longfellow": 1838,
  "Oliver Wendell Holmes Sr.": 1830,
  "Walt Whitman": 1855,
  "Emily Dickinson": 1890,
  "Emma Lazarus": 1883,
  "Edwin Arlington Robinson": 1896,
  "Paul Laurence Dunbar": 1896,
  "Robert Frost": 1913,
  "Carl Sandburg": 1916,
  "Edna St. Vincent Millay": 1917,
  "Wallace Stevens": 1917,
  "William Carlos Williams": 1917,
  "Joyce Kilmer": 1913,
  "Ernest Hemingway": 1923,
  "F. Scott Fitzgerald": 1920,
  "Jonathan Swift": 1704,
  "Robert Burns": 1786,
  "Robert Louis Stevenson": 1878,
  "Oscar Wilde": 1881,
  "Bram Stoker": 1897,
  "Arthur Conan Doyle": 1887,
  "W. B. Yeats": 1889,
  "James Joyce": 1914,
  "John McCrae": 1915,
  "Henrik Ibsen": 1879,
  "Alfred, Lord Tennyson": 1832,
  "Andrew Marvell": 1681,
  "Ben Jonson": 1616,
  "Charles Dickens": 1836,
  "Christopher Marlowe": 1599,
  "Edmund Waller": 1645,
  "Elizabeth Barrett Browning": 1838,
  "George Herbert": 1633,
  "Gerard Manley Hopkins": 1918,
  "James Henry Leigh Hunt": 1814,
  "Jane Austen": 1811,
  "John Keats": 1817,
  "John Milton": 1645,
  "Lewis Carroll": 1865,
  "Lord Byron": 1807,
  "Mary Shelley": 1818,
  "Matthew Arnold": 1849,
  "Percy Bysshe Shelley": 1810,
  "Richard Lovelace": 1649,
  "Robert Browning": 1833,
  "Robert Herrick": 1648,
  "Rudyard Kipling": 1886,
  "Rupert Brooke": 1911,
  "Samuel Taylor Coleridge": 1796,
  "Sir John Suckling": 1646,
  "Thomas Gray": 1747,
  "Thomas Hardy": 1874,
  "Walter de la Mare": 1902,
  "Wilfred Owen": 1920,
  "William Blake": 1789,
  "William Shakespeare": 1609,
  "William Wordsworth": 1798,
  "William Ernest Henley": 1888,
};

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
  const box = BOX_BY_AUTHOR.get(book.author) || "world";
  const year = YEAR_BY_BOOK[book.slug] || null;
  const genre = String(book.genre || "poetry").toLowerCase();
  return {
    book: book.slug,
    title: book.title,
    author: book.author,
    authorKey,
    box,
    year,
    undated: year === null,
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
      born: AUTHOR_DATES[work.author]?.[0] || null,
      died: AUTHOR_DATES[work.author]?.[1] || null,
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
      earliest: dated[0]?.year || AUTHOR_FIRST_YEAR[author.name] || null,
      workCount: author.works.length,
      form,
      seed: hashOf(author.key),
      works: author.works.slice().sort((a, b) => (a.year || 9999) - (b.year || 9999) || a.title.localeCompare(b.title)),
    };
  }),
);

export function boxBySlug(slug) {
  const key = slug === "usa" ? "north-america" : slug === "australia" || slug === "australasia" ? "oceana" : slug === "england" ? "great-britain" : slug === "africa" ? "africana" : slug === "india" ? "near-east" : slug;
  return BOXES.find((box) => box.slug === key) || null;
}

export function moonRadius(words) {
  return Math.max(5, Math.min(18, 3.2 * Math.cbrt(Math.max(1, words) / 500)));
}

export function completionFor(work, readingRows, requirementRows) {
  const keys = new Set([work.book, ...work.unitKeys]);
  const rows = readingRows.filter((row) => keys.has(row.unit) || String(row.unit).startsWith(`${work.book}::`));
  const requirements = requirementRows.filter((row) => keys.has(row.unit) || String(row.unit).startsWith(`${work.book}::`));
  const required = requirements.reduce((sum, row) => sum + Number(row.need || 0), 0);
  if (!required) return 0;
  const gained = rows.reduce((sum, row) => {
    const need = requirements.find((item) => item.unit === row.unit && item.leaf === row.leaf)?.need || Number(row.seconds || 0);
    return sum + Math.min(Number(row.seconds || 0), Number(need || 0));
  }, 0);
  return Math.max(0, Math.min(1, gained / required));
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
      const completion = completionFor(work, readingRows, requirementRows);
      return { ...work, radius: moonRadius(work.words), completion, light: lightFor(completion) };
    });
    const readCount = works.filter((work) => work.completion > 0).length;
    return { ...author, works, light: presenceLight(readCount, 3) };
  });
  const works = authors.flatMap((author) => author.works);
  const readCount = works.filter((work) => work.completion > 0).length;
  return { ...box, authors, works, light: presenceLight(readCount, 10) };
}

export function galaxyFor(readingRows = [], requirementRows = []) {
  return BOXES.map((box) => {
    const system = systemFor(box, readingRows, requirementRows);
    return { ...box, light: system.light, works: system.works.length, authors: system.authors.length };
  });
}
