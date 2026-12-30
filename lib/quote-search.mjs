// CROSS-BOOK QUOTE SEARCH — server-side only.
//
// The public shelf index is deliberately small. A class-room quote must be able
// to reach any passage in any book, so search runs against the full corpus in
// Postgres. The server resolves every reference against that corpus again when
// a message is written: the browser can choose a passage, never invent one.

import * as store from "./store.mjs";

export const QUOTE_MIN_QUERY = 2;
export const QUOTE_MAX_WORDS = 80;
const MAX_QUERY_CHARS = 240;
const MAX_TERMS = 10;
const STOP_WORDS = new Set([
  // PostgreSQL's English text-search configuration stop list. Matching it
  // matters because to_tsquery drops these words and keeps positions.
  "i", "me", "my", "myself", "we", "our", "ours", "ourselves", "you", "your", "yours", "yourself", "yourselves",
  "he", "him", "his", "himself", "she", "her", "hers", "herself", "it", "its", "itself", "they", "them", "their",
  "theirs", "themselves", "what", "which", "who", "whom", "this", "that", "these", "those", "am", "is", "are", "was",
  "were", "be", "been", "being", "have", "has", "had", "having", "do", "does", "did", "doing", "a", "an", "the",
  "and", "but", "if", "or", "because", "as", "until", "while", "of", "at", "by", "for", "with", "about", "against",
  "between", "into", "through", "during", "before", "after", "above", "below", "to", "from", "up", "down", "in",
  "out", "on", "off", "over", "under", "again", "further", "then", "once", "here", "there", "when", "where", "why",
  "how", "all", "any", "both", "each", "few", "more", "most", "other", "some", "such", "no", "nor", "not", "only",
  "own", "same", "so", "than", "too", "very", "s", "t", "can", "will", "just", "don", "should", "now",
]);

const normalize = (value) => String(value || "").normalize("NFKC").toLowerCase();
const WORD_RE = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;

/** Every token in order, stop words included, for phrase distance and literal fallback. */
function rawWords(query, limit = 14) {
  const source = normalize(query).slice(0, MAX_QUERY_CHARS);
  const words = [];
  for (const match of source.matchAll(WORD_RE)) {
    const word = match[0].replace(/['’]/g, "").slice(0, 60);
    if (word) words.push(word);
    if (words.length >= limit) break;
  }
  return words;
}

/** Plain words only, so punctuation can never become tsquery syntax. */
export function queryTerms(query) {
  const source = normalize(query).slice(0, MAX_QUERY_CHARS);
  const seen = new Set();
  const terms = [];
  for (const match of source.matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)) {
    const term = match[0].replace(/['’]/g, "");
    if (!term || STOP_WORDS.has(term) || seen.has(term)) continue;
    seen.add(term);
    terms.push(term);
    if (terms.length >= MAX_TERMS) break;
  }
  return terms;
}

/** Every word is a prefix lexeme joined by AND: useful while typing a quotation. */
export function quoteTsQuery(query) {
  const terms = queryTerms(query);
  return terms.map((term) => `${term.slice(0, 60)}:*`).join(" & ");
}

/** Adjacent-in-order query. Stop words are deliberately kept: Postgres uses
 *  them as distance markers, so "storm of grief" matches the real phrase while
 *  "storm grief" does not pretend two separated words were adjacent. */
export function quotePhraseTsQuery(query) {
  const all = rawWords(query);
  if (all.length < 2) return "";
  // to_tsquery discards stop words, which would silently remove the gap. Keep
  // only content terms but connect them with the original token distance.
  const kept = [];
  all.forEach((term, index) => {
    if (!STOP_WORDS.has(term)) kept.push({ term, index });
  });
  if (kept.length < 2) return "";
  return kept.map((item, position) => {
    if (position === 0) return `${item.term}:*`;
    const gap = item.index - kept[position - 1].index;
    return (gap === 1 ? " <-> " : ` <${gap}> `) + `${item.term}:*`;
  }).join("");
}

export function queryUsable(query) {
  // A quotation such as "to be or not to be" is all stop words but still a
  // real search; it uses the literal fallback in searchQuotes.
  return rawWords(query).length > 0 && String(query || "").trim().length >= QUOTE_MIN_QUERY;
}

export function wordTokens(text) {
  return String(text || "").split(/\s+/).filter(Boolean);
}

const normWord = (word) => normalize(word).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

function termMatches(word, term) {
  if (!word || !term) return false;
  if (word === term || word.startsWith(term)) return true;
  // English stemming is handled by the database for matching. This looser check
  // only helps pick the snippet around a matched form such as gave/given.
  if (term.length >= 5) return word.startsWith(term.slice(0, Math.max(3, term.length - 2)));
  return false;
}

/**
 * Strip the highlight markers and surrounding ellipsis from ts_headline's
 * fragment, then locate those exact words in the normalised unit.
 */
export function passageFromHeadline(text, headline, query) {
  const tokens = wordTokens(text);
  if (!tokens.length) return null;
  const cleaned = String(headline || "")
    .replace(/[⟦⟧]/g, "")
    .replace(/^(?:\.\.\.|…)\s*/, "")
    .replace(/\s*(?:\.\.\.|…)$/, "")
    .trim();
  if (cleaned) {
    const at = String(text).indexOf(cleaned);
    if (at >= 0) {
      const start = wordTokens(text.slice(0, at)).length;
      const count = wordTokens(cleaned).length;
      const end = Math.min(tokens.length - 1, start + count - 1);
      if (start >= 0 && start < tokens.length && end >= start && count > 0) {
        return {
          startWord: start,
          endWord: end,
          text: tokens.slice(start, end + 1).join(" "),
          source: "headline",
        };
      }
    }
  }
  return passageByTerms(tokens, query);
}

/** Fallback for any database headline that cannot be located verbatim. */
export function passageByTerms(tokens, query, windowSize = 32) {
  if (!tokens.length) return null;
  const contentTerms = queryTerms(query);
  const terms = contentTerms.length ? contentTerms : rawWords(query);
  const words = tokens.map(normWord);
  const size = Math.max(8, Math.min(48, windowSize));
  let bestStart = 0;
  let bestScore = -1;
  let bestHits = 0;
  const consider = (start) => {
    const end = Math.min(tokens.length - 1, start + size - 1);
    let score = 0;
    let hits = 0;
    for (const term of terms) {
      if (words.slice(start, end + 1).some((word) => termMatches(word, term))) {
        hits += 1;
        score += 4;
      }
    }
    if (hits === 0) return;
    // A phrase window is more useful than one that merely shares a word.
    if (hits > bestHits || (hits === bestHits && score > bestScore)) {
      bestHits = hits;
      bestScore = score;
      bestStart = start;
    }
  };
  for (const term of terms) {
    for (let index = 0; index < words.length; index += 1) {
      if (!termMatches(words[index], term)) continue;
      consider(Math.max(0, index - 4));
      consider(Math.max(0, index - 12));
    }
  }
  const end = Math.min(tokens.length - 1, bestStart + size - 1);
  return {
    startWord: bestStart,
    endWord: end,
    text: tokens.slice(bestStart, end + 1).join(" "),
    source: bestHits ? "terms" : "start",
  };
}

export function shapeSearchRows(rows, query) {
  const out = [];
  const seen = new Set();
  for (const row of rows || []) {
    if (!row || !row.unit_key || !row.text) continue;
    const offset = Number(row.word_start || 0);
    const passage = passageFromHeadline(row.text, row.headline, query);
    if (!passage) continue;
    const startWord = offset + passage.startWord;
    const endWord = offset + passage.endWord;
    const key = `${row.unit_key}:${startWord}:${endWord}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      unitKey: row.unit_key,
      book: row.book_slug,
      chapter: String(row.chapter),
      unitTitle: row.unit_title,
      bookTitle: row.book_title,
      author: row.author || "",
      genre: row.genre || "",
      startWord,
      endWord,
      text: passage.text,
      href: `/book/${encodeURIComponent(row.book_slug)}/${encodeURIComponent(row.chapter)}/?quote=${startWord}-${endWord}`,
    });
  }
  return out;
}

export async function searchQuotes(query, { limit = 6 } = {}) {
  if (!queryUsable(query)) return [];
  const count = Math.max(1, Math.min(8, Math.floor(Number(limit) || 6)));
  const phrase = quotePhraseTsQuery(query);
  let rows = [];
  if (phrase) {
    rows = await store.restCall("/rpc/search_quote_units", {
      method: "POST",
      body: { p_tsquery: phrase, p_limit: count },
    });
  }
  if ((!Array.isArray(rows) || !rows.length) && !queryTerms(query).length) {
    const tsquery = quoteTsQuery(query);
    if (tsquery) {
      rows = await store.restCall("/rpc/search_quote_units", {
        method: "POST",
        body: { p_tsquery: tsquery, p_limit: count },
      });
    }
  }
  if ((!Array.isArray(rows) || !rows.length)) {
    // All-stop-word quotations ("to be or not to be") cannot form a tsquery.
    // Search the canonical text literally so the phrase is still findable.
    const words = rawWords(query);
    if (words.length >= 2) {
      const pattern = words.join(" ");
      const literal = await store.restCall(
        `/quote_corpus?text=ilike.${encodeURIComponent(`%${pattern}%`)}&select=unit_key,word_start,word_end,book_slug,chapter,unit_title,book_title,author,genre,text&order=book_slug.asc&order=chapter.asc&order=word_start.asc&limit=${count}`,
      ).catch(() => []);
      rows = (Array.isArray(literal) ? literal : []).map((row) => ({ ...row, headline: "" }));
    }
  }
  return shapeSearchRows(Array.isArray(rows) ? rows : [], query);
}

/**
 * Resolve a browser-supplied range against the canonical corpus. The returned
 * object is the only thing stored on the message; the client's copy is ignored.
 */
export async function resolveQuoteRange({ unitKey, startWord, endWord }) {
  const key = String(unitKey || "").trim().slice(0, 240);
  if (!key) return null;
  const start = Number(startWord);
  const end = Number(endWord);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start) return null;
  if (end - start + 1 > QUOTE_MAX_WORDS) return null;
  const rows = await store.restCall(
    `/quote_corpus?unit_key=eq.${encodeURIComponent(key)}&word_start=lte.${end}&word_end=gte.${start}&select=unit_key,word_start,word_end,book_slug,chapter,unit_title,book_title,author,genre,href,text&order=word_start.asc&limit=40`,
  ).catch(() => []);
  const row = rows[0];
  if (!row) return null;
  const wanted = new Map();
  for (const chunk of rows) {
    const tokens = wordTokens(chunk.text);
    const offset = Number(chunk.word_start || 0);
    for (let index = 0; index < tokens.length; index += 1) {
      const globalIndex = offset + index;
      if (globalIndex >= start && globalIndex <= end && !wanted.has(globalIndex)) wanted.set(globalIndex, tokens[index]);
    }
  }
  const parts = [];
  for (let index = start; index <= end; index += 1) {
    if (!wanted.has(index)) return null;
    parts.push(wanted.get(index));
  }
  const text = parts.join(" ");
  if (!text) return null;
  return {
    type: "quote",
    unitKey: row.unit_key,
    book: row.book_slug,
    chapter: String(row.chapter),
    start,
    end,
    text,
    unitTitle: row.unit_title,
    bookTitle: row.book_title,
    author: row.author || "",
    genre: row.genre || "",
    href: `/book/${encodeURIComponent(row.book_slug)}/${encodeURIComponent(row.chapter)}/?quote=${start}-${end}`,
  };
}
