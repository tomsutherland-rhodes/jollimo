// ATTENTION — where a class is reading, and where it is not.
// Ten word bands, counted by distinct readers, not by number of notes.
import { CATALOGUE } from "./catalogue.mjs";
import * as store from "./store.mjs";

const enc = encodeURIComponent;
const BANDS = 10;

export function wordsFor(bookSlug, unitTitle) {
  const book = CATALOGUE.find((item) => item.slug === bookSlug);
  const unit = book?.units?.find((item) => item.title === unitTitle);
  return Number(unit?.words || 0) || null;
}

export async function attentionFor({ sectionId, book, chapter, unit }) {
  if (!sectionId || !unit) return null;
  const members = await store.accountsInSections([sectionId]).catch(() => []);
  const ids = new Set(members.map((member) => member.id));
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const pageRows = await store.restCall(`/notes?unit=eq.${enc(unit)}&shared=is.true&held_at=is.null&deleted_at=is.null&select=account_id,from_word,tag&limit=1000&offset=${offset}`).catch(() => []);
    rows.push(...pageRows);
    if (pageRows.length < 1000) break;
  }
  const visible = rows.filter((row) => ids.has(row.account_id) && !String(row.tag || "").startsWith("claim-verdict:"));
  if (!visible.length) return { zones: Array.from({ length: BANDS }, (_, index) => ({ index, readers: 0, claims: 0 })), underRead: 0, words: wordsFor(book, unit.split("::").slice(2).join("::")), empty: true };
  const words = wordsFor(book, unit.split("::").slice(2).join("::")) || Math.max(...visible.map((row) => Number(row.from_word) || 0), 1) + 1;
  const zones = Array.from({ length: BANDS }, (_, index) => ({ index, readers: new Set(), claims: 0 }));
  for (const row of visible) {
    const position = Math.max(0, Math.min(words - 0.001, Number(row.from_word) || 0));
    const zone = Math.max(0, Math.min(BANDS - 1, Math.floor((position / words) * BANDS)));
    zones[zone].readers.add(row.account_id);
    if (String(row.tag || "").startsWith("claim:")) zones[zone].claims += 1;
  }
  const slim = zones.map((zone) => ({ index: zone.index, readers: zone.readers.size, claims: zone.claims }));
  const underRead = slim.reduce((best, zone) => (zone.readers < slim[best].readers ? zone.index : best), 0);
  return { zones: slim, underRead, words, empty: false };
}

// deployed with the claim attention surface
