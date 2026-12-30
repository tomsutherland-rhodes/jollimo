// One definition of "read" for the Atlas and the weekly GPA.
//
// Brightness is continuous: it is the share of required reading seconds the
// reader has actually accumulated. "Read" is binary and only crosses at 80%
// completion; a work at 79% is visible and lit, but not counted as read.

export const READ_THRESHOLD = 0.8;

// Stable, I19-compliant unit key: `slug::ordinal` (no mutable title).
export function unitKeysForBook(book) {
  return (book.units || []).map((unit, index) => `${book.slug}::${unit.index || index + 1}`);
}

// Legacy keys kept for back-compat with rows written before the I19 fix.
export function legacyUnitKeysForBook(book) {
  return (book.units || []).map((unit, index) => `${book.slug}::${unit.index || index + 1}::${unit.title}`);
}

export function workOfBook(book) {
  return { book: book.slug, unitKeys: unitKeysForBook(book), legacyUnitKeys: legacyUnitKeysForBook(book) };
}

/**
 * Normalize a unit reference to its stable form (`slug::ordinal`), stripping
 * the mutable title so rows written with either key format match. Keeps the
 * work-level `slug` and the rare `slug::title` alias untouched.
 */
export function normalizeUnitKey(key) {
  const parts = String(key || "").split("::");
  return parts.length <= 2 ? String(key || "") : parts.slice(0, 2).join("::");
}

/**
 * Completion is the fraction of required leaf-seconds gained, capped per leaf.
 * It never exceeds 1, and returns 0 for a work with no measured requirements.
 */
export function completionFor(work, readingRows = [], requirementRows = []) {
  // A work is complete only when every canonical unit has an authoritative
  // leaf-0 requirement. Legacy canonical/composite rows are the same logical
  // unit: take the largest requirement once, never sum both formats together.
  // Older readers wrote several leaf rows; their seconds are combined per unit
  // and capped at the one authoritative requirement for the whole unit.
  const expected = [...new Set((work.unitKeys || []).map(normalizeUnitKey).filter((key) => key.includes("::")))];
  if (!expected.length) return 0;
  const expectedSet = new Set(expected);
  const requiredByUnit = new Map();
  for (const row of requirementRows || []) {
    if (Number(row.leaf || 0) !== 0) continue;
    const key = normalizeUnitKey(row.unit);
    if (!expectedSet.has(key)) continue;
    const need = Math.max(0, Number(row.need || 0));
    if (need > (requiredByUnit.get(key) || 0)) requiredByUnit.set(key, need);
  }
  if (expected.some((key) => !requiredByUnit.get(key))) return 0;
  const secondsByUnit = new Map();
  for (const row of readingRows || []) {
    const key = normalizeUnitKey(row.unit);
    if (!expectedSet.has(key)) continue;
    secondsByUnit.set(key, (secondsByUnit.get(key) || 0) + Math.max(0, Number(row.seconds || 0)));
  }
  let required = 0;
  let gained = 0;
  for (const key of expected) {
    const need = requiredByUnit.get(key);
    required += need;
    gained += Math.min(secondsByUnit.get(key) || 0, need);
  }
  if (!required) return 0;
  return Math.max(0, Math.min(1, gained / required));
}

export function readFor(work, readingRows = [], requirementRows = []) {
  const completion = completionFor(work, readingRows, requirementRows);
  return { completion, read: completion >= READ_THRESHOLD };
}

export function readBookFor(book, readingRows = [], requirementRows = []) {
  return readFor(workOfBook(book), readingRows, requirementRows);
}
