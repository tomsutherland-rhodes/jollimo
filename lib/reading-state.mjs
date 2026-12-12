// One definition of "read" for the Atlas and the weekly GPA.
//
// Brightness is continuous: it is the share of required reading seconds the
// reader has actually accumulated. "Read" is binary and only crosses at 80%
// completion; a work at 79% is visible and lit, but not counted as read.

export const READ_THRESHOLD = 0.8;

export function unitKeysForBook(book) {
  return (book.units || []).map((unit, index) => `${book.slug}::${unit.index || index + 1}::${unit.title}`);
}

export function workOfBook(book) {
  return { book: book.slug, unitKeys: unitKeysForBook(book) };
}

/**
 * Completion is the fraction of required leaf-seconds gained, capped per leaf.
 * It never exceeds 1, and returns 0 for a work with no measured requirements.
 */
export function completionFor(work, readingRows = [], requirementRows = []) {
  const keys = new Set([work.book, ...(work.unitKeys || [])]);
  const rows = readingRows.filter((row) => keys.has(row.unit) || String(row.unit).startsWith(`${work.book}::`));
  const requirements = requirementRows.filter((row) => keys.has(row.unit) || String(row.unit).startsWith(`${work.book}::`));
  const requiredByLeaf = new Map();
  for (const row of requirements) {
    const key = `${row.unit}::${row.leaf}`;
    requiredByLeaf.set(key, (requiredByLeaf.get(key) || 0) + Math.max(0, Number(row.need || 0)));
  }
  const required = [...requiredByLeaf.values()].reduce((sum, need) => sum + need, 0);
  if (!required) return 0;
  const gained = rows.reduce((sum, row) => {
    const need = requiredByLeaf.get(`${row.unit}::${row.leaf}`) || 0;
    return sum + Math.min(Math.max(0, Number(row.seconds || 0)), need);
  }, 0);
  return Math.max(0, Math.min(1, gained / required));
}

export function readFor(work, readingRows = [], requirementRows = []) {
  const completion = completionFor(work, readingRows, requirementRows);
  return { completion, read: completion >= READ_THRESHOLD };
}

export function readBookFor(book, readingRows = [], requirementRows = []) {
  return readFor(workOfBook(book), readingRows, requirementRows);
}
