// READING WRAPPED — a private, year-scoped recap of one reader's own work.
// No Spotify, no external API, no public sharing URL.
import * as store from "./store.mjs";
import { CATALOGUE } from "./catalogue.mjs";
import { cleanVocabularyWord } from "./vocabulary.mjs";

const enc = encodeURIComponent;
const LENSES = new Set(["Interpretation", "Character", "Narration", "Setting", "Structure", "Imagery", "Style", "Theme", "Conflict", "Pacing"]);
const CATALOGUE_BY_SLUG = new Map(CATALOGUE.map((book) => [book.slug, book]));
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const localDate = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
};
const localMonth = (value) => localDate(value).slice(0, 7);
const dayLabel = (iso) => {
  if (!iso) return "";
  const date = new Date(`${iso}T12:00:00+08:00`);
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" }).format(date);
};
const monthLabel = (key) => {
  const index = Number(String(key).slice(5, 7)) - 1;
  return MONTHS[index] || key;
};
const bookFor = (unit) => CATALOGUE_BY_SLUG.get(String(unit || "").split("::")[0]) || null;
const isLens = (tag) => LENSES.has(tag);
const isCheckpoint = (tag) => String(tag || "").startsWith("checkpoint:");
const isClaim = (tag) => String(tag || "").startsWith("claim:");
const isChallenge = (tag) => String(tag || "").startsWith("challenge:");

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

export function summarizeWrapped({ year, events = [], notes = [], definitions = [], account = {} }) {
  const minuteByBook = new Map();
  const noteCountByBook = new Map();
  const units = new Set();
  const activeDays = new Set();
  const monthMinutes = new Map();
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
    if (day) monthMinutes.set(day.slice(0, 7), (monthMinutes.get(day.slice(0, 7)) || 0) + value / 60);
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
    else if (isLens(note.tag)) lensCounts.set(note.tag, (lensCounts.get(note.tag) || 0) + 1);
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
    const chapterCount = [...units].filter((unit) => unit.startsWith(`${slug}::`)).length;
    books.push({ slug, title: book.title, author: book.author, minutes: Math.round(minutesForBook), notes: notesForBook, chapters: chapterCount });
  }
  for (const [slug, notesForBook] of noteCountByBook) {
    if (!books.some((book) => book.slug === slug)) {
      const book = CATALOGUE_BY_SLUG.get(slug);
      if (book) books.push({ slug, title: book.title, author: book.author, minutes: 0, notes: notesForBook, chapters: 0 });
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
    year,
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
    topAuthor,
    topLens,
    topWord,
    line,
    persona,
    bestDay: bestDay ? { date: bestDay[0], label: dayLabel(bestDay[0]), minutes: Math.round(bestDay[1] / 60) } : null,
    months: Array.from({ length: 12 }, (_, index) => {
      const key = `${year}-${String(index + 1).padStart(2, "0")}`;
      return { key, label: MONTHS[index], minutes: Math.round((monthMinutes.get(key) || 0)) };
    }).map((month) => {
      // monthMinutes is filled from reading events below.
      return month;
    }),
    hasData: events.length > 0 || notes.length > 0 || definitions.length > 0,
  };
}

export async function wrappedFor(accountId, year) {
  const start = new Date(`${year}-01-01T00:00:00+08:00`).toISOString();
  const end = new Date(`${year + 1}-01-01T00:00:00+08:00`).toISOString();
  const [events, notes, definitions] = await Promise.all([
    fetchAll(`/events?kind=eq.beat&account_id=eq.${enc(accountId)}&at=gte.${enc(start)}&at=lt.${enc(end)}&select=at,unit,seconds&order=at.asc`),
    fetchAll(`/notes?account_id=eq.${enc(accountId)}&created_at=gte.${enc(start)}&created_at=lt.${enc(end)}&deleted_at=is.null&select=unit,tag,body,quote,shared,created_at&order=created_at.asc`),
    fetchAll(`/definitions?account_id=eq.${enc(accountId)}&created_at=gte.${enc(start)}&created_at=lt.${enc(end)}&select=word,body,language,created_at&order=created_at.asc`),
  ]);
  const accountRows = await store.restCall(`/accounts?id=eq.${enc(accountId)}&select=id,pen_name,role&limit=1`).catch(() => []);
  return summarizeWrapped({ year, events, notes, definitions, account: accountRows[0] || {} });
}
