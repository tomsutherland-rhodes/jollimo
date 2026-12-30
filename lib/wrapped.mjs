// READING WRAPPED — a private monthly recap of one reader's own work.
// No Spotify, no external API, no public sharing URL.
import * as store from "./store.mjs";
import { CATALOGUE } from "./catalogue.mjs";
import { cleanVocabularyWord } from "./vocabulary.mjs";

const enc = encodeURIComponent;
const LENSES = new Set(["Interpretation", "Character", "Narration", "Setting", "Structure", "Imagery", "Style", "Theme", "Conflict", "Pacing"]);
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const CATALOGUE_BY_SLUG = new Map(CATALOGUE.map((book) => [book.slug, book]));

const localDate = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
};
const dayLabel = (iso) => {
  if (!iso) return "";
  const date = new Date(`${iso}T12:00:00+08:00`);
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" }).format(date);
};
const bookFor = (unit) => CATALOGUE_BY_SLUG.get(String(unit || "").split("::")[0]) || null;
const isLens = (tag) => LENSES.has(tag);
const isCheckpoint = (tag) => String(tag || "").startsWith("checkpoint:");
const isClaim = (tag) => String(tag || "").startsWith("claim:");
const isChallenge = (tag) => String(tag || "").startsWith("challenge:");

export function monthParts(monthKey) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthKey || ""));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  const key = `${year}-${String(month).padStart(2, "0")}`;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const start = new Date(`${key}-01T00:00:00+08:00`);
  const end = new Date(`${nextYear}-${String(nextMonth).padStart(2, "0")}-01T00:00:00+08:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { year, month, key, label: `${MONTHS[month - 1]} ${year}`, start: start.toISOString(), end: end.toISOString(), daysInMonth };
}

export function shiftMonth(monthKey, delta) {
  const parts = monthParts(monthKey);
  if (!parts) return monthKey;
  const ordinal = parts.year * 12 + (parts.month - 1) + Math.trunc(Number(delta) || 0);
  const year = Math.floor(ordinal / 12);
  const month = ((ordinal % 12) + 12) % 12 + 1;
  return `${year}-${String(month).padStart(2, "0")}`;
}

async function fetchAll(path, pageSize = 1000) {
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const page = await store.restCall(`${path}&limit=${pageSize}&offset=${offset}`).catch(() => []);
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return rows;
}

function streakOf(days) {
  const sorted = [...days].filter(Boolean).sort();
  let best = 0;
  let run = 0;
  let previous = "";
  for (const day of sorted) {
    if (previous) {
      const gap = (new Date(`${day}T00:00:00Z`) - new Date(`${previous}T00:00:00Z`)) / 86400000;
      run = gap === 1 ? run + 1 : 1;
    } else {
      run = 1;
    }
    best = Math.max(best, run);
    previous = day;
  }
  return best;
}

export function summarizeWrapped({ monthKey, events = [], notes = [], definitions = [], account = {}, parts = null }) {
  const period = parts || monthParts(monthKey) || monthParts(`${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`);
  const minuteByBook = new Map();
  const noteCountByBook = new Map();
  const bookLensCounts = new Map();
  const units = new Set();
  const activeDays = new Set();
  const lensCounts = new Map();
  const wordCounts = new Map();
  const daySeconds = new Map();
  let seconds = 0;
  let noteCount = 0;
  let checkpointCount = 0;
  let claimCount = 0;
  let challengeCount = 0;
  let line = "";

  for (const event of events) {
    const value = Number(event.seconds) || 0;
    const book = bookFor(event.unit);
    const day = localDate(event.at);
    seconds += value;
    if (day) activeDays.add(day);
    if (day) daySeconds.set(day, (daySeconds.get(day) || 0) + value);
    if (book) {
      minuteByBook.set(book.slug, (minuteByBook.get(book.slug) || 0) + value / 60);
      if (event.unit) units.add(event.unit);
    }
  }

  for (const note of notes) {
    noteCount += 1;
    const book = bookFor(note.unit);
    if (book) {
      noteCountByBook.set(book.slug, (noteCountByBook.get(book.slug) || 0) + 1);
      if (note.unit) units.add(note.unit);
    }
    if (isCheckpoint(note.tag)) checkpointCount += 1;
    else if (isClaim(note.tag)) claimCount += 1;
    else if (isChallenge(note.tag)) challengeCount += 1;
    else if (isLens(note.tag)) {
      lensCounts.set(note.tag, (lensCounts.get(note.tag) || 0) + 1);
      if (book) {
        const perBook = bookLensCounts.get(book.slug) || new Map();
        perBook.set(note.tag, (perBook.get(note.tag) || 0) + 1);
        bookLensCounts.set(book.slug, perBook);
      }
    }
    if (!isCheckpoint(note.tag) && !isClaim(note.tag) && !isChallenge(note.tag)) {
      const candidate = String(note.body || "").replace(/\s+/g, " ").trim();
      if (candidate.length >= 24 && candidate.length <= 180) line = candidate;
    }
  }

  for (const definition of definitions) {
    const word = cleanVocabularyWord(definition.word);
    if (word) wordCounts.set(word, (wordCounts.get(word) || 0) + 1);
  }

  const minutes = Math.round(seconds / 60);
  const books = [];
  for (const [slug, minutesForBook] of minuteByBook) {
    const book = CATALOGUE_BY_SLUG.get(slug);
    if (!book) continue;
    const notesForBook = noteCountByBook.get(slug) || 0;
    const lensForBook = [...(bookLensCounts.get(slug) || new Map()).entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || "";
    const chapterCount = [...units].filter((unit) => unit.startsWith(`${slug}::`)).length;
    books.push({ slug, title: book.title, author: book.author, minutes: Math.round(minutesForBook), notes: notesForBook, chapters: chapterCount, lens: lensForBook });
  }
  for (const [slug, notesForBook] of noteCountByBook) {
    if (!books.some((book) => book.slug === slug)) {
      const book = CATALOGUE_BY_SLUG.get(slug);
      if (book) books.push({ slug, title: book.title, author: book.author, minutes: 0, notes: notesForBook, chapters: 0, lens: "" });
    }
  }
  books.sort((a, b) => b.minutes - a.minutes || b.notes - a.notes || a.title.localeCompare(b.title));

  const authorMinutes = new Map();
  for (const book of books) authorMinutes.set(book.author, (authorMinutes.get(book.author) || 0) + book.minutes);
  const topAuthor = [...authorMinutes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || "";
  const topLens = [...lensCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || "";
  const topWord = [...wordCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || "";
  const bestDay = [...daySeconds.entries()].sort((a, b) => b[1] - a[1])[0] || null;

  const persona = claimCount >= 3 ? "The Arguer"
    : checkpointCount >= 3 ? "The Closer"
    : noteCount >= 20 ? "The Noticer"
    : books.length >= 5 ? "The Wanderer"
    : minutes >= 180 ? "The Long Reader"
    : "The Reader";

  return {
    monthKey: period.key,
    monthLabel: period.label,
    year: period.year,
    month: period.month,
    penName: account.pen_name || "a reader",
    minutes,
    seconds,
    activeDays: activeDays.size,
    streak: streakOf(activeDays),
    books: books.length,
    chapters: units.size,
    notes: noteCount,
    checkpoints: checkpointCount,
    claims: claimCount,
    challenges: challengeCount,
    glosses: definitions.length,
    topBook: books[0] || null,
    bookList: books.slice(0, 9),
    topAuthor,
    topLens,
    topWord,
    line,
    persona,
    bestDay: bestDay ? { date: bestDay[0], label: dayLabel(bestDay[0]), minutes: Math.round(bestDay[1] / 60) } : null,
    days: Array.from({ length: period.daysInMonth }, (_, index) => {
      const key = `${period.key}-${String(index + 1).padStart(2, "0")}`;
      return { key, day: index + 1, minutes: Math.round((daySeconds.get(key) || 0) / 60) };
    }),
    hasData: events.length > 0 || notes.length > 0 || definitions.length > 0,
  };
}

export async function wrappedFor(accountId, monthKey) {
  const parts = monthParts(monthKey);
  if (!parts) throw new Error("invalid month");
  const [events, notes, definitions] = await Promise.all([
    fetchAll(`/events?kind=eq.beat&account_id=eq.${enc(accountId)}&at=gte.${enc(parts.start)}&at=lt.${enc(parts.end)}&select=at,unit,seconds&order=at.asc`),
    fetchAll(`/notes?account_id=eq.${enc(accountId)}&created_at=gte.${enc(parts.start)}&created_at=lt.${enc(parts.end)}&deleted_at=is.null&select=unit,tag,body,quote,shared,created_at&order=created_at.asc`),
    fetchAll(`/definitions?account_id=eq.${enc(accountId)}&created_at=gte.${enc(parts.start)}&created_at=lt.${enc(parts.end)}&select=word,body,language,created_at&order=created_at.asc`),
  ]);
  const accountRows = await store.restCall(`/accounts?id=eq.${enc(accountId)}&select=id,pen_name,role&limit=1`).catch(() => []);
  return summarizeWrapped({ monthKey: parts.key, events, notes, definitions, account: accountRows[0] || {}, parts });
}
