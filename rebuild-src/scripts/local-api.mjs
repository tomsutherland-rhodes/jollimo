// LOCAL-ONLY annotation API. Binds to loopback and writes only .data/rebuild.db.
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { screenCommentary } from "./commentary-guard.mjs";

const PORT = Number(process.env.LOCAL_API_PORT || 4322);
const ORIGIN = "http://127.0.0.1:4321";
const SESSION_SECRET = process.env.LOCAL_SESSION_SECRET || randomUUID();
const SESSION_COOKIE = "jollimo_local_session";
const LOCAL_ACCOUNTS = {
  pupil: { id: "local-test", penName: "Local Tester", role: "pupil" },
  teacher: { id: "local-teacher", penName: "Local Teacher", role: "teacher" },
};
const CEFR = JSON.parse(readFileSync("src/data/cefr.json", "utf8")).words;
const db = new DatabaseSync(".data/rebuild.db");
db.exec("PRAGMA foreign_keys = ON");
db.prepare("INSERT OR IGNORE INTO accounts (id,pen_name,role) VALUES (?,?,?)").run("local-test", "Local Tester", "pupil");
db.prepare("INSERT OR IGNORE INTO accounts (id,pen_name,role) VALUES (?,?,?)").run("local-teacher", "Local Teacher", "teacher");

const normalizeWord = (value) => String(value || "").toLowerCase().replace(/[’]/g, "'").replace(/^[^a-z]+|[^a-z]+$/g, "");
const cefrFor = (value) => {
  const word = normalizeWord(value);
  if (!word) return null;
  const variants = new Set([word, word.replace(/'s$/, ""), word.replace(/s$/, ""), word.replace(/es$/, ""), word.replace(/ed$/, ""), word.replace(/ied$/, "y"), word.replace(/ing$/, ""), word.replace(/ingly$/, ""), word.replace(/ly$/, ""), word.replace(/er$/, ""), word.replace(/est$/, ""), word.replace(/ment$/, "")]);
  let best = null;
  for (const variant of variants) {
    const level = CEFR[variant];
    if (level === "C2" || (level === "C1" && !best)) best = level;
  }
  return best;
};

const json = (res, status, data, headers = {}) => {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": ORIGIN,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "content-type",
    "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
    "cache-control": "no-store",
    ...headers,
  });
  res.end(JSON.stringify(data));
};

const readBody = (req) => new Promise((resolve, reject) => {
  let raw = "";
  req.on("data", (chunk) => { raw += chunk; if (raw.length > 100000) req.destroy(); });
  req.on("end", () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch (error) { reject(error); } });
  req.on("error", reject);
});

const signSession = (account) => {
  const payload = Buffer.from(JSON.stringify({ ...account, iat: Date.now() })).toString("base64url");
  const signature = createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  return `${payload}.${signature}`;
};

const sessionFor = (req) => {
  const cookie = String(req.headers.cookie || "").split(";").map((part) => part.trim()).find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  if (!cookie) return null;
  const token = cookie.slice(SESSION_COOKIE.length + 1);
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  try {
    if (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!data?.id || !data?.role || Date.now() - Number(data.iat || 0) > 7 * 86400000) return null;
    const account = LOCAL_ACCOUNTS[data.role];
    return account && account.id === data.id ? account : null;
  } catch {
    return null;
  }
};

const sessionCookie = (account) => `${SESSION_COOKIE}=${signSession(account)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800`;
const clearSessionCookie = () => `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;

const locateWord = (unit, value) => {
  const normalized = normalizeWord(value);
  if (!normalized) return null;
  const tokens = String(unit.text || "").split(/\s+/).filter(Boolean);
  const from = tokens.findIndex((token) => normalizeWord(token) === normalized);
  if (from === -1) return null;
  const text = String(unit.text || "");
  const escaped = normalized.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`\\b${escaped}\\b`, "i").exec(text);
  if (!match) return null;
  const before = text.slice(0, match.index);
  const start = Math.max(before.lastIndexOf("."), before.lastIndexOf("!"), before.lastIndexOf("?"), before.lastIndexOf("\n\n")) + 1;
  const after = text.slice(match.index + match[0].length);
  const endMatch = after.match(/[.!?](?=\s|$)/);
  const end = match.index + match[0].length + (endMatch ? endMatch.index + 1 : Math.min(after.length, 260));
  const quote = text.slice(start, end).replace(/\s+/g, " ").trim().slice(0, 300);
  return { from, to: from, quote };
};

const unitFor = db.prepare("SELECT u.id, u.words, u.text FROM units u JOIN books b ON b.slug=u.book_slug WHERE b.slug=? AND u.unit_index=?");
const definitionsFor = db.prepare(`SELECT d.id, d.word, d.normalized, d.cefr, d.body, d.from_word, d.to_word, d.quote, d.created_at, p.pen_name
  FROM word_definitions d JOIN accounts p ON p.id=d.account_id WHERE d.unit_id=? ORDER BY d.created_at DESC`);
const definitionByWord = db.prepare(`SELECT d.id, d.word, d.normalized, d.cefr, d.body, d.from_word, d.to_word, d.quote, d.created_at, p.pen_name
  FROM word_definitions d JOIN accounts p ON p.id=d.account_id WHERE d.normalized=?`);
const notesFor = db.prepare(`SELECT a.id, a.legacy_id, a.from_word, a.to_word, a.quote, a.body, a.tag, a.created_at, a.parent_id, a.thread_id, a.held, p.pen_name, p.role
  FROM annotations a JOIN accounts p ON p.id=a.account_id WHERE a.unit_id=? ORDER BY a.created_at DESC`);
const insert = db.prepare(`INSERT INTO annotations (id,legacy_id,unit_id,account_id,from_word,to_word,quote,body,tag,held,created_at,parent_id,thread_id)
  VALUES (?,?,?,?,?,?,?,?,?,0,?,?,?)`);
const noteById = db.prepare(`SELECT a.id, a.unit_id, a.from_word, a.to_word, a.quote, a.body, a.tag, a.created_at, a.parent_id, a.thread_id, a.held, p.pen_name, p.role
  FROM annotations a JOIN accounts p ON p.id=a.account_id WHERE a.id=?`);
const insertDefinition = db.prepare(`INSERT INTO word_definitions
  (id,word,normalized,cefr,body,unit_id,from_word,to_word,quote,account_id,created_at)
  VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
const liftsForUnit = db.prepare(`SELECT l.note_id, l.reason, l.created_at FROM lifts l JOIN annotations a ON a.id=l.note_id WHERE a.unit_id=? ORDER BY l.created_at DESC`);
const insertLift = db.prepare("INSERT OR IGNORE INTO lifts (note_id,account_id,reason,created_at) VALUES (?,?,?,?)");
const deleteLift = db.prepare("DELETE FROM lifts WHERE note_id=? AND account_id=?");
const threadFor = db.prepare(`WITH RECURSIVE thread(id) AS (
  SELECT id FROM annotations WHERE id=?
  UNION ALL
  SELECT a.id FROM annotations a JOIN thread t ON a.parent_id=t.id
)
SELECT a.id, a.from_word, a.to_word, a.quote, a.body, a.tag, a.created_at, a.parent_id, a.thread_id, a.held, p.pen_name, p.role
FROM annotations a JOIN accounts p ON p.id=a.account_id JOIN thread t ON t.id=a.id
ORDER BY a.created_at ASC`);

createServer(async (req, res) => {
  if (req.method === "OPTIONS") return json(res, 204, {});
  const url = new URL(req.url, "http://127.0.0.1");
  try {
    if (url.pathname === "/api/health") {
      return json(res, 200, {
        ok: true,
        local: true,
        database: ".data/rebuild.db",
        units: Number(db.prepare("SELECT count(*) n FROM units").get().n),
        annotations: Number(db.prepare("SELECT count(*) n FROM annotations").get().n),
      });
    }
    if (url.pathname === "/api/definitions" && req.method === "GET") {
      const unit = unitFor.get(String(url.searchParams.get("book") || ""), Number(url.searchParams.get("chapter") || 0));
      if (!unit) return json(res, 404, { ok: false, error: "no such unit" });
      const definitions = definitionsFor.all(unit.id).map((row) => ({
        id: row.id, word: row.word, cefr: row.cefr, body: row.body, from: row.from_word, to: row.to_word,
        quote: row.quote, created: row.created_at, penName: row.pen_name,
      }));
      return json(res, 200, { ok: true, local: true, definitions });
    }
    if (url.pathname === "/api/definition" && req.method === "GET") {
      const normalized = normalizeWord(url.searchParams.get("word") || "");
      const row = normalized ? definitionByWord.get(normalized) : null;
      if (!row) return json(res, 404, { ok: false, error: "not defined yet" });
      return json(res, 200, { ok: true, local: true, definition: { id: row.id, word: row.word, normalized, cefr: row.cefr, body: row.body, quote: row.quote, penName: row.pen_name } });
    }
    if (url.pathname === "/api/definitions" && req.method === "POST") {
      const session = sessionFor(req);
      if (!session) return json(res, 401, { ok: false, code: "sign_in_required", error: "Sign in to define a word." });
      const body = await readBody(req);
      const unit = unitFor.get(String(body.book || ""), Number(body.chapter || 0));
      if (!unit) return json(res, 404, { ok: false, error: "no such unit" });
      const word = String(body.word || "").trim();
      const text = String(body.body || "").trim().slice(0, 240);
      if (!word || !text) return json(res, 400, { ok: false, error: "A word and a definition are required." });
      const normalized = normalizeWord(word);
      const level = cefrFor(word);
      if (!normalized || !level) {
        return json(res, 422, { ok: false, code: "cefr", error: "Only C1/C2 vocabulary can be defined here. This word is not in the local above-B2 list." });
      }
      const anchor = locateWord(unit, word);
      if (!anchor) return json(res, 400, { ok: false, error: "That word does not appear in this text." });
      const existing = definitionByWord.get(normalized);
      if (existing) {
        return json(res, 409, {
          ok: false, code: "already_defined",
          error: `${existing.word} is already defined by ${existing.pen_name}. Only one active definition is allowed.`,
          existing: { word: existing.word, cefr: existing.cefr, body: existing.body, penName: existing.pen_name },
        });
      }
      const id = randomUUID();
      try {
        insertDefinition.run(id, word, normalized, level, text, unit.id, anchor.from, anchor.to, anchor.quote, session.id, new Date().toISOString());
      } catch (error) {
        return json(res, 409, { ok: false, code: "already_defined", error: "That word already has an active definition." });
      }
      return json(res, 201, {
        ok: true, local: true,
        definition: { id, word, normalized, cefr: level, body: text, from: anchor.from, to: anchor.to, quote: anchor.quote, penName: session.penName },
      });
    }
    if (url.pathname.startsWith("/api/definitions/") && req.method === "DELETE") {
      const id = url.pathname.slice("/api/definitions/".length);
      const deleted = db.prepare("DELETE FROM word_definitions WHERE id=?").run(id);
      return json(res, 200, { ok: true, local: true, deleted: Number(deleted.changes) });
    }
    if (url.pathname === "/api/session" && req.method === "GET") {
      const account = sessionFor(req);
      return json(res, 200, { ok: true, local: true, account });
    }
    if (url.pathname === "/api/session" && req.method === "POST") {
      const body = await readBody(req);
      const account = LOCAL_ACCOUNTS[String(body.as || "")];
      if (!account) return json(res, 400, { ok: false, error: "Choose pupil or teacher." });
      return json(res, 200, { ok: true, local: true, account }, { "set-cookie": sessionCookie(account) });
    }
    if (url.pathname === "/api/session" && req.method === "DELETE") {
      return json(res, 200, { ok: true, local: true, account: null }, { "set-cookie": clearSessionCookie() });
    }
    if (url.pathname === "/api/search" && req.method === "GET") {
      const q = String(url.searchParams.get("q") || "").trim().slice(0, 80);
      if (q.length < 2) return json(res, 200, { ok: true, local: true, query: q, results: [] });
      const escaped = q.toLowerCase().replace(/[\\%_]/g, "\\$&");
      const like = `%${escaped}%`;
      const where = `lower(u.text) LIKE ? ESCAPE '\\' OR lower(u.title) LIKE ? ESCAPE '\\' OR lower(b.title) LIKE ? ESCAPE '\\'`;
      const total = Number(db.prepare(`SELECT count(*) n FROM units u JOIN books b ON b.slug = u.book_slug WHERE ${where}`).get(like, like, like).n);
      const rows = db.prepare(`SELECT b.slug, b.title AS book_title, b.author, u.unit_index, u.title AS unit_title, u.text
        FROM units u JOIN books b ON b.slug = u.book_slug
        WHERE ${where}
        ORDER BY b.author, b.title, u.unit_index LIMIT 50`).all(like, like, like);
      const results = rows.map((row) => {
        const flat = String(row.text || "").replace(/\s+/g, " ");
        const index = flat.toLowerCase().indexOf(q.toLowerCase());
        const start = Math.max(0, index - 90);
        const snippet = flat.slice(start, start + 260).trim();
        return {
          book: row.slug, bookTitle: row.book_title, author: row.author,
          chapter: row.unit_index, chapterTitle: row.unit_title,
          href: `/book/${row.slug}/${row.unit_index}`,
          snippet: `${start > 0 ? "…" : ""}${snippet}${start + 260 < flat.length ? "…" : ""}`,
        };
      });
      return json(res, 200, { ok: true, local: true, query: q, total, results });
    }
    if (url.pathname === "/api/lifts" && req.method === "GET") {
      const unit = unitFor.get(String(url.searchParams.get("book") || ""), Number(url.searchParams.get("chapter") || 0));
      if (!unit) return json(res, 404, { ok: false, error: "no such unit" });
      return json(res, 200, { ok: true, local: true, lifts: liftsForUnit.all(unit.id).map((row) => row.note_id) });
    }
    if (url.pathname === "/api/lifts" && req.method === "POST") {
      const session = sessionFor(req);
      if (!session) return json(res, 401, { ok: false, code: "sign_in_required", error: "Sign in to lift a note." });
      if (session.role !== "teacher") return json(res, 403, { ok: false, code: "teacher_only", error: "Only a teacher can lift a note." });
      const body = await readBody(req);
      const note = noteById.get(String(body.note_id || ""));
      if (!note) return json(res, 404, { ok: false, error: "no such note" });
      insertLift.run(note.id, session.id, "local teacher lift", new Date().toISOString());
      return json(res, 200, { ok: true, local: true, lifted: true, note_id: note.id });
    }
    if (url.pathname.startsWith("/api/lifts/") && req.method === "DELETE") {
      const session = sessionFor(req);
      if (!session) return json(res, 401, { ok: false, code: "sign_in_required", error: "Sign in to remove a lift." });
      if (session.role !== "teacher") return json(res, 403, { ok: false, code: "teacher_only", error: "Only a teacher can remove a lift." });
      const noteId = decodeURIComponent(url.pathname.slice("/api/lifts/".length));
      const deleted = deleteLift.run(noteId, session.id);
      return json(res, 200, { ok: true, local: true, deleted: Number(deleted.changes) });
    }
    if (url.pathname === "/api/notes" && req.method === "GET") {
      const unit = unitFor.get(String(url.searchParams.get("book") || ""), Number(url.searchParams.get("chapter") || 0));
      if (!unit) return json(res, 404, { ok: false, error: "no such unit" });
      const notes = notesFor.all(unit.id).map((note) => ({
        id: note.id, from: note.from_word, to: note.to_word, quote: note.quote, body: note.body, tag: note.tag,
        created: note.created_at, parentId: note.parent_id, threadId: note.thread_id, held: Boolean(note.held),
        penName: note.pen_name, role: note.role,
      }));
      return json(res, 200, { ok: true, local: true, notes });
    }
    if (url.pathname === "/api/thread" && req.method === "GET") {
      const requested = noteById.get(String(url.searchParams.get("id") || ""));
      if (!requested) return json(res, 404, { ok: false, error: "no such note" });
      const rootId = requested.thread_id || requested.parent_id || requested.id;
      const root = noteById.get(rootId) || requested;
      const notes = threadFor.all(root.id).map((note) => ({
        id: note.id, from: note.from_word, to: note.to_word, quote: note.quote, body: note.body, tag: note.tag,
        created: note.created_at, parentId: note.parent_id, threadId: note.thread_id, held: Boolean(note.held),
        penName: note.pen_name, role: note.role,
      }));
      return json(res, 200, {
        ok: true, local: true,
        anchor: { from: root.from_word, to: root.to_word, quote: root.quote },
        root: notes.find((note) => note.id === root.id) || null,
        replies: notes.filter((note) => note.id !== root.id),
      });
    }
    if (url.pathname === "/api/notes" && req.method === "POST") {
      const session = sessionFor(req);
      if (!session) return json(res, 401, { ok: false, code: "sign_in_required", error: "Sign in to write." });
      const body = await readBody(req);
      const unit = unitFor.get(String(body.book || ""), Number(body.chapter || 0));
      if (!unit) return json(res, 404, { ok: false, error: "no such unit" });
      const text = String(body.body || "").trim().slice(0, 240);
      if (!text) return json(res, 400, { ok: false, error: "Write what you notice." });
      const parentId = body.parent_id ? String(body.parent_id) : null;
      const parent = parentId ? noteById.get(parentId) : null;
      if (parentId && !parent) return json(res, 404, { ok: false, error: "parent note not found" });
      if (parent && Number(parent.unit_id) !== Number(unit.id)) return json(res, 400, { ok: false, error: "reply must stay in the same text" });
      const from = parent ? Number(parent.from_word) : Math.max(0, Math.min(Number(unit.words || 0), Number(body.from) || 0));
      const to = parent ? Number(parent.to_word) : Math.max(from, Math.min(Number(unit.words || 0), Number(body.to) || from));
      const quote = parent ? String(parent.quote || "") : String(body.quote || "").slice(0, 300);
      const guard = await screenCommentary(text, quote);
      if (guard.verdict === "esl_support") {
        return json(res, 422, {
          ok: false,
          code: "esl_in_commentary",
          error: guard.reason || "That belongs in ESL support, not literary commentary.",
          guard: { source: guard.source, confidence: guard.confidence },
        });
      }
      if (guard.verdict === "unclear") {
        return json(res, 422, {
          ok: false,
          code: "guard_unclear",
          error: "The guard could not tell whether this is commentary or ESL support. Put definitions in ESL support.",
          guard: { source: guard.source, confidence: guard.confidence },
        });
      }
      if (guard.verdict === "guard_error") {
        return json(res, 503, {
          ok: false,
          code: "guard_unavailable",
          error: "The commentary guard is unavailable. Nothing was saved.",
          guard: { source: guard.source, reason: guard.reason },
        });
      }
      const tag = parent ? "reply" : (["interpretation", "character", "narration", "imagery", "structure", "setting", "commentary"].includes(String(body.tag || "").toLowerCase()) ? String(body.tag).toLowerCase() : "commentary");
      const threadId = parent ? (parent.thread_id || parent.parent_id || parent.id) : null;
      const id = randomUUID();
      insert.run(id, null, unit.id, session.id, from, to, quote, text, tag, new Date().toISOString(), parent ? parent.id : null, threadId);
      return json(res, 201, {
        ok: true, local: true,
        note: { id, from, to, quote, body: text, tag, parentId: parent ? parent.id : null, threadId, penName: session.penName, role: session.role },
      });
    }
    if (url.pathname.startsWith("/api/notes/") && req.method === "DELETE") {
      const id = url.pathname.slice("/api/notes/".length);
      const deleted = db.prepare("DELETE FROM annotations WHERE id=?").run(id);
      return json(res, 200, { ok: true, local: true, deleted: Number(deleted.changes) });
    }
    return json(res, 404, { ok: false, error: "not found" });
  } catch (error) {
    return json(res, 500, { ok: false, error: String(error.message) });
  }
}).listen(PORT, "127.0.0.1", () => console.log(`local annotation API http://127.0.0.1:${PORT}`));
