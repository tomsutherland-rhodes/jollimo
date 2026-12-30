// Reading rows use book::ordinal (current), book::chapter::title (legacy) or
// book::title (older pages). A stored unit_key disambiguates duplicate titles;
// rows written before unit_key fall back to the exact title shapes.
export const unitMatchesAssignment = (unit, book, unitTitle, unitKey = "") => {
  const value = String(unit || "");
  if (!value || !book) return false;
  if (unitKey) {
    const canonical = String(unitKey);
    const parts = value.split("::");
    if (value === canonical) return true;
    if (parts.length >= 2 && `${parts[0]}::${parts[1]}` === canonical) return true;
    // Legacy title-only readings can still belong to a uniquely titled unit.
    return parts.length === 2 && parts[0] === book && parts[1] === unitTitle;
  }
  if (!unitTitle) return false;
  if (value === `${book}::${unitTitle}`) return true;
  const parts = value.split("::");
  return parts.length === 3 && parts[0] === book && parts[2] === unitTitle;
};
