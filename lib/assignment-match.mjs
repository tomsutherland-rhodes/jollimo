// Reading rows use either book::unit (older pages) or book::chapter::unit (the /book reader).
// An assignment stores the book slug and the unit title only, so match both shapes.
export const unitMatchesAssignment = (unit, book, unitTitle) => {
  const value = String(unit || "");
  if (!value || !book || !unitTitle) return false;
  if (value === `${book}::${unitTitle}`) return true;
  const parts = value.split("::");
  return parts.length >= 3 && parts[0] === book && parts[parts.length - 1] === unitTitle;
};
