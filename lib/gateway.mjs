// THE DOOR — SERVER, TALKING TO SUPABASE.
//
// Same routes and the same rules as the SQLite version; the difference is that the state lives in Postgres, so the door
// survives the laptop being closed. Everything the specification asks for is enforced here, not in the pages:
//
//   * one uniform error for a wrong number, a wrong password and an unenrolled account;
//   * an enrolment token that is single-use and expires;
//   * a session that ends at the end of the day;
//   * up to three live devices are admitted; a fourth is held for a teacher to release;
//   * reading credited per leaf by heartbeat, at most 8 seconds a beat, dropped after a 45-second gap;
//   * a chapter that is not "complete" until an anchored note exists.

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { randomUUID, createHash } from "node:crypto";
import * as store from "./store.mjs";
import { passwordView, loginView, assignmentsView, enrolView, heldView, notice, readView, consoleView, readerView, tokensView, frontView, joinView, slipsView, profileView, privacyView, deletedView, socialView } from "./views.mjs";
import { homeView } from "./home-view.mjs";
import { intertextPickerView, intertextDetailView } from "./intertext-view.mjs";
import { CATALOGUE } from "./catalogue.mjs";
import { telemetryView } from "./views-telemetry.mjs";
import { logEvent, eventsSince } from "./events.mjs";
import { OFFLINE_BEAT_KIND, OFFLINE_MAX_AGE_MS, planOfflineBeats } from "./offline-beats.mjs";
import { planEngagedBeat } from "./engaged-beats.mjs";
import {
  UNIFORM_ERROR, digitsOf, hashPassword, checkPassword, identifierFor, newId, newToken, hashToken, enrolmentCode,
  endOfDay, parseCookies, cookie,
} from "./auth.mjs";
import { sealCode, openCode } from "./auth.mjs";
import { chooseField, qualificationFor, Q_MIN } from "./field.mjs";
import { cleanVocabularyWord, isVocabularyWord } from "./vocabulary.mjs";
import { isKnownNoteTag } from "./tags.mjs";
import { isAnnotationFamily, isKnownAnnotationPair } from "./annotation-taxonomy.mjs";
import { fieldForThreads, castVote, replyToThread, liftThread, traceThread, tracesFor, targetsFor, vetoTrace, invalidateFieldCache } from "./field-game.mjs";
import { clubsFor, createClub, joinClub, leaveClub, openText, clubView } from "./clubs.mjs";
import { clubsPage, clubPage } from "./clubs-view.mjs";
import { computeSnapshot, latestBoard } from "./club-scores.mjs";
import { standingForIds, weeklyStanding, weeklyEvidenceFor, startOfWeek, invalidateStandingCache } from "./reputation.mjs";
import { standingView, stewardReputationView, profileStandingCard } from "./reputation-view.mjs";
import { boostRowsFor, scoreCompletion } from "./boost-leaderboard.mjs";
import { boostLeaderboardView } from "./boost-leaderboard-view.mjs";
import { boardPage } from "./club-board-view.mjs";
import { threadView } from "./thread-view.mjs";
import { bannerState, saveBanner } from "./banner.mjs";
import { gameFor } from "./game-registry.mjs";
import { bannerPage } from "./banner-view.mjs";
import { classifyGloss, configureQwen, judgeBanner, looksLikeGlossRule, qwenProbe } from "./moderation-qwen.mjs";
import { promptsFor, promptById, createPrompt } from "./discourse.mjs";
import { boardForSection, boardThread, saveBoardAnswer, saveBoardComment, voteOnBoard, reportBoardItem, removeBoardItem, setBoardLock, setBoardPin, setBoardEndorse, createBoardPoll, voteOnBoardPoll } from "./board.mjs";
import { boardPage as classBoardPage, boardThreadPage } from "./board-view.mjs";
import { loadRoom, createRoomMessage, createRoomPoll, voteInPoll, toggleRoomEndorsement, setRoomPin, setRoomLock, deleteRoomMessage, waitForRoomEvents } from "./class-room.mjs";
import { classRoomPage, classRoomUnavailable } from "./class-room-view.mjs";
import { searchQuotes } from "./quote-search.mjs";
import { heatFor } from "./heat.mjs";
import { readerDetailView } from "./reader-view.mjs";
import { publicReaderView } from "./reader-public-view.mjs";
import { printView, printBookView, readerContent } from "./print-view.mjs";
import { handoutById, handoutsForSection, handoutsForReader, handoutsForClub, createHandout, acceptHandout, archiveHandout, paragraphs } from "./handouts.mjs";
import { handoutsPage, handoutPage } from "./handout-view.mjs";
import { peopleFor, messagesIn, markRead, sendMessage, allThreads, lastMessages } from "./messages.mjs";
import { messagesPage, operatorMessagesPage } from "./messages-view.mjs";
import { requestDeletion, pendingForAccount, pendingRequests, markDone, approveDeletion } from "./data-requests.mjs";
import { habitTrend } from "./habits.mjs";
import { screenEnriched } from "./moderation.mjs";
import { readBookFor } from "./reading-state.mjs";
import { verifyTotpStep, operatorTotpSecret, createOperatorTotpPending, readOperatorTotpPending, saveOperatorTotpSecret, clearOperatorTotpPending, totpUri } from "./two-factor.mjs";
import { notify, notificationsFor, unreadNotifications, markNotificationsRead } from "./notifications.mjs";
import { pushConfig, pushToAccount, subscribePush, unsubscribePush } from "./push.mjs";
import { claimsFor, createClaim, createChallenge, voteOnClaim, settleClaim, settleClaimAwards, sectionForAccount, strictSectionForAccount, boostActive, isClaimTag, isReservedClaimTag } from "./claims.mjs";
import { attentionFor } from "./attention.mjs";
import { saveCheckpoint, checkpointsForSection, draftCheckpoint, saveDraft, saveJudgment, isCheckpointTag } from "./checkpoints.mjs";
import { checkpointsView } from "./checkpoints-view.mjs";
import { reportsView } from "./console-reports-view.mjs";
import { wrappedFor, monthParts, shiftMonth } from "./wrapped.mjs";
import { wrappedView, wrapped3dView } from "./wrapped-view.mjs";
import { atlasGalaxyView, atlasSystemView } from "./atlas-view.mjs";
import { boxBySlug, galaxyFor, systemFor } from "./atlas-data.mjs";
import { claimsPage } from "./claim-view.mjs";
import { debateFor, addDebate, isDebateTag } from "./gloss-debate.mjs";
import { glossDebatePage } from "./gloss-debate-view.mjs";
import { modelEnabled } from "./moderation-qwen.mjs";
import { parsePasteOrigin, pasteCue, pasteCueHtml } from "./paste-origin.mjs";
import { sendSafetyNote } from "./safety-note.mjs";
import { requestSeat, createSeat, findSeatToken, claimSeat, isSteward } from "./stewards.mjs";
import { requestSeatPage, claimPage, claimDonePage, forgotPage, resetPage, resetDonePage, forgotUnavailablePage } from "./steward-views.mjs";
import { checkInboxPage, verifyLandingPage, verifyConfirmPage, verifiedPage, joinClubPage, operatorTotpEnrollPage } from "./auth-views.mjs";
import { requestPasswordReset, findResetToken, consumeReset } from "./password-reset.mjs";
import { mailerConfigured } from "./mailer.mjs";
import { signUpReader, verifyEmailToken, resendVerification, cleanEmail, emailLooksValid, needsEmailVerification, generatePenName } from "./email-accounts.mjs";
import { isOperator, dashboard, leadActivity, makeSeat, deactivateTeacher, banAccount, unbanAccount, deleteAccount, bulkBan } from "./operator.mjs";
import { isBanned, revokeBan } from "./bans.mjs";
import { operatorPage } from "./operator-view.mjs";
import { operatorLeadsView } from "./operator-leads-view.mjs";
import { listDownvotes, judgeVote, reviewVote, listFlags, flagAction, screenAndFlag, screenVisibleText } from "./review.mjs";
import { REVIEW_HTML } from "./review-page.mjs";
import { PARAGRAPHS } from "./paragraphs.mjs";
import { unitMatchesAssignment } from "./assignment-match.mjs";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const PORT = Number(process.env.PORT || 4801);
const SECURE_COOKIES = process.env.DOOR_INSECURE !== "1";
let qwenConfigurePromise = null;
const configureQwenFromStore = () => {
  if (!qwenConfigurePromise) {
    qwenConfigurePromise = (async () => {
      try {
        // The settings keys keep their legacy qwen_* names; the stored values may point at DeepSeek or Qwen.
        const rows = await store.restCall("/settings?key=in.(qwen_api_key,qwen_base_url,qwen_model,moderation_model)&select=key,value&limit=10");
        const values = new Map((rows || []).map((row) => [row.key, row.value]));
        if (values.get("qwen_api_key")) {
          configureQwen({
            apiKey: values.get("qwen_api_key"),
            baseUrl: values.get("qwen_base_url") || undefined,
            model: values.get("qwen_model") || undefined,
            enabled: values.get("moderation_model") === "on",
          });
        }
      } catch {
        qwenConfigurePromise = null;
      }
    })();
  }
  return qwenConfigurePromise;
};
const sectionsForViewer = async (account) => {
  try {
    return account.role === "teacher"
      ? await store.sectionsFor(account.id)
      : await store.sectionsForPupil(account.id);
  } catch {
    return [];
  }
};

async function definitionsPayload(who, book, chapter) {
  try {
    const rows = await store.restCall(`/definitions?active=is.true&book=eq.${encodeURIComponent(book)}&chapter=eq.${encodeURIComponent(chapter)}&select=id,word,language,section_id,cefr,body,example,quote,account_id,created_at&order=word,created_at&limit=300`);
    const viewerSections = who ? await sectionsForViewer(who.account) : [];
    const allowed = new Set(viewerSections.map((section) => section.id));
    const visible = rows.filter((row) => !row.section_id || (who && allowed.has(row.section_id)));
    const ids = visible.map((row) => row.id);
    const authorIds = [...new Set(visible.map((row) => row.account_id).filter(Boolean))];
    const authors = authorIds.length ? await store.restCall(`/accounts?id=in.(${authorIds.map(encodeURIComponent).join(",")})&select=id,pen_name`).catch(() => []) : [];
    const names = new Map(authors.map((author) => [author.id, author.pen_name || "a reader"]));
    const votes = ids.length ? await store.restAll(`/definition_votes?definition_id=in.(${ids.map(encodeURIComponent).join(",")})&select=definition_id,account_id,value,created_at&limit=5000`).catch(() => []) : [];
    const score = new Map();
    const weekly = new Map();
    const mine = new Map();
    const weekAgo = Date.now() - 7 * 86400000;
    for (const vote of votes) {
      score.set(vote.definition_id, (score.get(vote.definition_id) || 0) + Number(vote.value));
      if (new Date(vote.created_at).getTime() >= weekAgo) weekly.set(vote.definition_id, (weekly.get(vote.definition_id) || 0) + Number(vote.value));
      if (who && vote.account_id === who.account.id) mine.set(vote.definition_id, Number(vote.value));
    }
    return visible.map((row) => ({ ...row, penName: row.account_id ? names.get(row.account_id) || "a reader" : "Jollimo", score: score.get(row.id) || 0, weeklyScore: weekly.get(row.id) || 0, myVote: mine.get(row.id) || 0 }));
  } catch {
    return [];
  }
}

async function intertextLinksPayload(book, unit) {
  const rows = await store.intertextLinksForUnit(book, unit);
  const accountIds = [...new Set(rows.map((row) => row.account_id))];
  const accounts = accountIds.length
    ? await store.restCall(`/accounts?id=in.(${accountIds.map(encodeURIComponent).join(",")})&select=id,pen_name&limit=100`).catch(() => [])
    : [];
  const names = new Map(accounts.map((account) => [account.id, account.pen_name || "a reader"]));
  return rows.map((row) => {
    const outgoing = row.source_book === book && row.source_unit === unit;
    const otherBook = outgoing ? row.target_book : row.source_book;
    const otherUnit = outgoing ? row.target_unit : row.source_unit;
    return {
      id: row.id,
      relation: row.relation,
      evidence: row.evidence,
      outgoing,
      quote: outgoing ? row.source_quote : row.target_quote,
      otherQuote: outgoing ? row.target_quote : row.source_quote,
      otherBook,
      otherUnit,
      otherTitle: CATALOGUE.find((entry) => entry.slug === otherBook)?.title || otherBook,
      penName: names.get(row.account_id) || "a reader",
      href: `/intertext?id=${encodeURIComponent(row.id)}`,
    };
  });
}

async function homeworkBroadcastPayload(account) {
  if (!account || account.role !== "pupil") return [];
  const assignments = await pupilAssignments(account.id);
  return assignments
    .filter((item) => !item.noted)
    .map((item) => ({
      id: item.id,
      book: item.book,
      bookTitle: item.bookTitle,
      unit: item.unit,
      section: item.section,
      due: item.due,
      note: item.note,
      readerHref: item.readerHref,
      started: item.started,
    }));
}

async function readingScorePayload(account, offsetValue) {
  // A guest has no score. Saying "0.0 / 10" is not neutral data: it looks like
  // a grade and the badge covers the annotation rail. Let the client omit it.
  if (!account) return { ok: true, guest: true, rating: null };
  if (account.role !== "pupil") return { ok: true, rating: null };
  const offset = Math.max(-840, Math.min(840, Number(offsetValue || 0) || 0));
  const localNow = new Date(Date.now() - offset * 60000);
  const localToday = Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate());
  const dayKey = (value) => new Date(value).toISOString().slice(0, 10);
  const days = [];
  for (let i = 0; i < 7; i += 1) days.push(dayKey(localToday - i * 86400000));
  const since = new Date(localToday - 6 * 86400000 + offset * 60000).toISOString();
  const [rows, beatRows] = await Promise.all([
    weeklyStanding([account.id]),
    store.restAll(`/events?kind=eq.beat&account_id=eq.${encodeURIComponent(account.id)}&at=gte.${encodeURIComponent(since)}&select=seconds,at&limit=5000`).catch(() => []),
  ]);
  const row = rows[0];
  const secondsByDay = new Map(days.map((key) => [key, 0]));
  for (const beat of beatRows) {
    if (!beat.at) continue;
    const key = dayKey(new Date(beat.at).getTime() - offset * 60000);
    if (secondsByDay.has(key)) secondsByDay.set(key, (secondsByDay.get(key) || 0) + (Number(beat.seconds) || 0));
  }
  const recent = days.slice(0, 3).reduce((sum, key) => sum + (secondsByDay.get(key) || 0), 0);
  const previous = days.slice(3, 6).reduce((sum, key) => sum + (secondsByDay.get(key) || 0), 0);
  const readToday = (secondsByDay.get(days[0]) || 0) > 0;
  let trend = "flat";
  if (!readToday) trend = "down";
  else if (previous === 0 && recent > 0) trend = "up";
  else if (recent > previous * 1.15) trend = "up";
  else if (recent < previous * 0.9) trend = "down";
  return {
    ok: true,
    rating: row ? row.rating : 0,
    points: row ? row.points : 0,
    breakdown: row ? {
      reading: row.readingScore || 0,
      annotation: row.annotationScore || 0,
      connection: row.connectionScore || 0,
      minutes: row.readingMinutes || 0,
      completed: row.completedWorks || 0,
      firstNotes: row.firstNotes || 0,
      links: row.links || 0,
    } : { reading: 0, annotation: 0, connection: 0, minutes: 0, completed: 0, firstNotes: 0, links: 0 },
    trend,
    readToday,
    activeDays7: days.filter((key) => (secondsByDay.get(key) || 0) > 0).length,
    todayMinutes: Math.round(((secondsByDay.get(days[0]) || 0) / 60) * 10) / 10,
  };
}

// In-memory per-instance limiter. It is deliberately small and boring: a burst
// shield, not a billing meter. Vercel may run several instances, so this is a
// baseline; the database remains the source of truth for accounts and writes.
const RATE_BUCKETS = new Map();
function rateExceeded(key, max, windowMs) {
  const now = Date.now();
  const row = RATE_BUCKETS.get(key);
  if (!row || now - row.start > windowMs) {
    RATE_BUCKETS.set(key, { start: now, count: 1 });
    return false;
  }
  row.count += 1;
  return row.count > max;
}

/** The front door's throttles live in Postgres so they hold across serverless instances. */
async function authRateExceeded(key, max, windowSeconds) {
  try {
    const hit = await store.rateHit(key, max, windowSeconds);
    if (typeof hit === "boolean") return hit;
  } catch {
    // If the database cannot answer, the local bucket is still a shield.
  }
  return rateExceeded(key, max, windowSeconds * 1000);
}

function clientIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return forwarded || req.socket?.remoteAddress || "unknown";
}
const tooMany = (req) =>
  String(req.headers.accept || "").includes("text/html")
    ? page("Slow down", notice("Too many attempts. Wait a few minutes and try again. Nothing is locked."))
    : JSON.stringify({ ok: false, error: "Too many attempts. Wait a few minutes and try again." });
const DEVICE_CAP = 3; // Laptop, phone and home computer.
// These read paths never call the model. Skipping the settings lookup keeps cold reader requests cheap.
const QWEN_FREE_PATHS = new Set(["/note", "/me", "/field", "/notes", "/beat", "/beat-offline", "/glow-glow", "/homework-broadcast", "/lifts", "/atlas", "/atlas-system", "/home", "/profile", "/class-room", "/room-data", "/room-events", "/quote-search"]);
const READING_WPM = 420;
const MIN_LEAF_SECONDS = 3;
// Serialize offline reservations inside one server process. A database-level
// reservation is still required to make this atomic across serverless instances.
const readingBeatTails = new Map();
async function withReadingBeatLock(key, work) {
  const previous = readingBeatTails.get(key) || Promise.resolve();
  let release;
  const turn = new Promise((resolve) => { release = resolve; });
  const tail = previous.catch(() => {}).then(() => turn);
  readingBeatTails.set(key, tail);
  await previous.catch(() => {});
  try { return await work(); }
  finally {
    release();
    if (readingBeatTails.get(key) === tail) readingBeatTails.delete(key);
  }
}

const NOVEL_PATH =
  process.env.NOVEL_PATH ||
  (existsSync("D:/Projects/Frankenstein/the-passage/packs/novel.json")
    ? "D:/Projects/Frankenstein/the-passage/packs/novel.json"
    : join(ROOT, "novel.json"));
const novel = JSON.parse(readFileSync(NOVEL_PATH, "utf8"));
const CSS = readFileSync(join(ROOT, "door.css"), "utf8");

// ---------------------------------------------------------------- leaves
const leaves = new Map();
const round1 = (n) => Math.round(n * 10) / 10;

function leavesOf(unitTitle) {
  if (leaves.has(unitTitle)) return leaves.get(unitTitle);
  const unit = novel.units.find((u) => u.title === unitTitle);
  if (!unit) return null;
  const text = unit.text.replace(/\s+/g, " ").trim();
  const sentences = text.split(/(?<=[.!?]["'”’)]?)\s+/);
  const blocks = [];
  let current = [];
  let words = 0;
  for (const sentence of sentences) {
    current.push(sentence);
    words += sentence.split(/\s+/).length;
    if (words >= 120) { blocks.push(current.join(" ")); current = []; words = 0; }
  }
  if (current.length) blocks.push(current.join(" "));
  const need = blocks.map((b) => Math.max(MIN_LEAF_SECONDS, round1((b.split(/\s+/).length * 60) / READING_WPM)));
  const entry = { blocks, need };
  leaves.set(unitTitle, entry);
  return entry;
}

// The catalogue ships the authoritative word count for every unit. Requirements
// for the current reader are derived here, never from client-supplied fields.
const CATALOGUE_UNITS = new Map();
for (const work of CATALOGUE) {
  for (const unit of work.units || []) {
    const ordinal = Number(unit.index);
    const words = Number(unit.words) || 0;
    if (!ordinal || !words) continue;
    const need = Math.max(MIN_LEAF_SECONDS, round1((words * 60) / READING_WPM));
    const entry = { book: work.slug, chapter: String(ordinal), title: unit.title, words, need };
    CATALOGUE_UNITS.set(`${work.slug}::${ordinal}`, entry);
    CATALOGUE_UNITS.set(`${work.slug}::${ordinal}::${unit.title}`, entry);
  }
}
const catalogueUnit = (unitKey) => CATALOGUE_UNITS.get(String(unitKey || ""));

/** One write per unit: the requirement table is derived data, not a source of truth. */
const seededRequirements = new Set();
async function ensureRequirements(unitTitle) {
  if (seededRequirements.has(unitTitle)) return;
  const data = leavesOf(unitTitle);
  if (!data) return;
  await store.upsertLeafRequirements(
    data.blocks.map((block, i) => ({ unit: unitTitle, leaf: i, words: block.split(/\s+/).length, need: data.need[i] })),
  );
  seededRequirements.add(unitTitle);
}

/** The class code a teacher reads out. Derived from the section id and the server secret: stable, unguessable,
 *  and revocable by changing the secret or starting a new class. */
function classCodeFor(sectionId) {
  const digest = createHash("sha256").update(`${sectionId}.${process.env.DOOR_SECRET || "dev-secret-not-for-production"}`).digest();
  const alphabet = "BCDFGHJKLMNPQRSTVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i += 1) out += alphabet[digest[i] % alphabet.length];
  return out;
}

/** A code nobody else has. Globally unique, minted here, never derived from a school record. */
async function mintPupilCode() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    if (!(await store.findAccountByIdentifier(identifierFor(code)))) return code;
  }
  throw new Error("could not mint a unique code");
}

/** Slips already issued: the code and whether it has been claimed. The token itself is not recoverable, by design. */
async function slipsForView(sectionId) {
  const rows = await store.slipsFor(sectionId);
  return rows.filter((row) => row.account).map((row) => ({ code: openCode(row.account.code_sealed) || "", token: "", claimed: row.claimed }));
}

/** A pupil's own reading: what they have opened, how far they got, and where to carry on. */
const BOOK_TITLES = {
  frankenstein: "Frankenstein",
  dracula: "Dracula",
  jekyll: "The Strange Case of Dr Jekyll and Mr Hyde",
  "dorian-gray": "The Picture of Dorian Gray",
  "turn-of-the-screw": "The Turn of the Screw",
  gatsby: "The Great Gatsby",
  hamlet: "Hamlet",
  macbeth: "Macbeth",
  "leaves-of-grass": "Leaves of Grass",
    midsummer: "A Midsummer Night's Dream",
    "romeo-and-juliet": "Romeo and Juliet",
    "merchant-of-venice": "The Merchant of Venice",
    ozymandias: "Ozymandias",
    "certain-slant-of-light": "There's a certain Slant of light",
    "anecdote-of-the-jar": "Anecdote of the Jar",
    "nothing-gold-can-stay": "Nothing Gold Can Stay",
    "putting-in-the-seed": "Putting in the Seed",
    "acquainted-with-the-night": "Acquainted with the Night",
    "to-his-coy-mistress": "To His Coy Mistress",
};
const CATALOGUE_BY_SLUG = new Map(CATALOGUE.map((book) => [book.slug, book]));
const titleForBook = (slug) => CATALOGUE_BY_SLUG.get(slug)?.title || BOOK_TITLES[slug] || slug;
const authorForBook = (slug) => CATALOGUE_BY_SLUG.get(slug)?.author || "";

// Resolve every historical unit-key shape to a canonical reader location.
// `slug::title` and `slug::ordinal` are real stored keys; neither the title nor
// the word "title" may end up in the URL's chapter slot.
function unitLocation(unitKey) {
  const raw = String(unitKey || "");
  if (!raw.includes("::")) {
    const work = CATALOGUE_BY_SLUG.get("frankenstein");
    const idx = work ? work.units.findIndex((unit) => unit.title === raw) : -1;
    return { book: "frankenstein", chapter: idx >= 0 ? String(work.units[idx].index || idx + 1) : "1", unitTitle: raw };
  }
  const parts = raw.split("::");
  const book = parts[0] || "";
  const work = CATALOGUE_BY_SLUG.get(book);
  let chapter = "";
  let title = "";
  if (parts.length >= 3) {
    chapter = parts[1];
    title = parts.slice(2).join("::");
  } else if (/^\d+$/.test(parts[1] || "")) {
    chapter = parts[1];
    title = work?.units.find((unit) => String(unit.index || "") === parts[1])?.title || "";
  } else {
    title = parts[1] || "";
  }
  if (!/^\d+$/.test(chapter)) {
    const idx = work ? work.units.findIndex((unit) => unit.title === title) : -1;
    chapter = idx >= 0 ? String(work.units[idx].index || idx + 1) : "1";
  }
  return { book, chapter, unitTitle: title };
}

async function notesArchive(accountId) {
  const rows = await store.restAll(
    `/notes?account_id=eq.${encodeURIComponent(accountId)}&deleted_at=is.null&select=id,unit,from_word,to_word,quote,body,tag,subtype,shared,created_at&order=created_at.desc&limit=5000`,
  ).catch(() => []);
  return rows.map((note) => {
    const { book, chapter, unitTitle } = unitLocation(note.unit);
    return {
      id: note.id,
      book,
      bookTitle: BOOK_TITLES[book] || book,
      chapter: chapter || "",
      unit: unitTitle || "",
      from: note.from_word,
      to: note.to_word,
      quote: note.quote || "",
      body: note.body || "",
      tag: note.tag || "observation",
      subtype: note.subtype || "",
      shared: Boolean(note.shared),
      at: note.created_at || "",
      href: `/book/${encodeURIComponent(book)}/${encodeURIComponent(chapter)}/`,
    };
  });
}

async function profileOf(accountId) {
  const [reading, requirements, notes] = await Promise.all([
    store.restCall(`/reading?account_id=eq.${encodeURIComponent(accountId)}&select=unit,leaf,seconds,last_beat`),
    store.restAll("/leaf_requirements?select=unit,leaf,words,need&order=unit.asc&order=leaf.asc"),
    notesArchive(accountId),
  ]);

  const books = new Map();
  for (const row of reading) {
    const { book, chapter, unitTitle: title } = unitLocation(row.unit);
    if (!books.has(book)) books.set(book, { book, title: titleForBook(book), author: authorForBook(book), chapters: new Map(), notes: 0, last: "" });
    const entry = books.get(book);
    const key = chapter || title;
    if (!entry.chapters.has(key)) entry.chapters.set(key, { chapter, title, started: false, gained: 0, required: 0, last: "" });
    const chapterEntry = entry.chapters.get(key);
    const need = requirements.find((r) => r.unit === row.unit && r.leaf === row.leaf)?.need ?? 0;
    chapterEntry.gained += Math.min(row.seconds || 0, need || row.seconds || 0);
    chapterEntry.required += need || row.seconds || 0;
    chapterEntry.started = true;
    if (row.last_beat && row.last_beat > chapterEntry.last) chapterEntry.last = row.last_beat;
    if (row.last_beat && row.last_beat > entry.last) entry.last = row.last_beat;
  }
  for (const note of notes) if (books.has(note.book)) books.get(note.book).notes += 1;

  const summary = [...books.values()]
    .map((entry) => {
      const chapters = [...entry.chapters.values()];
      const gained = chapters.reduce((sum, c) => sum + c.gained, 0);
      const required = chapters.reduce((sum, c) => sum + c.required, 0);
      const latest = chapters.slice().sort((a, b) => String(b.last || "").localeCompare(String(a.last || "")))[0];
      const continueAt = CATALOGUE_BY_SLUG.has(entry.book)
        ? `/book/${entry.book}/${latest?.chapter || 1}/`
        : entry.book === "frankenstein" ? "/frankenstein/" : `/${entry.book}/index.html`;
      return {
        book: entry.book,
        title: titleForBook(entry.book),
        author: authorForBook(entry.book),
        genre: CATALOGUE_BY_SLUG.get(entry.book)?.genre || "",
        chaptersStarted: chapters.filter((c) => c.started).length,
        minutes: Math.round(gained / 60),
        progress: required ? gained / required : 0,
        notes: entry.notes,
        last: entry.last,
        continueAt,
      };
    })
    .sort((a, b) => (b.last || "").localeCompare(a.last || ""));

  return { books: summary, notes: notes.sort((a, b) => (b.at || "").localeCompare(a.at || "")) };
}

// ---------------------------------------------------------------- state
async function stateFor(accountId, unitTitle, context) {
  const data = leavesOf(unitTitle);
  if (!data) return null;
  const rows = context?.readingRows ?? (await store.readingFor(accountId, unitTitle));
  const hasNote = context?.noteSet
    ? context.noteSet.has(`${accountId}|${unitTitle}`)
    : await store.hasAnchoredNote(accountId, unitTitle);

  const seconds = data.need.map((_, i) => rows.find((r) => r.leaf === i)?.seconds || 0);
  const cleared = seconds.filter((s, i) => s + 0.05 >= data.need[i]).length;
  const gained = seconds.reduce((sum, s, i) => sum + Math.min(s, data.need[i]), 0);
  const required = data.need.reduce((a, b) => a + b, 0);
  const lastBeat = rows.reduce((latest, r) => (r.last_beat && r.last_beat > latest ? r.last_beat : latest), "");

  let state = "not started";
  if (hasNote && cleared === data.blocks.length) state = "complete";
  else if (cleared === data.blocks.length) state = "needs a note";
  else if (gained > 0) state = "reading";

  return {
    unit: unitTitle, leaves: data.blocks.length, seconds, need: data.need, cleared,
    gained: round1(gained), required: round1(required), remaining: round1(required - gained),
    pos: required ? Math.round((gained / required) * 100) / 100 : 0,
    note: hasNote, state,
    flags: cleared === data.blocks.length && !hasNote ? ["needs an anchored note"] : [],
    at: lastBeat,
  };
}

/** The class, in three queries rather than one per reader per chapter. */
async function classRowsLegacy(sectionId = null) {
  const units = novel.units.map((u) => u.title);
  const accountsPromise = sectionId ? store.accountsInSection(sectionId) : store.accountsForTeacher();
  const [accounts, reading, noteIndex, requirements] = await Promise.all([
    accountsPromise,
    store.allReading(),
    store.allNoteIndex(),
    store.allLeafRequirements(),
  ]);
  const noteSet = new Set(noteIndex.map((n) => `${n.account_id}|${n.unit}`));

  return accounts.map((account) => {
    const myReading = reading.filter((r) => r.account_id === account.id);
    const perUnit = units
      .map((unit) => {
        const rows = myReading.filter((r) => r.unit === unit);
        if (!rows.length && !noteSet.has(`${account.id}|${unit}`)) return null;
        return { unit, rows };
      })
      .filter(Boolean)
      .map(({ unit, rows }) => {
        const data = leavesOf(unit);
        const seconds = data.need.map((_, i) => rows.find((r) => r.leaf === i)?.seconds || 0);
        const cleared = seconds.filter((s, i) => s + 0.05 >= data.need[i]).length;
        const gained = seconds.reduce((sum, s, i) => sum + Math.min(s, data.need[i]), 0);
        const required = data.need.reduce((a, b) => a + b, 0);
        const hasNote = noteSet.has(`${account.id}|${unit}`);
        const state = hasNote && cleared === data.blocks.length ? "complete" : cleared === data.blocks.length ? "needs a note" : gained > 0 ? "reading" : "not started";
        return { unit, pos: required ? gained / required : 0, remaining: required - gained, cleared, leaves: data.blocks.length, note: hasNote, state, flags: cleared === data.blocks.length && !hasNote ? ["needs an anchored note"] : [], at: rows.reduce((latest, r) => (r.last_beat && r.last_beat > latest ? r.last_beat : latest), "") };
      });

    // surface books: reading rows keyed book::chapter::unit
    const perBook = new Map();
    for (const row of myReading.filter((r) => String(r.unit).includes("::"))) {
      const [book, chapter] = String(row.unit).split("::");
      const need = requirements.find((r) => r.unit === row.unit && r.leaf === row.leaf)?.need ?? 0;
      const entry = perBook.get(book) ?? { book, gained: 0, required: 0, chapters: new Set(), at: "" };
      entry.gained += Math.min(row.seconds || 0, need || row.seconds || 0);
      entry.required += need || row.seconds || 0;
      entry.chapters.add(chapter);
      if (row.last_beat && row.last_beat > entry.at) entry.at = row.last_beat;
      perBook.set(book, entry);
    }
    const surface = [...perBook.values()].map((entry) => ({
      unit: BOOK_TITLES[entry.book] || entry.book,
      pos: entry.required ? entry.gained / entry.required : 0,
      remaining: Math.max(0, entry.required - entry.gained),
      cleared: entry.chapters.size,
      leaves: entry.chapters.size,
      note: false,
      state: entry.gained > 0 ? "reading" : "not started",
      flags: [],
      at: entry.at,
      surface: true,
    }));

    const candidates = [...perUnit, ...surface];
    const current =
      candidates.sort((a, b) => (b.at || "").localeCompare(a.at || ""))[0] ??
      { unit: units[0], pos: 0, remaining: 0, state: "not started", flags: [], at: "" };
    return {
      id: account.id,
      code: openCode(account.code_sealed) || "—",
      penName: account.pen_name || "",
      current,
      minutes: Math.ceil((current.remaining || 0) / 60),
      notes: noteIndex.filter((n) => n.account_id === account.id).length,
      at: current.at || "",
      flags: current.flags || [],
    };
  });
}

/** Reading for the Atlas. No clearance, no attention floor, no hidden works. */
async function atlasReading(accountId) {
  const [reading, requirements] = await Promise.all([
    store.restCall(`/reading?account_id=eq.${encodeURIComponent(accountId)}&select=unit,leaf,seconds`),
    store.restAll("/leaf_requirements?select=unit,leaf,need&order=unit.asc&order=leaf.asc"),
  ]);
  return { reading, requirements };
}

async function statesForAccount(accountId) {
  const [reading, notes] = await Promise.all([
    store.restCall(`/reading?account_id=eq.${encodeURIComponent(accountId)}&select=unit,leaf,seconds,last_beat`),
    store.restCall(`/notes?account_id=eq.${encodeURIComponent(accountId)}&deleted_at=is.null&select=unit`),
  ]);
  const noteSet = new Set(notes.map((n) => `${accountId}|${n.unit}`));
  return novel.units
    .map((unit) => {
      const rows = reading.filter((r) => r.unit === unit.title);
      if (!rows.length && !noteSet.has(`${accountId}|${unit.title}`)) return null;
      return stateFor(accountId, unit.title, { readingRows: rows, noteSet });
    })
    .filter(Boolean);
}

/** The books one reader has read on the shelf, one row per book. Sizes come from the requirements the pages reported. */
async function shelfBooksFor(accountId) {
  const [reading, requirements] = await Promise.all([
    store.restCall(`/reading?account_id=eq.${encodeURIComponent(accountId)}&select=unit,leaf,seconds,last_beat`),
    store.allLeafRequirements(),
  ]);
  const perBook = new Map();
  for (const row of reading.filter((r) => String(r.unit).includes("::"))) {
    const [book, chapter] = String(row.unit).split("::");
    const need = requirements.find((r) => r.unit === row.unit && r.leaf === row.leaf)?.need ?? 0;
    const entry = perBook.get(book) ?? { book, gained: 0, required: 0, chapters: new Set(), at: "" };
    entry.gained += Math.min(row.seconds || 0, need || row.seconds || 0);
    entry.required += need || row.seconds || 0;
    entry.chapters.add(chapter);
    if (row.last_beat && row.last_beat > entry.at) entry.at = row.last_beat;
    perBook.set(book, entry);
  }
  return [...perBook.values()]
    .map((entry) => ({
      title: BOOK_TITLES[entry.book] || entry.book,
      chapters: entry.chapters.size,
      minutes: Math.round(entry.gained / 60),
      progress: entry.required ? entry.gained / entry.required : 0,
      at: entry.at,
    }))
    .sort((a, b) => (b.at || "").localeCompare(a.at || ""));
}

/** Everything the telemetry page shows, in one place. */
async function telemetry(sectionId = null) {
  const units = novel.units.map((u) => u.title);
  const accountsPromise = sectionId ? store.accountsInSection(sectionId) : store.accountsForTeacher();
  const [accounts, reading, noteIndex, events] = await Promise.all([
    accountsPromise, store.allReading(), store.allNoteIndex(), eventsSince(new Date(Date.now() - 24 * 3600 * 1000).toISOString()),
  ]);
  const noteSet = new Set(noteIndex.map((n) => `${n.account_id}|${n.unit}`));
  const fifteenAgo = Date.now() - 15 * 60 * 1000;
  const midnight = new Date(); midnight.setHours(0, 0, 0, 0);

  let activeNow = 0;
  let secondsToday = 0;
  let complete = 0;
  let needNote = 0;
  for (const account of accounts) {
    const mine = reading.filter((r) => r.account_id === account.id);
    if (mine.some((r) => r.last_beat && new Date(r.last_beat).getTime() > fifteenAgo)) activeNow += 1;
    for (const unit of units) {
      const data = leavesOf(unit);
      const rows = mine.filter((r) => r.unit === unit);
      const hasNote = noteSet.has(`${account.id}|${unit}`);
      if (!rows.length && !hasNote) continue;
      const seconds = data.need.map((_, i) => rows.find((r) => r.leaf === i)?.seconds || 0);
      const cleared = seconds.filter((s, i) => s + 0.05 >= data.need[i]).length;
      const gained = seconds.reduce((sum, s, i) => sum + Math.min(s, data.need[i]), 0);
      if (hasNote && cleared === data.blocks.length) complete += 1;
      if (!hasNote && cleared === data.blocks.length) needNote += 1;
      secondsToday += gained;
    }
  }

  const chapters = units
    .map((unit) => {
      const data = leavesOf(unit);
      const perReader = accounts
        .map((account) => {
          const rows = reading.filter((r) => r.account_id === account.id && r.unit === unit);
          if (!rows.length && !noteSet.has(`${account.id}|${unit}`)) return null;
          const seconds = data.need.map((_, i) => rows.find((r) => r.leaf === i)?.seconds || 0);
          const cleared = seconds.filter((s, i) => s + 0.05 >= data.need[i]).length;
          const gained = seconds.reduce((sum, s, i) => sum + Math.min(s, data.need[i]), 0);
          const required = data.need.reduce((a, b) => a + b, 0);
          return {
            pos: required ? gained / required : 0,
            cleared,
            complete: noteSet.has(`${account.id}|${unit}`) && cleared === data.blocks.length,
            stall: cleared < data.blocks.length ? cleared : null,
          };
        })
        .filter(Boolean);
      if (!perReader.length) return null;
      const positions = perReader.map((r) => r.pos).sort((a, b) => a - b);
      const stalls = perReader.filter((r) => r.stall !== null).map((r) => r.stall);
      const tally = stalls.reduce((acc, leaf) => ((acc[leaf] = (acc[leaf] || 0) + 1), acc), {});
      const worst = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
      return {
        unit,
        started: perReader.length,
        complete: perReader.filter((r) => r.complete).length,
        medianPos: positions[Math.floor(positions.length / 2)],
        stallLeaf: worst ? Number(worst[0]) : null,
        stallCount: worst ? worst[1] : 0,
        notes: noteIndex.filter((n) => n.unit === unit).length,
      };
    })
    .filter(Boolean);

  // hour buckets from the event log, oldest first, only the hours with something in them plus the last six
  const buckets = new Map();
  for (const event of events) {
    if (event.kind !== "beat") continue;
    const hour = String(event.at).slice(0, 13);
    const entry = buckets.get(hour) ?? { hour, seconds: 0, events: 0 };
    entry.seconds += Number(event.seconds || 0);
    entry.events += 1;
    buckets.set(hour, entry);
  }
  const hours = [...buckets.values()]
    .sort((a, b) => a.hour.localeCompare(b.hour))
    .slice(-12)
    .map((h) => ({ ...h, label: h.hour.slice(11, 13) + ":00" }));

  // per book, for the books read on the shelf
  const bookStats = new Map();
  for (const row of reading.filter((r) => String(r.unit).includes("::"))) {
    const [book, chapter] = String(row.unit).split("::");
    const entry = bookStats.get(book) ?? { book, readers: new Set(), chapters: new Set() };
    entry.readers.add(row.account_id);
    entry.chapters.add(chapter);
    bookStats.set(book, entry);
  }
  const requirements = await store.allLeafRequirements();
  const books = [...bookStats.values()].map((entry) => {
    let gained = 0;
    let required = 0;
    for (const row of reading.filter((r) => String(r.unit).startsWith(`${entry.book}::`))) {
      const need = requirements.find((r) => r.unit === row.unit && r.leaf === row.leaf)?.need ?? 0;
      gained += Math.min(row.seconds || 0, need || row.seconds || 0);
      required += need || row.seconds || 0;
    }
    return {
      title: BOOK_TITLES[entry.book] || entry.book,
      readers: entry.readers.size,
      chapters: entry.chapters.size,
      minutes: Math.round(gained / 60),
      progress: required ? gained / required : 0,
    };
  });

  return {
    books,
    tiles: { activeNow, secondsToday, complete, notes: noteIndex.length, needNote },
    chapters,
    hours,
    readers: await classRows(sectionId),
  };
}

// ---------------------------------------------------------------- auth helpers
async function accountFromRequest(req) {
  const token = parseCookies(req.headers.cookie).door_session;
  if (!token) return null;
  const session = await store.findSessionWithAccount(hashToken(token));
  if (!session || new Date(session.expires_at).getTime() < Date.now()) return null;
  const { accounts, ...sessionRow } = session;
  const account = Array.isArray(accounts) ? accounts[0] : accounts;
  return account && account.active ? { account, session: sessionRow } : null;
}

async function deviceFor(account, req) {
  const cookies = parseCookies(req.headers.cookie);
  const existing = cookies.door_device;
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  if (existing) {
    const found = await store.findDeviceByToken(account.id, hashToken(existing));
    if (found) {
      if (found.held && (await store.liveDeviceCount(account.id, since)) < DEVICE_CAP) {
        await store.releaseDevice(found.id);
        found.held = false;
      }
      return { device: found, token: existing };
    }
  }
  const live = await store.liveDeviceCount(account.id, since);
  const token = newToken();
  const device = await store.createDevice({
    accountId: account.id,
    tokenHash: hashToken(token),
    label: String(req.headers["user-agent"] || "").slice(0, 80),
    held: live >= DEVICE_CAP,
  });
  return { device, token };
}

const PERSONAL_SESSION_DAYS = 30;

function baseUrlFor(req) {
  const forwarded = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  const rawHost = String(req.headers["x-forwarded-host"] || req.headers.host || "jollimo.com").split(",")[0].trim().toLowerCase();
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(rawHost);
  if (local) {
    const localProto = forwarded === "https" ? "https" : "http";
    return `${localProto}://${rawHost}`;
  }
  // Links sent by email must never inherit an attacker-controlled Host header.
  const host = rawHost.replace(/:(443|80)$/, "");
  if (host === "jollimo.com" || host === "www.jollimo.com") return `https://${host}`;
  const configured = String(process.env.JOLLIMO_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  if (/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(configured)) return configured;
  return "https://jollimo.com";
}

/** School accounts keep the one-day session; self-serve email accounts stay signed in for 30 days. */
function sessionEndFor(account) {
  if (account && account.provenance === "open") return new Date(Date.now() + PERSONAL_SESSION_DAYS * 86400000).toISOString();
  return endOfDay();
}

async function startSession(account, deviceId, expiresAt = endOfDay()) {
  const token = newToken();
  await store.createSession({ id: hashToken(token), accountId: account.id, deviceId, expiresAt });
  return token;
}

// ---------------------------------------------------------------- html shell
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// Only a same-origin path with no scheme, protocol-relative prefix, backslash or
// control characters may be reflected into a Location header or form action.
const safeLocalPath = (value, fallback = "/") => {
  const raw = String(value || "");
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || /[\u0000-\u001f\u007f]/.test(raw)) return fallback;
  try {
    const parsed = new URL(raw, "https://jollimo.invalid");
    if (parsed.origin !== "https://jollimo.invalid") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
};
const BRAND_BAR = `<a class="brand-bar" href="/" aria-label="Jollimo home"><svg viewBox="0 0 52 52" fill="none" aria-hidden="true"><rect x="2" y="2" width="48" height="48" rx="13" fill="#4c1d95"/><path d="M31 12v20a5 5 0 0 1-10 0" stroke="#f8f5ee" stroke-width="5" stroke-linecap="round"/><path d="M31 12h7v9l-3.5-2.6L31 21z" fill="#f8f5ee"/></svg><span class="brand-word">jollimo<span class="brand-dot">.</span></span></a>`;
const page = (title, body, options = {}) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>${options.noindex ? '<meta name="robots" content="noindex,nofollow">' : ""}
<link rel="icon" href="/icon.svg">
<link rel="manifest" href="/app.webmanifest">
<link rel="apple-touch-icon" href="/icon-192.png">
<meta name="theme-color" content="#4c1d95">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<script data-jollimo-theme>(function(){try{var s=localStorage.getItem("jollimo-theme");var p=location.pathname;if(p.length>1&&p.endsWith("/"))p=p.slice(0,-1);var fixed=["/login","/join","/home","/console","/welcome","/games"].indexOf(p)>=0;var t=fixed?"paper":(s==="dark"||s==="lamp")?"dark":"paper";document.documentElement.setAttribute("data-theme",t);}catch(e){}})();</script>
<style>${CSS}</style><link rel="stylesheet" href="/theme.css" data-jollimo-theme-css><link rel="stylesheet" href="/site-glow.css">${options.head || ""}</head><body${options.bodyClass ? ` class="${esc(options.bodyClass)}"` : ""}>
<script>
  // retire any service worker left over from an earlier app at this origin,
  // but keep our own notification worker (/sw.js).
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistrations().then(function (list) {
      list.forEach(function (registration) {
        var script = registration.active && registration.active.scriptURL || registration.installing && registration.installing.scriptURL || "";
        if (!script.endsWith("/sw.js")) registration.unregister();
      });
    }).catch(function () {});
    if (window.caches && caches.keys) {
      caches.keys().then(function (keys) { keys.forEach(function (key) { caches.delete(key); }); }).catch(function () {});
    }
  }
</script><main class="sheet${options.wide ? " sheet-wide" : ""}">${body.includes('class="lockup"') || body.includes('class="lockup ') || body.includes('brand-bar') ? "" : BRAND_BAR}${body}</main><footer class="doorfoot">
  <div class="doorfoot-inner">
    <a class="foot-link" href="/shelf">← the books</a>
    <span class="foot-mark" aria-hidden="true">jollimo · a reading shelf</span>
    <a class="foot-link" href="privacy">what Jollimo keeps</a>
  </div>
  <p class="doorfoot-legal">Jollimo is a not-for-profit personal project that aims to improve the quality of my personal book club. Jollimo does not, in any way, profit from its activities. <a href="https://github.com/tomsutherland-rhodes/jollimo" rel="noopener">Source code</a> is free under AGPL-3.0-or-later.</p>
</footer><script src="/theme.js" defer data-jollimo-theme-js></script><script src="/print-preflight.js" defer></script><script src="/paste-origin.js" defer></script><script src="/notifications.js" defer data-jollimo-notifications></script><script src="/banner.js" defer></script><script src="/site-global-nav.js" defer></script><script src="/site-glow.js" defer></script></body></html>`;

function body(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => {
      const out = {};
      for (const pair of data.split("&")) {
        const [k, v = ""] = pair.split("=");
        if (!k) continue;
        const key = decodeURIComponent(k);
        const value = decodeURIComponent(v.replace(/\+/g, " "));
        if (!(key in out)) out[key] = value;
        else if (Array.isArray(out[key])) out[key].push(value);
        else out[key] = [out[key], value];
      }
      resolve(out);
    });
  });
}

const reviewPage = () => page("Review", REVIEW_HTML);

// ---------------------------------------------------------------- server

// ---------------------------------------------------------------------------------------------------------------
// THE ROUTER. Called by a local http server on this machine, and by a Vercel function in production. Paths arrive as
// /api/beat from the outside; this normalises them to /beat so the same rules apply in both places.
// ---------------------------------------------------------------------------------------------------------------
export async function handle(req, res) {
  const split = String(req.url || "/").split("?");
  const search = split[1] ? "?" + split[1] : "";
  const pathname = (split[0] || "/").replace(/^\/api(?=\/|$)/, "") || "/";
  const url = new URL(pathname + search, "http://localhost");
  try {
    // the url is built above, from the normalised path
    const who = await accountFromRequest(req);
    if (who && !QWEN_FREE_PATHS.has(url.pathname)) await configureQwenFromStore();
    const send = (status, html, headers = {}) => { res.writeHead(status, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", ...headers }); res.end(html); };
    const json = (status, data, headers = {}) => { res.writeHead(status, { "Content-Type": "application/json", ...headers }); res.end(JSON.stringify(data)); };

    const publicMethods = new Set(["/atlas", "/atlas-system", "/join", "/login", "/health"]);
    if ((req.method === "HEAD" || req.method === "OPTIONS") && publicMethods.has(url.pathname)) {
      res.writeHead(req.method === "OPTIONS" ? 204 : 200, {
        "Allow": "GET, HEAD, OPTIONS",
        "Content-Type": "text/html; charset=utf-8",
      });
      return res.end();
    }

    if (url.pathname === "/door.css") { res.writeHead(200, { "Content-Type": "text/css" }); return res.end(CSS); }

    if (url.pathname === "/health" && req.method === "GET") {
      const t = Date.now();
      try {
        await store.restCall("/accounts?select=id&limit=1");
        if (url.searchParams.get("deep") === "1") {
          await store.restCall("/health?id=eq.1", {
            method: "PATCH",
            body: { checked_at: new Date().toISOString() },
            prefer: "return=minimal",
          });
        }
        return json(200, {
          ok: true,
          database: "up",
          write: url.searchParams.get("deep") === "1" ? "up" : "not-probed",
          sha: String(process.env.VERCEL_GIT_COMMIT_SHA || ""),
          ms: Date.now() - t,
        });
      } catch {
        return json(503, { ok: false, database: "unavailable", ms: Date.now() - t });
      }
    }

    if (url.pathname === "/start" && req.method === "GET") {
      if (who) return send(303, "", { Location: who.account.role === "teacher" ? "/console" : "/home" });
      return send(303, "", { Location: "/welcome", "Set-Cookie": "door_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax" });
    }

    if ((url.pathname === "/" || url.pathname === "/login") && req.method === "GET") {
      const as = url.searchParams.get("as");
        if (as === "teacher" || as === "steward") return send(303, "", { Location: "/login?as=lead" });
        if (as === "pupil") return send(303, "", { Location: "/login?as=reader" });
        if (url.searchParams.get("mode") === "signup") return send(303, "", { Location: "/signup" });
        const mode = as === "lead" ? "teacher" : "pupil";
        const paneParam = url.searchParams.get("mode");
        const pane = paneParam === "join" || paneParam === "code" ? paneParam : undefined;
        return send(200, page("Sign in — Jollimo", frontView(url.searchParams.get("error"), { insecure: !SECURE_COOKIES, mode, pane, operator2fa: await operatorTotpSecret().then(Boolean).catch(() => true) }), { wide: true }));
    }

    if (url.pathname === "/login" && req.method === "POST") {
      const form = await body(req);
      const postedCode = String(form.code || "");
      const emailOrCode = String(form.email || "").trim();
      const viaCodeForm = Boolean(postedCode);
      const identity = viaCodeForm ? digitsOf(postedCode) : emailOrCode;
      const isCodeLookup = viaCodeForm || /^\d{5,6}$/.test(emailOrCode);
      const limitIdentity = String(viaCodeForm ? identity : emailOrCode || "").toLowerCase();
      if (await authRateExceeded(`login-id:${limitIdentity || "blank"}`, 8, 300) || await authRateExceeded(`login-ip:${clientIp(req)}`, 120, 300)) return send(429, tooMany(req), { "content-type": String(req.headers.accept || "").includes("text/html") ? "text/html; charset=utf-8" : "application/json; charset=utf-8" });
      const account = isCodeLookup
        ? (identity ? await store.findAccountByIdentifier(identifierFor(digitsOf(identity))) : null)
        : (emailOrCode ? await store.findAccountByEmail(emailOrCode) : null);
      const passwordOk = account ? await checkPassword(String(form.password || ""), account.password_hash) : false;
      const blocked = account ? Boolean(account.banned_at) || account.active === false || (await isBanned(account.identifier).catch(() => false)) : false;
      if (!account || blocked || !passwordOk) {
        return send(401, page("Sign in — Jollimo", frontView(UNIFORM_ERROR, { insecure: !SECURE_COOKIES, mode: "pupil", pane: viaCodeForm ? "code" : undefined, operator2fa: false }), { wide: true }));
      }
      if (account.is_operator) {
        let operatorSecret;
        try {
          operatorSecret = await operatorTotpSecret();
        } catch {
          return send(503, page("Sign in — Jollimo", frontView("Sign in is temporarily unavailable. Nothing was changed.", { insecure: !SECURE_COOKIES, mode: "teacher", operator2fa: true }), { wide: true }));
        }
        if (!operatorSecret) {
          // No secret configured yet: the operator must enroll one now, before
          // any session is issued. A password alone never opens the console.
          const pending = await createOperatorTotpPending(account.id);
          return send(200, page("Set up two-factor sign-in", operatorTotpEnrollPage({ secret: pending.secret, otpauth: totpUri(pending.secret) }), { noindex: true }));
        }
        const totpStep = verifyTotpStep(operatorSecret, form.totp);
        const consumed = totpStep !== null && (await store.restCall("/rpc/consume_operator_totp", {
          method: "POST",
          body: { p_account: account.id, p_step: totpStep },
        }).catch(() => null)) === true;
        if (!consumed) {
          return send(401, page("Sign in — Jollimo", frontView(UNIFORM_ERROR, { insecure: !SECURE_COOKIES, mode: "teacher", operator2fa: true }), { wide: true }));
        }
      }
      if (needsEmailVerification(account)) {
        const email = account.email || cleanEmail(emailOrCode);
        let emailed = false;
        if (mailerConfigured() && !(await authRateExceeded(`verify:email:${email}`, 4, 900))) {
          const sent = await resendVerification({ email, baseUrl: baseUrlFor(req) });
          emailed = Boolean(sent.emailed);
        }
        return send(401, page("Confirm your email", checkInboxPage({ email, sent: emailed }), { noindex: true }));
      }
      const { device, token: deviceToken } = await deviceFor(account, req);
      const expiresAt = sessionEndFor(account);
      const headers = [cookie("door_device", deviceToken, { secure: SECURE_COOKIES, maxAge: 60 * 60 * 24 * 180 })];
      if (device.held) return send(200, page("Held", heldView()), { "Set-Cookie": headers });
      const token = await startSession(account, device.id, expiresAt);
      void logEvent({ kind: "login", accountId: account.id, meta: { method: viaCodeForm ? "code" : "password" } });
      headers.push(cookie("door_session", token, { secure: SECURE_COOKIES, expires: new Date(expiresAt).toUTCString() }));
      return send(303, "", { Location: account.role === "teacher" ? "console" : "home", "Set-Cookie": headers });
    }

    if (url.pathname === "/operator-2fa" && req.method === "POST") {
      const form = await body(req);
      const pending = await readOperatorTotpPending();
      if (!pending || Date.now() > Number(pending.expiresAt)) {
        if (pending) await clearOperatorTotpPending();
        return send(400, page("Set up two-factor sign-in", operatorTotpEnrollPage({ error: "That setup expired. Sign in again to get a new key." }), { noindex: true }));
      }
      if (await authRateExceeded(`operator-totp:${pending.accountId}`, 10, 600)) return send(429, tooMany(req), { "content-type": "text/html; charset=utf-8" });
      const totpStep = verifyTotpStep(pending.secret, form.totp);
      const consumed = totpStep !== null && (await store.restCall("/rpc/consume_operator_totp", {
        method: "POST",
        body: { p_account: pending.accountId, p_step: totpStep },
      }).catch(() => null)) === true;
      if (!consumed) {
        return send(401, page("Set up two-factor sign-in", operatorTotpEnrollPage({ secret: pending.secret, otpauth: totpUri(pending.secret), error: "That code did not match. Check your authenticator and try again." }), { noindex: true }));
      }
      const account = await store.findAccountById(pending.accountId);
      if (!account || !account.is_operator || account.active === false) {
        await clearOperatorTotpPending();
        return send(401, page("Sign in — Jollimo", frontView(UNIFORM_ERROR, { insecure: !SECURE_COOKIES, mode: "pupil", operator2fa: false }), { wide: true }));
      }
      await saveOperatorTotpSecret(pending.secret);
      const { device, token: deviceToken } = await deviceFor(account, req);
      const expiresAt = sessionEndFor(account);
      const headers = [cookie("door_device", deviceToken, { secure: SECURE_COOKIES, maxAge: 60 * 60 * 24 * 180 })];
      if (device.held) return send(200, page("Held", heldView()), { "Set-Cookie": headers });
      const token = await startSession(account, device.id, expiresAt);
      await logEvent({ kind: "operator-2fa-enrolled", accountId: account.id });
      headers.push(cookie("door_session", token, { secure: SECURE_COOKIES, expires: new Date(expiresAt).toUTCString() }));
      return send(303, "", { Location: "console", "Set-Cookie": headers });
    }

    if (url.pathname === "/password" && (req.method === "GET" || req.method === "POST")) {
      if (!who) return send(303, "", { Location: "login" });
      if (req.method === "GET") return send(200, page("Change password", passwordView({ error: url.searchParams.get("error") || "", notice: url.searchParams.get("notice") || "" })));
      const form = await body(req);
      const current = String(form.current || "");
      const password = String(form.password || "");
      if (!(await checkPassword(current, who.account.password_hash))) return send(303, "", { Location: "/password?error=" + encodeURIComponent("That is not your current password.") });
      if (password.length < 8) return send(303, "", { Location: "/password?error=" + encodeURIComponent("Use at least eight characters.") });
   if (password !== String(form.password2 || "")) return send(303, "", { Location: "/password?error=" + encodeURIComponent("The two new passwords do not match.") });
   await store.setPassword(who.account.id, await hashPassword(password));
   // A password change must invalidate every other signed-in device.
   const keepSession = who.session?.id || "";
   const keepDevice = who.session?.device_id || "";
   await store.restCall(`/sessions?account_id=eq.${encodeURIComponent(who.account.id)}&id=neq.${encodeURIComponent(keepSession)}`, { method: "DELETE" }).catch(() => {});
   if (keepDevice) await store.restCall(`/devices?account_id=eq.${encodeURIComponent(who.account.id)}&id=neq.${encodeURIComponent(keepDevice)}`, { method: "DELETE" }).catch(() => {});
   await logEvent({ kind: "password-changed", accountId: who.account.id });
   return send(303, "", { Location: "/password?notice=" + encodeURIComponent("Password changed. Other devices have been signed out.") });
    }

    if (url.pathname === "/operator-leads" && req.method === "GET") {
      if (!who || !isOperator(who.account)) return send(404, page("Not found", notice("Not found.")));
      const data = await leadActivity();
      return send(200, page("Club leads", operatorLeadsView({ data }), { wide: true, noindex: true }));
    }

    if (url.pathname === "/operator" && (req.method === "GET" || req.method === "POST")) {
      if (!who || !isOperator(who.account)) return send(404, page("Not found", notice("Not found.")));
      if (req.method === "POST") {
        const form = await body(req);
        try {
          if (form.action === "create-seat") {
            const result = await makeSeat({ requestId: String(form.request || "") });
            if (!result.ok) return send(303, "", { Location: "/operator?error=" + encodeURIComponent(result.error) });
            await logEvent({ kind: "operator-seat-created", accountId: who.account.id, meta: { account: result.account.id, emailed: result.emailed, promoted: Boolean(result.promoted) } });
            const seatNotice = result.claimUrl
              ? (result.emailed ? "Seat created. The claim link is on its way by email." : "Seat created. Send the claim link once.")
              : "The existing reader account is now a club lead. They keep their reading and sign in with their existing email and password, or reset it.";
            return send(200, page("Operator", operatorPage(await dashboard(), { notice: seatNotice, claimUrl: result.claimUrl, claimEmailed: result.emailed, claimEmailError: result.emailError, groupScope: "mine", view: "requests" }), { wide: true }));
          }
          if (form.action === "create-club-lead") {
            const result = await makeSeat({ name: String(form.name || "").trim(), email: String(form.email || "").trim() });
            if (!result.ok) return send(303, "", { Location: "/operator?error=" + encodeURIComponent(result.error) });
            await logEvent({ kind: "operator-club-lead-created", accountId: who.account.id, meta: { account: result.account.id, emailed: result.emailed, promoted: Boolean(result.promoted) } });
            const leadNotice = result.claimUrl
              ? (result.emailed ? "Club lead seat created. The claim link is on its way by email." : "Club lead seat created. Send this claim link once.")
              : "The existing reader account is now a club lead. They keep their reading and sign in with their existing email and password, or reset it.";
            return send(200, page("Operator", operatorPage(await dashboard(), { notice: leadNotice, claimUrl: result.claimUrl, claimEmailed: result.emailed, claimEmailError: result.emailError, groupScope: "mine", view: "requests" }), { wide: true }));
          }
          if (form.action === "deactivate") {
            const result = await deactivateTeacher(String(form.teacher || ""));
            if (!result.ok) return send(303, "", { Location: "/operator?error=" + encodeURIComponent(result.error) });
            await logEvent({ kind: "operator-deactivate", accountId: who.account.id, meta: { teacher: form.teacher } });
            return send(303, "", { Location: "/operator?notice=" + encodeURIComponent("Teacher deactivated.") });
          }
          if (form.action === "reset-reader-password") {
            const target = await store.findAccountById(String(form.account || ""));
            if (!target || isOperator(target)) return send(303, "", { Location: "/operator?error=" + encodeURIComponent("That account cannot be reset here.") });
            const temporaryPassword = "Jollimo-" + newToken().slice(0, 10);
            await store.setPassword(target.id, await hashPassword(temporaryPassword));
            await store.restCall(`/sessions?account_id=eq.${target.id}`, { method: "DELETE" });
            await store.restCall(`/devices?account_id=eq.${target.id}`, { method: "DELETE" });
            await logEvent({ kind: "operator-password-reset", accountId: who.account.id, meta: { account: target.id } });
            return send(200, page("Operator", operatorPage(await dashboard(), {
              notice: "Password reset. Give this temporary password to the reader once; it is shown only here.",
              temporaryPassword,
              groupScope: "mine",
              view: "people",
            }), { wide: true }));
          }
          if (form.action === "release-reader-devices") {
            const target = await store.findAccountById(String(form.account || ""));
            if (!target) return send(303, "", { Location: "/operator?error=" + encodeURIComponent("No such account.") });
            const released = await store.restCall(`/devices?account_id=eq.${target.id}&held=eq.true`, { method: "DELETE", prefer: "return=representation" }).catch(() => null);
            await logEvent({ kind: "operator-devices-released", accountId: who.account.id, meta: { account: target.id } });
            const count = Array.isArray(released) ? released.length : 0;
            return send(303, "", { Location: "/operator?notice=" + encodeURIComponent(`Released ${count} held device${count === 1 ? "" : "s"}.`) });
          }
          if (form.action === "restore-reader") {
            const target = await store.findAccountById(String(form.account || ""));
            if (!target || !target.archived_at) return send(303, "", { Location: "/operator?error=" + encodeURIComponent("That account is not archived.") });
            await store.restCall(`/accounts?id=eq.${encodeURIComponent(target.id)}`, { method: "PATCH", body: { active: true, archived_at: null, archived_by: null } });
            await logEvent({ kind: "operator-reader-restored", accountId: who.account.id, meta: { account: target.id } });
            return send(303, "", { Location: "/operator?notice=" + encodeURIComponent("Restored the reader account. They can sign in again with their code.") });
          }
          if (form.action === "restore-club") {
            const section = await store.sectionById(String(form.section || ""));
            if (!section || !section.archived_at) return send(303, "", { Location: "/operator?error=" + encodeURIComponent("That Club is not archived.") });
            await store.restCall(`/sections?id=eq.${encodeURIComponent(section.id)}`, { method: "PATCH", body: { archived_at: null, archived_by: null } });
            await logEvent({ kind: "operator-club-restored", accountId: who.account.id, meta: { section: section.id, name: section.name } });
            return send(303, "", { Location: "/operator?notice=" + encodeURIComponent("Restored the Club “" + section.name + "”.") });
          }
          if (form.action === "restore-circle") {
            const rows = await store.restCall(`/clubs?id=eq.${encodeURIComponent(String(form.circle || ""))}&select=*&limit=1`).catch(() => []);
            const circle = rows[0];
            if (!circle || circle.active !== false) return send(303, "", { Location: "/operator?error=" + encodeURIComponent("That Circle is not archived.") });
            await store.restCall(`/clubs?id=eq.${encodeURIComponent(circle.id)}`, { method: "PATCH", body: { active: true, archived_at: null, archived_by: null } });
            await logEvent({ kind: "operator-circle-restored", accountId: who.account.id, meta: { circle: circle.id, name: circle.name } });
            return send(303, "", { Location: "/operator?notice=" + encodeURIComponent("Restored the Circle “" + circle.name + "”.") });
          }
          if (form.action === "ban") {
            const result = await banAccount(who.account.id, String(form.account || ""), form.reason || "");
            if (!result.ok) return send(303, "", { Location: "/operator?error=" + encodeURIComponent(result.error) });
            await logEvent({ kind: "operator-ban", accountId: who.account.id, meta: { account: form.account, name: result.name } });
            return send(303, "", { Location: "/operator?notice=" + encodeURIComponent("Banned " + result.name + ". Their sessions are closed.") });
          }
          if (form.action === "unban") {
            await unbanAccount(who.account.id, String(form.account || ""));
            await logEvent({ kind: "operator-unban", accountId: who.account.id, meta: { account: form.account } });
            return send(303, "", { Location: "/operator?notice=" + encodeURIComponent("Account restored.") });
          }
          if (form.action === "execute-deletion") {
            const target = await store.findAccountById(String(form.account || ""));
            if (!target) return send(303, "", { Location: "/operator?error=" + encodeURIComponent("No such reader.") });
            if (target.role !== "pupil" || target.is_operator) return send(303, "", { Location: "/operator?error=" + encodeURIComponent("Only a reader account can be erased through a deletion request.") });
            const request = await pendingForAccount(target.id);
            if (!request || !request.handled_by) return send(303, "", { Location: "/operator?error=" + encodeURIComponent("A steward has not approved that deletion.") });
            const adminCode = openCode(target.code_sealed) || "";
            const adminExpected = adminCode || String(target.pen_name || "a reader");
            if (String(form.confirm || "").trim() !== adminExpected) return send(303, "", { Location: "/operator?error=" + encodeURIComponent(adminCode ? "Type the reader's user code exactly to execute." : "Type the reader's account name exactly to execute.") });
            let removed;
            try {
              removed = await store.eraseAccount(target.id);
            } catch {
              return send(303, "", { Location: "/operator?error=" + encodeURIComponent("The deletion did not complete. Nothing was reported as deleted.") });
            }
            await logEvent({ kind: "deletion-operator-executed", accountId: who.account.id, meta: { ...removed, target: target.id, approved_by: request.handled_by } });
            return send(303, "", { Location: "/operator?notice=" + encodeURIComponent("Erased the account and all data for " + adminExpected + ".") });
          }
          if (form.action === "delete") {
            const result = await deleteAccount(who.account.id, String(form.account || ""), form.confirm || "", String(form.alsoBan || "") === "yes");
            if (!result.ok) return send(303, "", { Location: "/operator?error=" + encodeURIComponent(result.error) });
            await logEvent({ kind: "operator-delete", accountId: who.account.id, meta: { account: form.account, name: result.name } });
            return send(303, "", { Location: "/operator?notice=" + encodeURIComponent("Deleted " + result.name + ".") });
          }
          if (form.action === "bulk-ban") {
            const ids = Array.isArray(form.account) ? form.account : [form.account].filter(Boolean);
            const result = await bulkBan(who.account.id, ids, form.reason || "");
            await logEvent({ kind: "operator-bulk-ban", accountId: who.account.id, meta: { banned: result.banned, refused: result.refused } });
            return send(303, "", { Location: "/operator?notice=" + encodeURIComponent("Banned " + result.banned + " account(s); " + result.refused + " refused.") });
          }
          if (form.action === "revoke-ban") {
            await revokeBan(String(form.ban || ""), who.account.id);
            await logEvent({ kind: "operator-unban-address", accountId: who.account.id, meta: { ban: form.ban } });
            return send(303, "", { Location: "/operator?notice=" + encodeURIComponent("Address ban revoked. The account, if it exists, can sign in again.") });
          }
          return send(303, "", { Location: "/operator?error=" + encodeURIComponent("Unknown action.") });
        } catch (error) {
          return send(303, "", { Location: "/operator?error=" + encodeURIComponent(String(error.message).slice(0, 140)) });
        }
      }
      await logEvent({ kind: "operator-view", accountId: who.account.id });
      return send(200, page("Operator", operatorPage(await dashboard(), { error: url.searchParams.get("error") || "", notice: url.searchParams.get("notice") || "", q: url.searchParams.get("q") || "", filter: url.searchParams.get("filter") || "", showAll: url.searchParams.get("show") === "all", groupScope: url.searchParams.get("groups") === "all" ? "all" : "mine", view: url.searchParams.get("view") || "overview" }), { wide: true }));
    }

    if (url.pathname === "/join" && req.method === "GET") {
      if (who && who.account.role === "pupil") {
        return send(200, page("Join a club", joinClubPage({ error: url.searchParams.get("error") || "", notice: url.searchParams.get("notice") || "" })));
      }
      return send(200, page("Join a reading group", frontView(undefined, { insecure: !SECURE_COOKIES, mode: "pupil", pane: "join" }), { wide: true }));
    }

    if (url.pathname === "/class-join" && req.method === "GET") {
      return send(303, "", { Location: "join" });
    }

    if (url.pathname === "/steward-request" && req.method === "GET") {
      return send(200, page("Ask for a seat", requestSeatPage({ error: url.searchParams.get("error") || "" })));
    }

    if (url.pathname === "/steward-request" && req.method === "POST") {
      const form = await body(req);
      const result = await requestSeat({ name: form.name, contact: form.contact, context: form.context, message: form.message });
      if (!result.ok) return send(303, "", { Location: "/steward-request?error=" + encodeURIComponent(result.error) });
      await logEvent({ kind: "steward-request", meta: { contact: String(form.contact || "").slice(0, 160) } });
      return send(200, page("Ask for a seat", requestSeatPage({ done: true })));
    }

    if (url.pathname === "/claim" && req.method === "GET") {
      const token = String(url.searchParams.get("token") || "");
      if (!(await findSeatToken(token))) return send(400, page("Seat link", claimPage({ token, error: "That seat link has expired or has already been used." })));
      return send(200, page("Set your password", claimPage({ token })));
    }

    if (url.pathname === "/claim" && req.method === "POST") {
      const form = await body(req);
      const token = String(form.token || "");
      const password = String(form.password || "");
      if (password !== String(form.password2 || "")) return send(400, page("Set your password", claimPage({ token, error: "The two passwords do not match." })));
      const result = await claimSeat(token, password);
      if (!result.ok) return send(400, page("Set your password", claimPage({ token, error: result.error })));
      await logEvent({ kind: "steward-claimed", accountId: result.account.id });
      return send(200, page("Seat open", claimDonePage()));
    }

    if (url.pathname === "/forgot" && req.method === "GET") {
      if (!mailerConfigured()) return send(200, page("Forgot password", forgotUnavailablePage(), { noindex: true }));
      return send(200, page("Forgot password", forgotPage(), { noindex: true }));
    }

    if (url.pathname === "/forgot" && req.method === "POST") {
      if (!mailerConfigured()) return send(200, page("Forgot password", forgotUnavailablePage(), { noindex: true }));
      if (await authRateExceeded(`forgot:ip:${clientIp(req)}`, 60, 900)) return send(429, tooMany(req));
      const form = await body(req);
      const email = String(form.email || "").trim().toLowerCase();
      const baseUrl = baseUrlFor(req);
      const result = await requestPasswordReset({ email, baseUrl });
      if (result.accountFound) await logEvent({ kind: "password-reset-requested", accountId: result.accountId, meta: { emailed: result.emailed } });
      // One answer whether or not the address has an account: no enumeration.
      return send(200, page("Forgot password", forgotPage({ done: true }), { noindex: true }));
    }

    if (url.pathname === "/reset" && req.method === "GET") {
      const token = String(url.searchParams.get("token") || "");
      if (!(await findResetToken(token))) return send(400, page("Reset link", forgotPage({ error: "That reset link has expired or has already been used. Ask for a new one below." }), { noindex: true }));
      return send(200, page("Reset password", resetPage({ token }), { noindex: true }));
    }

    if (url.pathname === "/reset" && req.method === "POST") {
      if (await authRateExceeded(`reset:ip:${clientIp(req)}`, 60, 900)) return send(429, tooMany(req));
      const form = await body(req);
      const token = String(form.token || "");
      const password = String(form.password || "");
      if (password.length < 8) return send(400, page("Reset password", resetPage({ token, error: "Use a password of at least eight characters." }), { noindex: true }));
      if (password !== String(form.password2 || "")) return send(400, page("Reset password", resetPage({ token, error: "The two passwords do not match." }), { noindex: true }));
      const result = await consumeReset(token, password);
      if (!result.ok) return send(400, page("Reset link", forgotPage({ error: result.error }), { noindex: true }));
      await logEvent({ kind: "password-reset", accountId: result.account.id });
      return send(200, page("Password changed", resetDonePage(), { noindex: true }));
    }

    if (url.pathname === "/signup" && req.method === "GET") {
      if (!mailerConfigured()) {
        return send(503, page("Create an account", frontView("Email signup is not available just now. Please try again shortly.", { insecure: !SECURE_COOKIES, mode: "signup" }), { wide: true }));
      }
      return send(200, page("Create account — Jollimo", frontView(undefined, { insecure: !SECURE_COOKIES, mode: "signup" }), { wide: true }));
    }

    if (url.pathname === "/signup" && req.method === "POST") {
      const again = (message, status = 400) => send(status, page("Create account — Jollimo", frontView(message, { insecure: !SECURE_COOKIES, mode: "signup" }), { wide: true }));
      if (!mailerConfigured()) return again("Email signup is not available just now. Please try again shortly.", 503);
      if (await authRateExceeded(`signup:ip:${clientIp(req)}`, 60, 900)) return send(429, tooMany(req));
      const form = await body(req);
      const email = cleanEmail(form.email);
      if (!emailLooksValid(email)) return again("That email address does not look complete. Check there is no space and that it has an @ and a dot.");
      if (String(form.consent || "") !== "yes") return again("Please confirm you have read what Jollimo keeps.");
      if (await authRateExceeded(`signup:email:${email}`, 4, 3600)) return send(429, tooMany(req));
      const result = await signUpReader({ email, baseUrl: baseUrlFor(req) });
      if (!result.ok) return again(result.error || "That did not work. Please try again.");
      await logEvent({ kind: "reader-signup", accountId: result.accountId || null, meta: { outcome: result.kind, emailed: Boolean(result.emailed), via: "email" } });
      return send(200, page("Check your inbox", checkInboxPage({ email, sent: result.kind === "blocked" ? true : Boolean(result.emailed) }), { noindex: true }));
    }

    if (url.pathname === "/verify-email" && req.method === "GET") {
      const token = String(url.searchParams.get("token") || "");
      if (!token) return send(200, page("Confirm your email", verifyLandingPage({ email: cleanEmail(url.searchParams.get("email") || "") }), { noindex: true }));
      // A GET never consumes the token (mail scanners and link previews must
      // not be able to confirm an address). The owner confirms with a POST.
      return send(200, page("Confirm your email", verifyConfirmPage({ token }), { noindex: true }));
    }

    if (url.pathname === "/verify-email" && req.method === "POST") {
      if (!mailerConfigured()) return send(503, page("Confirm your email", verifyLandingPage({ error: "Email is not set up on this site yet." }), { noindex: true }));
      if (await authRateExceeded(`verify:ip:${clientIp(req)}`, 60, 900)) return send(429, tooMany(req));
      const form = await body(req);
      const token = String(form.token || "");
      if (token) {
        const result = await verifyEmailToken(token);
        if (!result.ok) {
          return send(400, page("Confirm your email", verifyLandingPage({ error: "That confirmation link has expired or has already been used. Enter your email below for a new one." }), { noindex: true }));
        }
        await logEvent({ kind: "email-verified", accountId: result.account.id });
        return send(303, "", { Location: `/reset?token=${encodeURIComponent(result.resetToken || "")}` });
      }
      const email = cleanEmail(form.email);
      if (emailLooksValid(email) && !(await authRateExceeded(`verify:email:${email}`, 4, 900))) {
        const result = await resendVerification({ email, baseUrl: baseUrlFor(req) });
        if (result.accountFound) await logEvent({ kind: "verification-resent", accountId: result.accountId || null, meta: { emailed: Boolean(result.emailed) } });
      }
      return send(200, page("Confirm your email", verifyLandingPage({ email, sent: true }), { noindex: true }));
    }

    if (url.pathname === "/sections" && req.method === "POST") {
      if (!who || who.account.role !== "teacher") return send(403, page("Not yours", notice("That screen is the teacher's.")));
      if (who.account.active === false) return send(403, page("Not yours", notice("This account is closed.")));
      const form = await body(req);
      const name = String(form.name || "").trim().slice(0, 60);
      if (!name) return send(303, "", { Location: "console" });
      const section = await store.createSection({ teacherId: who.account.id, name });
      await logEvent({ kind: "section-created", accountId: who.account.id, meta: { name } });
      return send(303, "", { Location: `console?section=${section.id}` });
    }

    if (url.pathname === "/sections-delete" && req.method === "POST") {
      if (!who || who.account.role !== "teacher") return send(403, page("Not yours", notice("That screen is the teacher's.")));
      if (who.account.active === false) return send(403, page("Not yours", notice("This account is closed.")));
      const form = await body(req);
      const sectionId = String(form.section || "");
      const owned = (await store.sectionsFor(who.account.id)).find((section) => section.id === sectionId);
      if (!owned) return send(404, page("No such Club", notice("That Club is not yours, or no longer exists.")));
      if (String(form.confirm || "").trim() !== owned.name) {
        return send(303, "", { Location: `/console?section=${encodeURIComponent(owned.id)}&error=${encodeURIComponent("Club name did not match. Nothing was deleted.")}` });
      }
      await store.restCall(`/sections?id=eq.${encodeURIComponent(owned.id)}`, { method: "PATCH", body: { archived_at: new Date().toISOString(), archived_by: who.account.id } });
      await logEvent({ kind: "section-archived", accountId: who.account.id, meta: { section: owned.id, name: owned.name } });
      return send(303, "", { Location: `/console?notice=${encodeURIComponent("Archived the Club “" + owned.name + "”. Reader accounts and reading data were kept.")}` });
    }

    if (url.pathname === "/enrol" && req.method === "GET") {
      return send(200, page("Join", joinView(url.searchParams.get("error"))));
    }

    // deletion is on request: the reader asks, the steward acts. The old route is kept only to refuse deletion.
    if ((url.pathname === "/request-deletion" || url.pathname === "/delete-my-reading") && req.method === "POST") {
      if (!who) return send(303, "", { Location: "login" });
      if (who.account.role !== "pupil") return send(403, page("Not yours", notice("That control is a reader's.")));
      if (rateExceeded(`deletion-request:${who.account.id}`, 5, 60 * 60 * 1000)) return send(429, page("Slow down", notice("You have asked several times. Your request is already with your steward.")));
      const form = await body(req);
      await requestDeletion(who.account.id, form.note || "");
      await logEvent({ kind: "deletion-requested", accountId: who.account.id, meta: {} });
      return send(200, page("Deletion requested", notice("Your club lead has been asked to approve deleting your account and all its data. Nothing is deleted until the steward approves and the operator executes it.")));
    }

    // a steward approves a reader's request; the operator executes it
    if (url.pathname === "/delete-reading" && req.method === "POST") {
      if (!who || who.account.role !== "teacher") return send(403, page("Not yours", notice("That screen is the teacher's.")));
      const form = await body(req);
      const target = await store.findAccountById(String(form.account || ""));
      if (!target) return send(404, page("No such reader", notice("That reader is not in the class.")));
      // only a pupil in one of this teacher's sections
      const sections = await store.sectionsFor(who.account.id);
      let allowed = false;
      for (const section of sections) {
        if ((await store.membersOf(section.id)).some((row) => row.account_id === target.id)) { allowed = true; break; }
      }
      if (!allowed) return send(403, page("Not yours", notice("That reader is not in one of your classes.")));
      const approval = await approveDeletion(target.id, who.account.id);
      if (!approval.ok) return send(approval.status || 400, page("Not yet", notice(approval.error)));
      await logEvent({ kind: "deletion-steward-approved", accountId: target.id, meta: { by: who.account.id } });
      return send(200, page("Awaiting operator", notice("You approved this deletion request. The operator must execute it; nothing has been deleted yet.")));
    }

    if (url.pathname === "/privacy") {
      return send(200, page("Privacy", privacyView()));
    }

    if (url.pathname === "/class-join" && req.method === "POST") {
      const form = await body(req);
      if (who && who.account.role === "pupil") {
        if (await authRateExceeded(`join-club:${who.account.id}`, 10, 600)) return send(429, tooMany(req));
        const typed = String(form.classCode || "").trim().toUpperCase();
        const sections = await store.allSections();
        const section = sections.find((candidate) => classCodeFor(candidate.id) === typed);
        if (!section) return send(400, page("Join a club", joinClubPage({ error: "That club code did not match a club." }), { noindex: true }));
        const already = (await store.sectionsForPupil(who.account.id).catch(() => [])).some((row) => row.id === section.id);
        if (!already) {
          await store.addMembership({ sectionId: section.id, accountId: who.account.id });
          await sendSafetyNote({ sectionId: section.id, readerId: who.account.id, stewardId: section.teacher_id }).catch((error) => console.error("safety note:", error.message));
        }
        await logEvent({ kind: "class-join", accountId: who.account.id, meta: { section: section.name, consent: true, via: who.account.email ? "email-account" : "code" } });
        return send(303, "", { Location: "/home" });
      }
      if (rateExceeded(`join:${clientIp(req)}`, 8, 10 * 60 * 1000)) return send(429, tooMany(req), { "content-type": "text/html; charset=utf-8" });
      const typed = String(form.classCode || "").trim().toUpperCase();
      const digits = digitsOf(form.code);
      const password = String(form.password || "");
      const sections = await store.allSections();
      const section = sections.find((candidate) => classCodeFor(candidate.id) === typed);
      if (digits.length === 6 && (await isBanned(identifierFor(digits)))) return send(400, page("Join", frontView("That address is barred.", { insecure: !SECURE_COOKIES, mode: "pupil", pane: "join" }), { wide: true }));
      const taken = digits.length === 6 ? await store.findAccountByIdentifier(identifierFor(digits)) : null;
      const consented = String(form.consent || "") === "yes";
      if (taken && taken.active === false) return send(400, page("Join", frontView("That account is not active. Ask your club lead.", { insecure: !SECURE_COOKIES, mode: "pupil", pane: "join" }), { wide: true }));
      // A returning reader signing in with digits and password gets the same
      // DB-backed throttle as the email door; otherwise a borrowed class code
      // would allow unlimited password guesses against that child's account.
      if (taken && (await authRateExceeded(`join-returning:${taken.id}`, 10, 600))) return send(429, tooMany(req), { "content-type": "text/html; charset=utf-8" });
      // is this the same child coming back? then it is not a collision, it is a sign-in
      if (taken && (await checkPassword(password, taken.password_hash))) {
        await store.addMembership({ sectionId: section.id, accountId: taken.id }).catch(() => {});
        await sendSafetyNote({ sectionId: section.id, readerId: taken.id, stewardId: section.teacher_id }).catch(() => {});
        const { device, token: deviceToken } = await deviceFor(taken, req);
        const sessionToken = await startSession(taken, device.id);
        await logEvent({ kind: "returning", accountId: taken.id, meta: { section: section.name } });
        return send(303, "", {
          Location: "/",
          "Set-Cookie": [
            cookie("door_device", deviceToken, { secure: SECURE_COOKIES, maxAge: 60 * 60 * 24 * 180 }),
            cookie("door_session", sessionToken, { secure: SECURE_COOKIES, expires: new Date(endOfDay()).toUTCString() }),
          ],
        });
      }
      // the one failure worth naming: a number that is already somebody's. Everything else stays one message.
      if (taken) {
        return send(400, page("Join", frontView("Those digits are already in use. Tell your club lead — they know which number belongs to whom, and only they can sort it out.", { insecure: !SECURE_COOKIES, mode: "pupil", pane: "join" }), { wide: true }));
      }
      const ok = Boolean(section) && digits.length === 6 && password.length >= 8 && consented;
      if (!ok) {
        return send(400, page("Join", frontView("That did not work. Check the group code, your six digits, and your password.", { insecure: !SECURE_COOKIES, mode: "pupil", pane: "join" }), { wide: true }));
      }
      // the name is given, not chosen: a child inventing one under pressure types something they know
      const usedNames = await store.globalPenNames();
      let penName = String(form.penName || "").trim().replace(/\s+/g, " ").slice(0, 24);
      if (penName) {
        const reserved = new Set(["teacher", "steward", "jollimo", "admin", "moderator", "operator"]);
        const validName = penName.length >= 2
          && /^[\p{L}\p{N}][\p{L}\p{N}'’ .-]*$/u.test(penName)
          && !reserved.has(penName.toLowerCase())
          && !usedNames.includes(penName.toLowerCase());
        if (!validName) {
          return send(400, page("Join", frontView("That pen name is not available. Leave it blank and we will give you one, or choose another.", { insecure: !SECURE_COOKIES, mode: "pupil", pane: "join" }), { wide: true }));
        }
      }
      if (!penName) {
        const ADJECTIVES = ["Quiet", "Pale", "Winter", "Grey", "Salt", "Feral", "Amber", "Low", "Bright", "Still"];
        const NOUNS = ["Heron", "Lamp", "Harbour", "Ink", "Fog", "Fen", "Bell", "Compass", "Margin", "Watchman"];
        for (let attempt = 0; attempt < 40; attempt += 1) {
          const candidate = `${ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)]} ${NOUNS[Math.floor(Math.random() * NOUNS.length)]}`;
          const withNumber = attempt > 20 ? `${candidate} ${2 + (attempt % 8)}` : candidate;
          if (!usedNames.includes(withNumber.toLowerCase())) { penName = withNumber; break; }
        }
        if (!penName) penName = `Reader ${Math.floor(100 + Math.random() * 900)}`;
      }
      const account = await store.createAccount({
        identifier: identifierFor(digits),
        codeSealed: sealCode(digits),
        passwordHash: await hashPassword(password),
        role: "pupil",
        penName,
        provenance: "school",
        consentBy: "self",
      });
      await store.addMembership({ sectionId: section.id, accountId: account.id });
      await sendSafetyNote({ sectionId: section.id, readerId: account.id, stewardId: section.teacher_id }).catch((error) => console.error("safety note:", error.message));
      await logEvent({ kind: "class-join", accountId: account.id, meta: { section: section.name, consent: true } });
      const { device, token: deviceToken } = await deviceFor(account, req);
      const sessionToken = await startSession(account, device.id);
      return send(303, "", {
        Location: "/",
        "Set-Cookie": [
          cookie("door_device", deviceToken, { secure: SECURE_COOKIES, maxAge: 60 * 60 * 24 * 180 }),
          cookie("door_session", sessionToken, { secure: SECURE_COOKIES, expires: new Date(endOfDay()).toUTCString() }),
        ],
      });
    }

    if ((url.pathname === "/enrol" || url.pathname === "/join") && req.method === "POST") {
      const form = await body(req);
      const digits = digitsOf(form.code);
      const password = String(form.password || "");
      const tokenRow = await store.findEnrolmentToken(hashToken(String(form.token || "").trim().toUpperCase()));
      if (tokenRow && new Date(tokenRow.expires_at).getTime() < Date.now()) {
        return send(400, page("Join", joinView("That token has expired. Ask your club lead for a fresh slip.")));
      }
      const account = tokenRow?.account_id ? await store.findAccountById(tokenRow.account_id) : null;
      const codeMatches = Boolean(account) && openCode(account.code_sealed) === digits;
      const ok = Boolean(tokenRow && account && codeMatches && password.length >= 8 && password === String(form.password2 || ""));
      if (!ok) {
        return send(400, page("Join", joinView("That did not work. Check the code and token on your slip, and that both passwords match.")));
      }
      // Spend the token first, conditionally, so a replay (or a race) cannot
      // enrol twice. If the conditional update lost, nothing else changes.
      if (!(await store.useEnrolmentToken(tokenRow.id, account.id))) {
        return send(400, page("Join", joinView("That token has already been used. Ask your club lead for a fresh slip.")));
      }
      await store.setPassword(account.id, await hashPassword(password));
      const { device, token: deviceToken } = await deviceFor(account, req);
      const sessionToken = await startSession(account, device.id);
      await logEvent({ kind: "enrol", accountId: account.id });
      return send(303, "", {
        Location: "read",
        "Set-Cookie": [
          cookie("door_device", deviceToken, { secure: SECURE_COOKIES, maxAge: 60 * 60 * 24 * 180 }),
          cookie("door_session", sessionToken, { secure: SECURE_COOKIES, expires: new Date(endOfDay()).toUTCString() }),
        ],
      });
    }

    if (url.pathname === "/logout") {
      const token = parseCookies(req.headers.cookie).door_session;
      if (token) await store.deleteSession(hashToken(token));
      return send(303, "", { Location: "login", "Set-Cookie": cookie("door_session", "", { secure: SECURE_COOKIES, maxAge: 0 }) });
    }

    if (url.pathname === "/read") {
      if (!who) return send(303, "", { Location: "login" });
      if (who.account.role === "teacher") return send(303, "", { Location: "console" });
      let unit = url.searchParams.get("unit");
      if (!unit) {
        const recent = await store.restCall(
          `/reading?account_id=eq.${encodeURIComponent(who.account.id)}&select=unit,last_beat&order=last_beat.desc&limit=1`,
        );
        const candidate = recent[0]?.unit;
        unit = candidate && !String(candidate).includes("::") && leavesOf(candidate) ? candidate : novel.units[0].title;
      }
      // This legacy reader addresses novel-pack chapters by title only. A
      // prefixed key could smuggle a novel title under another book's
      // canonical unit key and wrongly count toward that book.
      if (String(unit).includes("::")) return send(404, page("No such chapter", notice("That chapter is not in the pack.")));
      const data = leavesOf(unit);
      if (!data) return send(404, page("No such chapter", notice("That chapter is not in the pack.")));
      await ensureRequirements(unit);
      const explicitLeaf = url.searchParams.get("leaf");
      let leaf = Number(explicitLeaf ?? 0);
      if (explicitLeaf === null) {
        const rows = await store.readingFor(who.account.id, unit);
        const firstUnfinished = data.need.findIndex((need, i) => (rows.find((r) => r.leaf === i)?.seconds || 0) + 0.05 < need);
        leaf = firstUnfinished === -1 ? 0 : firstUnfinished;
      }
      leaf = Math.max(0, Math.min(data.blocks.length - 1, leaf));
      const state = await stateFor(who.account.id, unit);
      return send(200, page("Read", readView(unit, leaf, data, state, novel.units.map((u) => u.title))));
    }

    if (url.pathname === "/state") {
      if (!who) return json(401, { ok: false });
      const unit = url.searchParams.get("unit") || novel.units[0].title;
      return json(200, { ok: true, state: await stateFor(who.account.id, unit) });
    }

    if (url.pathname === "/me") {
      if (!who) return json(401, { ok: false });
      return json(200, { ok: true, id: who.account.id, role: who.account.role, code: openCode(who.account.code_sealed) || "", penName: who.account.pen_name || "Your reading" }, { "Cache-Control": "private, max-age=5" });
    }

    if (url.pathname === "/homework-broadcast" && req.method === "GET") {
      if (!who) return json(200, { ok: true, assignments: [] });
      return json(200, { ok: true, assignments: await homeworkBroadcastPayload(who.account) });
    }

    if (url.pathname === "/reading-score" && req.method === "GET") {
      return json(200, await readingScorePayload(who ? who.account : null, url.searchParams.get("offset")));
    }

    if ((url.pathname === "/standing" || url.pathname === "/leaderboard") && req.method === "GET") {
      if (!who) return send(303, "", { Location: "login" });
      if (who.account.role === "teacher") return send(303, "", { Location: "reputation" });
      const sections = await store.sectionsForPupil(who.account.id);
      const peers = await store.accountsInSections(sections.map((section) => section.id)).catch(() => []);
      const people = peers.filter((person) => person.role !== "teacher");
      if (!people.some((person) => person.id === who.account.id)) people.push(who.account);
      const ids = people.map((person) => person.id);
      const standings = await standingForIds(ids);
      const evidence = await weeklyEvidenceFor({ accountIds: ids });
      const names = new Map(people.map((person) => [person.id, person.pen_name || "a reader"]));
      const rows = standings.map((row) => ({ ...row, penName: names.get(row.id) || "a reader" }));
      const mine = rows.find((row) => row.id === who.account.id) || rows[0];
      return send(200, page("Leaderboard", standingView({ me: who.account, rows, weekRow: mine, lifeRow: mine.lifetime, evidence })));
    }

    if ((url.pathname === "/games/leaderboard" || url.pathname === "/games/leaderboard/") && req.method === "GET") {
      if (!who) return send(303, "", { Location: "/login" });
      let people = [];
      if (who.account.role === "teacher") {
        const sections = await store.sectionsFor(who.account.id).catch(() => []);
        people = await store.accountsInSections(sections.map((section) => section.id)).catch(() => []);
      } else {
        const sections = await store.sectionsForPupil(who.account.id);
        people = await store.accountsInSections(sections.map((section) => section.id)).catch(() => []);
      }
      people = people.filter((person) => person.role !== "teacher" || person.id === who.account.id);
      if (!people.some((person) => person.id === who.account.id)) people.push(who.account);
      const names = new Map(people.map((person) => [person.id, person.pen_name || "a reader"]));
      const rows = (await boostRowsFor(people.map((person) => person.id))).map((row) => ({ ...row, penName: names.get(row.id) || "a reader" }));
      const range = url.searchParams.get("range") === "all" ? "all" : "week";
      return send(200, page("Reading Boost leaderboard", boostLeaderboardView({ meId: who.account.id, rows, range, since: startOfWeek() }), { wide: true }));
    }

    if (url.pathname === "/reputation" && req.method === "GET") {
      if (!who) return send(303, "", { Location: "login" });
      if (who.account.role !== "teacher") return send(403, page("Not yours", notice("That screen is the steward's.")));
      const sections = await store.sectionsFor(who.account.id);
      const chosen = sections.find((section) => section.id === url.searchParams.get("section")) ?? sections[0] ?? null;
      if (!chosen) return send(200, page("Weekly standing", stewardReputationView({ rows: [], sections, chosen: null, average: 0 })));
      const people = (await store.accountsInSections([chosen.id]).catch(() => [])).filter((person) => person.role !== "teacher");
      const names = new Map(people.map((person) => [person.id, person.pen_name || "a reader"]));
      const scores = await standingForIds(people.map((person) => person.id));
      const rows = scores.map((row) => ({ ...row, penName: names.get(row.id) || "a reader" }));
      const average = rows.length ? rows.reduce((total, row) => total + row.rating, 0) / rows.length : 0;
      return send(200, page("The weekly room", stewardReputationView({ rows, sections, chosen, average }), { wide: true }));
    }

    if (url.pathname === "/banner-state" && req.method === "GET") {
      if (!who) return json(401, { ok: false });
      const book = String(url.searchParams.get("book") || "");
      const chapter = String(url.searchParams.get("chapter") || "");
      if (!/^[a-z0-9-]{1,90}$/.test(book) || !/^[a-z0-9-]+\.html$/.test(chapter)) return json(400, { ok: false });
      const state = await bannerState(who.account, book, chapter);
      return json(200, { ok: true, ...state });
    }

    if (url.pathname === "/banner" && req.method === "GET") {
      if (!who) return send(303, "", { Location: "login" });
      const book = String(url.searchParams.get("book") || "");
      const chapter = String(url.searchParams.get("chapter") || "");
      if (!/^[a-z0-9-]{1,90}$/.test(book) || !/^[a-z0-9-]+\.html$/.test(chapter)) {
        return send(404, page("No such chapter", notice("That chapter could not be found.")));
      }
      const state = await bannerState(who.account, book, chapter);
      const title = String(url.searchParams.get("title") || "").slice(0, 160);
      const back = safeLocalPath(String(url.searchParams.get("back") || ""), `/${book}/${chapter}`);
      return send(200, page("Chapter banner", bannerPage({
        book, chapter, title, current: state, isLeader: state.isLeader,
        leaderName: state.leaderName, back,
        error: String(url.searchParams.get("error") || ""),
        notice: String(url.searchParams.get("notice") || ""),
      })));
    }

    if (url.pathname === "/banner-set" && req.method === "POST") {
      if (!who) return json(401, { ok: false });
      const form = await body(req);
      const book = String(form.book || "");
      const chapter = String(form.chapter || "");
      if (!/^[a-z0-9-]{1,90}$/.test(book) || !/^[a-z0-9-]+\.html$/.test(chapter)) return json(400, { ok: false });
      const state = await bannerState(who.account, book, chapter);
      if (!state.isLeader) return send(403, page("Not this week", notice("Only this week's leader can set the banner.")));
      const back = safeLocalPath(String(form.back || ""), `/${book}/${chapter}`);
      const judgment = await judgeBanner({ book, chapter, title: form.title, variant: form.variant, caption: form.caption });
      if (!judgment) {
        return send(303, "", { Location: `/banner?book=${encodeURIComponent(book)}&chapter=${encodeURIComponent(chapter)}&title=${encodeURIComponent(String(form.title || ""))}&back=${encodeURIComponent(back)}&error=${encodeURIComponent("That caption could not be checked right now. The current banner is unchanged.")}` });
      }
      const result = await saveBanner({ account: who.account, book, chapter, title: form.title, variant: String(form.variant || ""), caption: form.caption, judgment });
      if (!result.ok) {
        return send(303, "", { Location: `/banner?book=${encodeURIComponent(book)}&chapter=${encodeURIComponent(chapter)}&title=${encodeURIComponent(String(form.title || ""))}&back=${encodeURIComponent(back)}&error=${encodeURIComponent(result.error || "That banner was not set.")}` });
      }
      return send(303, "", { Location: back + (back.includes("?") ? "&" : "?") + "banner=set" });
    }

    if (url.pathname === "/listen-word" && req.method === "GET") {
      const raw = String(url.searchParams.get("word") || "").normalize("NFKC");
      const word = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}']+$/gu, "").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 60);
      if (!word || /\s/.test(word)) return json(400, { error: "one word only" });
      const digest = createHash("sha256").update(word).digest("hex");
      const storage = (process.env.SUPABASE_URL || "https://zpfrpugmwmlfehalzhgf.supabase.co").replace(/\/$/, "");
      const urlForWord = `${storage}/storage/v1/object/public/audio/words/${digest}/bm_lewis.mp3`;
      const audio = await fetch(urlForWord, { method: "HEAD", cache: "no-store" }).catch(() => null);
      if (audio?.ok) return json(200, { state: "ready", word, url: urlForWord });
      const unit = `tts-word:${digest}`;
      const recent = await store.restCall(`/events?kind=eq.tts-word&unit=eq.${encodeURIComponent(unit)}&select=id,meta&order=at.desc&limit=5`).catch(() => []);
      if (!recent.some((job) => ["queued", "processing"].includes(job.meta?.status))) {
        await store.restCall("/events", {
          method: "POST",
          body: { kind: "tts-word", unit, meta: { word, voice: "bm_lewis", status: "queued" } },
        }).catch(() => null);
      }
      return json(202, { state: "preparing", word });
    }

    if (url.pathname === "/listen" && req.method === "GET") {
      const book = String(url.searchParams.get("book") || "").trim();
      const chapter = Number(url.searchParams.get("chapter") || 0);
      if (!/^[a-z0-9-]+$/i.test(book) || !Number.isInteger(chapter) || chapter < 1 || chapter > 1000) {
        return json(400, { error: "bad chapter" });
      }
      const storage = (process.env.SUPABASE_URL || "https://zpfrpugmwmlfehalzhgf.supabase.co").replace(/\/$/, "");
      const manifestUrl = `${storage}/storage/v1/object/public/audio/${encodeURIComponent(book)}/${chapter}/bm_lewis/0.90/manifest.json`;
      const manifest = await fetch(manifestUrl, { cache: "no-store" }).catch(() => null);
      if (manifest?.ok) {
        return send(200, await manifest.text(), { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      }
      const unit = `tts:${book}:${chapter}`;
      const recent = await store.restCall(`/events?kind=eq.tts-job&unit=eq.${encodeURIComponent(unit)}&select=id,meta&order=at.desc&limit=5`).catch(() => []);
      const active = recent.some((job) => ["queued", "processing"].includes(job.meta?.status));
      if (!active) {
        await store.restCall("/events", {
          method: "POST",
          body: { kind: "tts-job", unit, meta: { book, chapter, voice: "bm_lewis", speed: 0.9, status: "queued" } },
        }).catch(() => null);
      }
      return json(202, { state: "preparing", book, chapter, voice: "bm_lewis" });
    }

    // ---------------------------------------------------------------- class room
    // One room per class. The old class board and per-book chat below are
    // retired: their URLs redirect and their writes are refused.
    const roomPageOptions = {
      wide: true,
      noindex: true,
      bodyClass: "room-body",
      head: '<link rel="stylesheet" href="/class-room.css">',
    };
    const roomJson = (status, data) => json(status, data, { "Cache-Control": "no-store" });
    const parseJsonField = (raw, fallback) => {
      if (typeof raw !== "string") return fallback;
      try { return JSON.parse(raw); } catch { return fallback; }
    };
    const roomError = (result) => roomJson(result.status || 400, { ok: false, error: result.error || "That action could not be completed." });

    if ((url.pathname === "/class-room" || url.pathname === "/class-room/") && req.method === "GET") {
      if (!who) return send(303, "", { Location: "/login" });
    const initial = await loadRoom(who.account, { sectionId: url.searchParams.get("section") || "", thread: url.searchParams.get("thread") || "", root: url.searchParams.get("root") || "" });
      if (!initial.ok) return send(initial.status || 404, page("Class room", notice(initial.error || "That class room is not available."), { wide: true, noindex: true }));
      if (!initial.room) return send(200, page("Class room", classRoomUnavailable({ account: who.account }), roomPageOptions));
      return send(200, page(`${initial.room.section.name} · Class room`, classRoomPage({ initial, account: who.account }), roomPageOptions));
    }

    if (url.pathname === "/room-data" && req.method === "GET") {
      if (!who) return roomJson(401, { ok: false });
      if (await authRateExceeded(`room-data:${who.account.id}`, 180, 60)) return roomJson(429, { ok: false, error: "Slow down the class room refresh for a moment." });
      const result = await loadRoom(who.account, {
        sectionId: url.searchParams.get("section") || "",
        before: url.searchParams.get("before") || "",
        limit: Number(url.searchParams.get("limit") || 60),
        thread: url.searchParams.get("thread") || "",
        root: url.searchParams.get("root") || "",
      });
      if (!result.ok) return roomError(result);
      return roomJson(200, result);
    }

    if (url.pathname === "/room-events" && req.method === "GET") {
      if (!who) return roomJson(401, { ok: false });
      if (await authRateExceeded(`room-events:${who.account.id}`, 120, 60)) return roomJson(429, { ok: false, error: "Slow down the class room connection for a moment." });
      const sectionId = url.searchParams.get("section") || "";
      if (!sectionId) return roomJson(400, { ok: false, error: "Choose a class first." });
      const result = await waitForRoomEvents(who.account, {
        sectionId,
        after: Number(url.searchParams.get("after") || 0),
        waitMs: url.searchParams.get("wait") === "0" ? 0 : 5000,
      });
      if (!result.ok) return roomError(result);
      return roomJson(200, result);
    }

    if (url.pathname === "/quote-search" && req.method === "GET") {
      if (!who) return roomJson(401, { ok: false });
      if (rateExceeded(`quote-search:${who.account.id}`, 180, 60 * 1000)) {
        return roomJson(429, { ok: false, error: "Slow down the quote search for a moment.", results: [] });
      }
      const q = String(url.searchParams.get("q") || "").trim().slice(0, 240);
      try {
        return roomJson(200, { ok: true, q, results: await searchQuotes(q, { limit: 6 }) });
      } catch {
        return roomJson(503, { ok: false, error: "Quote search is unavailable right now.", results: [] });
      }
    }

    if (url.pathname === "/room-message" && req.method === "POST") {
      if (!who) return roomJson(401, { ok: false });
      const form = await body(req);
      const segments = parseJsonField(form.segments, null);
      if (!Array.isArray(segments)) return roomJson(400, { ok: false, error: "That message could not be read." });
      const result = await createRoomMessage(who.account, {
        sectionId: form.section || "",
        parentId: form.parent || null,
        segments,
        clientId: form.client_id || form.clientId || "",
        pasteMeta: form,
      });
      return result.ok ? roomJson(200, result) : roomError(result);
    }

    if (url.pathname === "/room-poll" && req.method === "POST") {
      if (!who) return roomJson(401, { ok: false });
      const form = await body(req);
      const options = parseJsonField(form.options, []);
      const result = await createRoomPoll(who.account, {
        sectionId: form.section || "",
        question: form.question || "",
        options,
        clientId: form.client_id || form.clientId || "",
      });
      return result.ok ? roomJson(200, result) : roomError(result);
    }

    if (url.pathname === "/room-poll-vote" && req.method === "POST") {
      if (!who) return roomJson(401, { ok: false });
      const form = await body(req);
      const result = await voteInPoll(who.account, {
        messageId: form.message || form.id || "",
        optionIndex: Number(form.option_index ?? form.optionIndex),
      });
      return result.ok ? roomJson(200, result) : roomError(result);
    }

    if (url.pathname === "/room-endorse" && req.method === "POST") {
      if (!who) return roomJson(401, { ok: false });
      const form = await body(req);
      const result = await toggleRoomEndorsement(who.account, { messageId: form.message || form.id || "" });
      return result.ok ? roomJson(200, result) : roomError(result);
    }

    if (url.pathname === "/room-pin" && req.method === "POST") {
      if (!who) return roomJson(401, { ok: false });
      const form = await body(req);
      const result = await setRoomPin(who.account, { messageId: form.message || form.id || "", pinned: form.pinned === "true" || form.pinned === "1" });
      return result.ok ? roomJson(200, result) : roomError(result);
    }

    if (url.pathname === "/room-lock" && req.method === "POST") {
      if (!who) return roomJson(401, { ok: false });
      const form = await body(req);
      const result = await setRoomLock(who.account, { messageId: form.message || form.id || "", locked: form.locked === "true" || form.locked === "1" });
      return result.ok ? roomJson(200, result) : roomError(result);
    }

    if (url.pathname === "/room-delete" && req.method === "POST") {
      if (!who) return roomJson(401, { ok: false });
      const form = await body(req);
      const result = await deleteRoomMessage(who.account, { messageId: form.message || form.id || "" });
      return result.ok ? roomJson(200, result) : roomError(result);
    }

    const retiredBoardPaths = new Set([
      "/discourse", "/discourse/", "/discourse/open", "/discourse-open", "/discourse-create", "/discourse-save",
      "/board-answer", "/board-comment", "/board-vote", "/board-report", "/board-remove", "/board-lock",
      "/board-pin", "/board-endorse", "/board-poll-vote",
    ]);
    if (retiredBoardPaths.has(url.pathname)) {
      const section = url.searchParams.get("section");
      if (req.method === "GET" || req.method === "HEAD") {
        return send(302, "", { Location: `/class-room${section ? `?section=${encodeURIComponent(section)}` : ""}` });
      }
      return roomJson(410, { ok: false, error: "The class board has moved to the class room." });
    }
    if (url.pathname === "/chat") {
      if (req.method === "GET" || req.method === "HEAD") return send(302, "", { Location: "/class-room" });
      return roomJson(410, { ok: false, error: "The legacy class chat has moved to the class room." });
    }

    if (url.pathname === "/discourse" && req.method === "GET") {
      if (!who) return send(303, "", { Location: "login" });
      const isSteward = who.account.role === "teacher" || isOperator(who.account);
      const sections = isOperator(who.account)
        ? await store.restAll("/sections?select=id,name&limit=1000").catch(() => [])
        : isSteward
          ? await store.sectionsFor(who.account.id)
          : await store.sectionsForPupil(who.account.id).catch(() => []);
      const chosen = sections.find((section) => section.id === url.searchParams.get("section")) ?? sections[0] ?? null;
      if (!chosen) return send(200, page("Class board", notice(isSteward ? "Make a Club and the class board opens here." : "Your club lead has not opened the class board yet. Check back soon."), { wide: true, noindex: true }));
      const sort = ["hot", "new", "top"].includes(url.searchParams.get("sort")) ? url.searchParams.get("sort") : "hot";
      const prompts = await boardForSection(chosen.id, who.account);
      const reports = isSteward
        ? (await store.restCall("/events?kind=eq.board-report&select=id,at,meta&order=at.desc&limit=100").catch(() => []))
          .filter((row) => String(row.meta?.section || "") === chosen.id)
        : [];
      prompts.sort((a, b) => {
        if ((a.pinned ? 1 : 0) !== (b.pinned ? 1 : 0)) return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
        if (sort === "new") return String(b.created_at).localeCompare(String(a.created_at));
        if (sort === "top") return (b.score || 0) - (a.score || 0) || String(b.created_at).localeCompare(String(a.created_at));
        return ((b.score || 0) + b.answerCount * 2 + b.commentCount) - ((a.score || 0) + a.answerCount * 2 + a.commentCount);
      });
      const q = String(url.searchParams.get("q") || "").trim().slice(0, 80);
      const top = [...prompts]
        .filter((prompt) => !prompt.pinned && ((prompt.answerCount || 0) + (prompt.commentCount || 0) + (prompt.score || 0)) > 0)
        .sort((a, b) => ((b.score || 0) + (b.answerCount || 0) * 3 + (b.commentCount || 0)) - ((a.score || 0) + (a.answerCount || 0) * 3 + (a.commentCount || 0)))
        .slice(0, 3)
        .map((prompt) => ({ id: prompt.id, body: prompt.body, answers: prompt.answerCount || 0, comments: prompt.commentCount || 0 }));
      let shown = prompts;
      if (q) {
        const needle = q.toLowerCase();
        const text = (prompt) => [
          prompt.body,
          ...(prompt.poll?.options || []),
          ...(prompt.answers || []).flatMap((answer) => [answer.body, answer.penName, ...(answer.comments || []).flatMap((comment) => [comment.body, comment.penName])]),
        ].join(" ").toLowerCase();
        shown = prompts.filter((prompt) => text(prompt).includes(needle));
      }
      return send(200, page("Discourse", classBoardPage({
        section: chosen, prompts: shown, account: who.account, sort, q, top,
        reports,
        notice: url.searchParams.get("notice") || "",
        error: url.searchParams.get("error") || "",
      }), { wide: true, noindex: true }));
    }

    if (url.pathname === "/discourse-create" && req.method === "POST") {
      if (!who || (who.account.role !== "teacher" && !isOperator(who.account))) return send(403, page("Not yours", notice("That screen is the steward's.")));
      const form = await body(req);
      const sections = isOperator(who.account)
        ? await store.restAll("/sections?select=id,name&limit=1000").catch(() => [])
        : await store.sectionsFor(who.account.id);
      const sectionId = String(form.section || "");
      if (!sections.some((section) => section.id === sectionId)) return send(400, page("Discourse", notice("Choose one of your classes.")));
      const result = form.kind === "poll"
        ? await createBoardPoll(who.account, { sectionId, question: form.question, options: String(form.options || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean) })
        : await createPrompt({ sectionId, question: form.question, teacherId: who.account.id });
      if (!result.ok) return send(400, page("Discourse", notice(result.error)));
      return send(303, "", { Location: `/discourse?section=${encodeURIComponent(sectionId)}` });
    }

    if ((url.pathname === "/discourse-open" || url.pathname === "/discourse/open") && req.method === "GET") {
      if (!who) return send(303, "", { Location: "/login" });
      const prompt = await promptById(String(url.searchParams.get("id") || ""));
      if (!prompt) return send(404, page("No such question", notice("That board post does not exist.")));
      const sectionId = String(prompt.unit || "").split("::")[1] || "";
      const isSteward = who.account.role === "teacher" || isOperator(who.account);
      const sections = isOperator(who.account)
        ? await store.restAll("/sections?select=id,name&limit=1000").catch(() => [])
        : isSteward
          ? await store.sectionsFor(who.account.id)
          : await store.sectionsForPupil(who.account.id).catch(() => []);
      const section = sections.find((row) => row.id === sectionId);
      if (!isOperator(who.account) && !section) return send(404, page("No such question", notice("That board is not in one of your classes.")));
      const thread = await boardThread(prompt.id, who.account);
      if (!thread) return send(404, page("No such question", notice("That board post is not available.")));
      return send(200, page("Discourse", boardThreadPage({
        section: section || { id: sectionId, name: "Class board" },
        prompt: thread, account: who.account,
        notice: url.searchParams.get("notice") || "",
        error: url.searchParams.get("error") || "",
      }), { wide: true, noindex: true }));
    }

    if (url.pathname === "/board-answer" && req.method === "POST") {
      if (!who) return send(303, "", { Location: "login" });
      const form = await body(req);
      const promptId = String(form.prompt || "");
      const result = await saveBoardAnswer(who.account, { promptId, body: form.body, pasteMeta: parsePasteOrigin(form) });
      return send(303, "", { Location: `/discourse/open?id=${encodeURIComponent(promptId)}${result.ok ? "&notice=" + encodeURIComponent("Answer posted to the class board.") : "&error=" + encodeURIComponent(result.error || "Could not post that answer.")}` });
    }

    if (url.pathname === "/board-comment" && req.method === "POST") {
      if (!who) return send(303, "", { Location: "login" });
      const form = await body(req);
      const result = await saveBoardComment(who.account, { answerId: String(form.answer || ""), body: form.body, pasteMeta: parsePasteOrigin(form) });
      const promptId = result.promptId || "";
      return send(303, "", { Location: promptId
        ? `/discourse/open?id=${encodeURIComponent(promptId)}${result.ok ? "&notice=" + encodeURIComponent("Reply posted.") : "&error=" + encodeURIComponent(result.error || "Could not post that reply.")}`
        : "/discourse" });
    }

    if (url.pathname === "/board-vote" && req.method === "POST") {
      if (!who) return send(303, "", { Location: "login" });
      const form = await body(req);
      const result = await voteOnBoard(who.account, { targetId: String(form.id || ""), value: Number(form.value || 1) });
      return send(303, "", { Location: `/discourse${result.sectionId ? `?section=${encodeURIComponent(result.sectionId)}` : ""}${result.ok ? "&notice=" + encodeURIComponent("Upvoted.") : "&error=" + encodeURIComponent(result.error || "Could not vote.")}` });
    }

    if (url.pathname === "/board-report" && req.method === "POST") {
      if (!who) return send(303, "", { Location: "login" });
      const form = await body(req);
      const result = await reportBoardItem(who.account, { targetId: String(form.id || ""), reason: form.reason });
      const where = result.sectionId ? `/discourse?section=${encodeURIComponent(result.sectionId)}` : "/discourse";
      return send(303, "", { Location: `${where}${result.ok ? "&notice=" + encodeURIComponent("Report sent to your steward.") : "&error=" + encodeURIComponent(result.error || "Could not send that report.")}` });
    }

    if (url.pathname === "/board-remove" && req.method === "POST") {
      if (!who) return send(303, "", { Location: "login" });
      const form = await body(req);
      const result = await removeBoardItem(who.account, { targetId: String(form.id || "") });
      const where = result.sectionId ? `/discourse?section=${encodeURIComponent(result.sectionId)}` : "/discourse";
      return send(303, "", { Location: `${where}${result.ok ? "&notice=" + encodeURIComponent("Removed from the class board.") : "&error=" + encodeURIComponent(result.error || "Could not remove that post.")}` });
    }

    if (url.pathname === "/board-lock" && req.method === "POST") {
      if (!who) return send(303, "", { Location: "login" });
      const form = await body(req);
      const result = await setBoardLock(who.account, { promptId: String(form.id || ""), locked: String(form.locked) === "true" });
      const sectionId = result.sectionId || "";
      return send(303, "", { Location: sectionId
        ? `/discourse?section=${encodeURIComponent(sectionId)}${result.ok ? "&notice=" + encodeURIComponent(result.locked ? "Thread locked." : "Thread unlocked.") : "&error=" + encodeURIComponent(result.error || "Could not change the lock.")}`
        : "/discourse" });
    }

    if (url.pathname === "/board-pin" && req.method === "POST") {
      if (!who) return send(303, "", { Location: "login" });
      const form = await body(req);
      const result = await setBoardPin(who.account, { promptId: String(form.id || ""), pinned: String(form.pinned) === "true" });
      const sectionId = result.sectionId || "";
      return send(303, "", { Location: sectionId
        ? `/discourse?section=${encodeURIComponent(sectionId)}${result.ok ? "&notice=" + encodeURIComponent(result.pinned ? "Pinned to the top." : "Unpinned.") : "&error=" + encodeURIComponent(result.error || "Could not change the pin.")}`
        : "/discourse" });
    }

    if (url.pathname === "/board-endorse" && req.method === "POST") {
      if (!who) return send(303, "", { Location: "login" });
      const form = await body(req);
      const result = await setBoardEndorse(who.account, { answerId: String(form.id || ""), endorsed: String(form.endorsed) === "true" });
      const promptId = result.promptId || "";
      return send(303, "", { Location: promptId
        ? `/discourse/open?id=${encodeURIComponent(promptId)}${result.ok ? "&notice=" + encodeURIComponent(result.endorsed ? "Answer endorsed." : "Endorsement removed.") : "&error=" + encodeURIComponent(result.error || "Could not change the endorsement.")}`
        : (result.sectionId ? `/discourse?section=${encodeURIComponent(result.sectionId)}&error=${encodeURIComponent(result.error || "Could not change the endorsement.")}` : "/discourse") });
    }

    if (url.pathname === "/board-poll-vote" && req.method === "POST") {
      if (!who) return send(303, "", { Location: "login" });
      const form = await body(req);
      const result = await voteOnBoardPoll(who.account, { promptId: String(form.prompt || ""), option: String(form.option || "") });
      const promptId = result.promptId || String(form.prompt || "");
      return send(303, "", { Location: promptId
        ? `/discourse/open?id=${encodeURIComponent(promptId)}${result.ok ? "&notice=" + encodeURIComponent("Vote counted.") : "&error=" + encodeURIComponent(result.error || "Could not count that vote.")}`
        : "/discourse" });
    }

    if (url.pathname === "/discourse-save" && req.method === "POST") {
      return send(303, "", { Location: "/discourse" });
    }

    if (url.pathname === "/pseudonym" && req.method === "POST") {
      if (!who || who.account.role !== "pupil") return send(303, "", { Location: "/login" });
      const form = await body(req);
      const raw = String(form.penName || "").replace(/\s+/g, " ").trim().slice(0, 24);
      const reserved = new Set(["teacher", "steward", "jollimo", "admin", "moderator", "operator"]);
      if (raw.length < 2) return send(303, "", { Location: "/profile?error=" + encodeURIComponent("A pen name needs at least two characters.") });
      if (!/^[\p{L}\p{N}][\p{L}\p{N}'’ .-]*$/u.test(raw)) {
        return send(303, "", { Location: "/profile?error=" + encodeURIComponent("Use letters, numbers, spaces, apostrophes, dots or hyphens.") });
      }
      if (reserved.has(raw.toLowerCase())) {
        return send(303, "", { Location: "/profile?error=" + encodeURIComponent("That name is reserved. Choose another.") });
      }
      const sections = await store.sectionsForPupil(who.account.id);
      const peers = sections.length ? await store.accountsInSections(sections.map((section) => section.id)) : [];
      const clash = peers.some((person) => person.id !== who.account.id && String(person.pen_name || "").trim().toLowerCase() === raw.toLowerCase());
      if (clash) return send(303, "", { Location: "/profile?error=" + encodeURIComponent("Someone in your group already uses that pen name.") });
      const global = await store.restCall(`/accounts?pen_name=ilike.${encodeURIComponent(raw)}&select=id&limit=2`).catch(() => []);
      if ((global || []).some((person) => person.id !== who.account.id)) {
        return send(303, "", { Location: "/profile?error=" + encodeURIComponent("That pen name is already taken.") });
      }
      await store.restCall(`/accounts?id=eq.${encodeURIComponent(who.account.id)}`, { method: "PATCH", body: { pen_name: raw } });
      who.account.pen_name = raw;
      for (const section of sections) store.invalidateSectionMembers?.(section.id);
      await logEvent({ kind: "pseudonym", accountId: who.account.id, meta: { penName: raw } });
      invalidateFieldCache();
      return send(303, "", { Location: "/profile?notice=" + encodeURIComponent("Your pseudonym is now " + raw + ".") });
    }

    if (url.pathname === "/wrapped" && req.method === "GET") {
      if (!who) return send(303, "", { Location: "/login" });
      if (who.account.role === "teacher") return send(303, "", { Location: "/console" });
      const currentMonth = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit" }).format(new Date());
      const requested = monthParts(url.searchParams.get("month") || currentMonth);
      const monthKey = requested && requested.key <= currentMonth ? requested.key : currentMonth;
      return send(303, "", { Location: `/home?month=${encodeURIComponent(monthKey)}#month` });
    }

    if (url.pathname === "/root" && req.method === "GET") {
      if (!who) return send(303, "", { Location: "/shelf" });
      return send(303, "", { Location: who.account.role === "teacher" ? "/console" : "/home" });
    }

    if (url.pathname === "/intertext" && req.method === "GET") {
      if (!who) return send(303, "", { Location: "login" });
      const id = String(url.searchParams.get("id") || "").trim();
      if (id) {
        const link = await store.intertextLinkById(id);
        if (!link) return send(404, page("Link not found", notice("That link is not available.")));
        const accounts = await store.restCall(`/accounts?id=eq.${encodeURIComponent(link.account_id)}&select=pen_name&limit=1`).catch(() => []);
        const source = CATALOGUE.find((entry) => entry.slug === link.source_book);
        const target = CATALOGUE.find((entry) => entry.slug === link.target_book);
        const readerHref = (entry, unit) => {
          const title = String(unit || "").split("::")[2] || "";
          const index = entry ? entry.units.findIndex((item) => item.title === title) : -1;
          return index === -1 ? `/book/${encodeURIComponent(entry?.slug || "")}/1/` : `/book/${encodeURIComponent(entry.slug)}/${index + 1}/`;
        };
        return send(200, page("A reading link", intertextDetailView({
          link,
          sourceTitle: source?.title || link.source_book,
          targetTitle: target?.title || link.target_book,
          sourceAuthor: source?.author || "",
          targetAuthor: target?.author || "",
          penName: accounts[0]?.pen_name || "a reader",
          sourceHref: readerHref(source, link.source_unit),
          targetHref: readerHref(target, link.target_unit),
        }), { wide: true, noindex: true }));
      }
      return send(200, page("Link two passages", intertextPickerView({ catalogue: CATALOGUE }), { wide: true, noindex: true }));
    }

    if (url.pathname === "/intertext-links" && req.method === "GET") {
      const book = String(url.searchParams.get("book") || "");
      const unit = String(url.searchParams.get("unit") || "");
      if (!book || !unit) return json(400, { ok: false });
      return json(200, { ok: true, links: await intertextLinksPayload(book, unit) });
    }

    if (url.pathname === "/intertext-create" && req.method === "POST") {
      if (!who) return json(401, { ok: false, error: "Sign in to make a link." });
      const form = await body(req);
      let source;
      let target;
      try {
        source = JSON.parse(String(form.source || "{}"));
        target = JSON.parse(String(form.target || "{}"));
      } catch {
        return json(400, { ok: false, error: "The passages could not be read." });
      }
      const relation = String(form.relation || "");
      const evidence = String(form.evidence || "").trim();
      const relations = ["echo", "source", "answer", "translation", "adaptation"];
      if (!relations.includes(relation)) return json(400, { ok: false, error: "Choose a relation." });
      if (evidence.length < 20) return json(400, { ok: false, error: "Name the evidence — at least a sentence." });
      const sourceBook = String(source.book || "").trim();
      const targetBook = String(target.book || "").trim();
      const sourceUnit = String(source.unit || "").trim();
      const targetUnit = String(target.unit || "").trim();
      if (!CATALOGUE.some((entry) => entry.slug === sourceBook) || !CATALOGUE.some((entry) => entry.slug === targetBook)) {
        return json(400, { ok: false, error: "Choose a text from the shelf." });
      }
      if (sourceBook === targetBook && sourceUnit === targetUnit) return json(400, { ok: false, error: "A link needs two different passages." });
      const sourceFrom = Number(source.from);
      const sourceTo = Number(source.to);
      const targetFrom = Number(target.from);
      const targetTo = Number(target.to);
      if (!Number.isInteger(sourceFrom) || !Number.isInteger(targetFrom) || sourceTo < sourceFrom || targetTo < targetFrom) {
        return json(400, { ok: false, error: "Select both passages again." });
      }
      const sourceQuote = String(source.quote || "").trim().slice(0, 600);
      const targetQuote = String(target.quote || "").trim().slice(0, 600);
      if (!sourceQuote || !targetQuote) return json(400, { ok: false, error: "Both passages need a quotation." });
      const safety = await screenVisibleText({
        accountId: who.account.id,
        text: `${evidence}\n${sourceQuote}\n${targetQuote}`,
        unit: sourceUnit,
      });
      if (!safety.ok) return json(safety.status || 400, { ok: false, error: safety.error });
      try {
        const link = await store.createIntertextLink({
          id: randomUUID(),
          account_id: who.account.id,
          source_book: sourceBook,
          source_unit: sourceUnit,
          source_from: sourceFrom,
          source_to: sourceTo,
          source_quote: sourceQuote,
          target_book: targetBook,
          target_unit: targetUnit,
          target_from: targetFrom,
          target_to: targetTo,
          target_quote: targetQuote,
          relation,
          evidence: evidence.slice(0, 1000),
          status: "listed",
        });
        return json(200, { ok: true, id: link.id });
      } catch (error) {
        return json(409, { ok: false, error: "That link already exists, or the passages could not be saved." });
      }
    }

    if (url.pathname === "/atlas" && req.method === "GET") {
      const selectedBox = boxBySlug(String(url.searchParams.get("box") || ""));
      if (selectedBox) return send(303, "", { Location: `/atlas-system?box=${encodeURIComponent(selectedBox.slug)}` });
      const { reading, requirements } = who ? await atlasReading(who.account.id) : { reading: [], requirements: [] };
      return send(200, atlasGalaxyView({ boxes: galaxyFor(reading, requirements), guest: !who }));
    }

    if (url.pathname === "/atlas-system" && req.method === "GET") {
      const box = boxBySlug(String(url.searchParams.get("box") || "england"));
      if (!box) return send(404, page("No such system", notice("That system is not in the Atlas.")));
      const { reading, requirements } = who ? await atlasReading(who.account.id) : { reading: [], requirements: [] };
      const system = systemFor(box, reading, requirements);
      return send(200, atlasSystemView({ box, authors: system.authors, light: system.light, guest: !who }), { noindex: true });
    }

    if (url.pathname === "/atlas-england" && req.method === "GET") {
      return send(303, "", { Location: "/atlas-system?box=england" });
    }

    if (url.pathname === "/atlas-gateway" && req.method === "GET") {
      return send(303, "", { Location: "/atlas-system?box=england" });
    }

    if (url.pathname === "/atlas-clear") {
      return send(303, "", { Location: "/atlas-system?box=england" });
    }

    const printMatch = url.pathname.match(/^\/print\/([a-z0-9-]+)\/(\d+)\/?$/);
    const printBook = printMatch?.[1] || url.searchParams.get("book");
    const printUnit = printMatch?.[2] || url.searchParams.get("unit");
    if ((printMatch || url.pathname === "/print-edition") && req.method === "GET") {
      if (!who) return send(303, "", { Location: "/login" });
      if (!/^[a-z0-9-]+$/.test(String(printBook || "")) || !/^(?:\d+|all)$/i.test(String(printUnit || ""))) return send(404, "Not found");
      const book = CATALOGUE_BY_SLUG.get(String(printBook));
      if (!book) return send(404, "Not found");
      const proto = String(req.headers["x-forwarded-proto"] || "http").split(",")[0].trim();
      const host = String(req.headers.host || "jollimo.com");
      if (String(printUnit).toLowerCase() === "all") {
        const entries = [];
        for (let start = 0; start < book.units.length; start += 8) {
          const batch = book.units.slice(start, start + 8);
          const loaded = await Promise.all(batch.map(async (unit) => {
            try {
              const response = await fetch(`${proto}://${host}/book/${encodeURIComponent(book.slug)}/${encodeURIComponent(unit.index)}/`, { headers: { accept: "text/html" }, signal: AbortSignal.timeout(9000) });
              if (!response.ok) return null;
              const content = readerContent(await response.text());
              return content ? { unit, content, href: `/book/${book.slug}/${unit.index}/` } : null;
            } catch {
              return null;
            }
          }));
          for (const entry of loaded) if (entry) entries.push(entry);
        }
        if (!entries.length) return send(502, "The print edition could not load this book.");
        return send(200, printBookView({ book, entries, href: `/book/${book.slug}/` }), { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" });
      }
      const unit = book.units.find((item) => String(item.index) === String(Number(printUnit)));
      if (!unit) return send(404, "Not found");
      let reader;
      try {
        reader = await fetch(`${proto}://${host}/book/${encodeURIComponent(book.slug)}/${encodeURIComponent(unit.index)}/`, { headers: { accept: "text/html" }, signal: AbortSignal.timeout(9000) });
      } catch (error) {
        return send(502, "The print edition could not reach the reading room.");
      }
      if (!reader.ok) return send(502, "The print edition could not load this text.");
      const content = readerContent(await reader.text());
      if (!content) return send(502, "This text has no printable body.");
      return send(200, printView({ book, unit, content, href: `/book/${book.slug}/${unit.index}/` }), { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" });
    }

    if (url.pathname === "/home" && req.method === "GET") {
      if (!who) return send(303, "", { Location: "login" });
      if (who.account.role === "teacher") return send(303, "", { Location: "console" });
      const currentMonth = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit" }).format(new Date());
      const requestedMonth = monthParts(url.searchParams.get("month") || currentMonth);
      const monthKey = requestedMonth && requestedMonth.key <= currentMonth ? requestedMonth.key : currentMonth;
      const [profile, assignments, standing, wrapped] = await Promise.all([
        profileOf(who.account.id),
        pupilAssignments(who.account.id),
        standingForIds([who.account.id]),
        wrappedFor(who.account.id, monthKey),
      ]);
      const week = standing[0] || {};
      const picks = ["frankenstein", "dorian-gray", "midsummer"].map((slug) => CATALOGUE_BY_SLUG.get(slug)).filter(Boolean);
      return send(200, page("Your reading", homeView({
        profile,
        assignments,
        week,
        life: week.lifetime || {},
        penName: who.account.pen_name || "",
        monthHtml: wrappedView({
          stats: wrapped,
          prevMonth: shiftMonth(monthKey, -1),
          nextMonth: shiftMonth(monthKey, 1) <= currentMonth ? shiftMonth(monthKey, 1) : "",
          embedded: true,
          show3d: false,
        }),
        monthLabel: wrapped.monthLabel,
        monthOpen: Boolean(url.searchParams.get("month")),
        picks,
      }), { wide: true }));
    }

    if (url.pathname === "/profile") {
      if (!who) return send(303, "", { Location: "login" });
      if (who.account.role === "teacher") return send(303, "", { Location: "console" });
        const profile = await profileOf(who.account.id);
        const ownStanding = (await standingForIds([who.account.id]))[0];
        const standingCard = ownStanding ? profileStandingCard(ownStanding, ownStanding.lifetime) : "";
          const picks = profile.books.length === 0 ? `
          <section class="card">
            <p>You have not started a book yet. Pick one and read a few blocks. This page fills in as you go.</p>
            <ul class="book-picks">
              <li><a href="/book/frankenstein/1/">Frankenstein; or, The Modern Prometheus</a> <span class="small">Mary Shelley</span></li>
              <li><a href="/book/dracula/1/">Dracula</a> <span class="small">Bram Stoker</span></li>
              <li><a href="/book/jekyll/1/">The Strange Case of Dr Jekyll and Mr Hyde</a> <span class="small">R. L. Stevenson</span></li>
              <li><a href="/book/dorian-gray/1/">The Picture of Dorian Gray</a> <span class="small">Oscar Wilde</span></li>
              <li><a href="/book/gatsby/1/">The Great Gatsby</a> <span class="small">F. Scott Fitzgerald</span></li>
              <li><a href="/book/midsummer/1/">A Midsummer Night's Dream</a> <span class="small">William Shakespeare</span></li>
              <li><a href="/book/hamlet/1/">Hamlet</a> <span class="small">William Shakespeare</span></li>
              <li><a href="/book/ozymandias/1/">Ozymandias</a> <span class="small">Percy Bysshe Shelley</span></li>
              <li><a href="/book/certain-slant-of-light/1/">There's a certain Slant of light</a> <span class="small">Emily Dickinson</span></li>
            </ul>
            <p class="small"><a href="/shelf">or see every book on the shelf</a></p>
          </section>` : "";
        const assignments = await pupilAssignments(who.account.id);
        const readerHandouts = await handoutsForReader(who.account.id);
        const messageCard = `<section class="card"><h2 class="k">private messages</h2><p class="small">A private line to your club lead. Messages are screened for safety; the operator can read them.</p><p><a class="pill" href="/messages">Open messages</a></p></section>`;
        const discourseCard = `<section class="card"><h2 class="k">class room</h2><p class="small">One room for your class. Ask a question, share a thought, quote any passage, or start a poll under your pen name. Nothing is graded, and the room is never indexed by search engines.</p><p><a class="pill" href="/class-room">Open class room</a></p></section>`;
        const handoutCard = readerHandouts.length
          ? `<section class="card"><h2 class="k">readings from your club lead</h2><ul class="club-shelf">${readerHandouts.map((row) => `<li><a href="/handout?id=${esc(row.id)}">${esc(row.title)}</a> <span class="small">${esc(row.source || "")} · ${row.words} words</span></li>`).join("")}</ul></section>`
          : "";
        const profileMessage = url.searchParams.get("notice")
          ? notice(String(url.searchParams.get("notice")).slice(0, 200))
          : url.searchParams.get("error")
            ? notice(String(url.searchParams.get("error")).slice(0, 200), "warn")
            : "";
        const profileMain = profileView(profile.books, openCode(who.account.code_sealed) || "", profile.notes, who.account.pen_name || "", profileMessage);
        const wrappedMonthLabel = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Shanghai", month: "long", year: "numeric" }).format(new Date());
        const wrappedCard = `<section class="card"><h2 class="k">reading wrapped</h2><p class="small">Your month in minutes, books, margins and claims. Private to you.</p><p><a class="pill" href="/wrapped">Open your ${wrappedMonthLabel} reading wrapped</a></p></section>`;
        const profileSide = `${standingCard}${wrappedCard}${discourseCard}${assignmentsView(assignments)}${picks}${messageCard}${handoutCard}`;
        return send(200, page("Your reading", `<div class="profile-page"><div class="profile-tools" aria-label="Profile controls"><a class="pill" href="/reader?id=${encodeURIComponent(who.account.id)}">public profile view</a></div><div class="profile-main">${profileMain}</div><aside class="profile-side" aria-label="Your reading circle">${profileSide}</aside></div>`, { wide: true }));
    }

    if (url.pathname === "/beat" && req.method === "POST") {
      if (!who || who.account.role !== "pupil") return json(401, { ok: false });
      const form = await body(req);
      // Old cached tabs are visible-only timers. Never credit or log them.
      if (String(form.beat_v2 || "") !== "1") {
        return json(200, { ok: true, credited: 0, reason: "upgrade", required: "2" });
      }
      if (rateExceeded(`beat:${who.account.id}`, 30, 60 * 1000)) {
        return json(429, { ok: true, credited: 0, reason: "rate-limit" });
      }
      return withReadingBeatLock(who.account.id, async () => {
      const beatId = String(form.beat_id || "").trim();
      // A retry (or a retry that escaped the client) must not advance the row
      // twice. This lookup is serialized per process for live+offline beats.
      if (/^[A-Za-z0-9_-]{8,80}$/.test(beatId)) {
        try {
          const prior = await store.restCall(`/events?account_id=eq.${encodeURIComponent(who.account.id)}&kind=eq.beat&meta->>beatId=eq.${encodeURIComponent(beatId)}&select=id&limit=1`);
          if (prior.length) return json(200, { ok: true, credited: 0, duplicate: true, reason: "duplicate" });
        } catch {}
      }
      const book = String(form.book || "");
      const unitTitle = String(form.unit || "");
      const chapter = String(form.chapter || "");
      // A prefixed key must resolve to a real catalogue unit. A novel-pack
      // title may never be re-parented under an arbitrary book (which would
      // let it count toward that book's completion).
      let unit = unitTitle;
      let catalogue = null;
      if (book) {
        const candidate = chapter ? `${book}::${chapter}::${unitTitle}` : `${book}::${unitTitle}`;
        catalogue = catalogueUnit(candidate);
        if (!catalogue) return json(400, { ok: false, error: "That reading unit is not recognised." });
        unit = candidate;
      }
      // Store one canonical key per catalogue unit so the composite alias can
      // never accumulate a second copy of the same reading time.
      if (catalogue) unit = `${catalogue.book}::${catalogue.chapter}`;
      const leaf = Number(form.leaf || 0);
      if (!Number.isInteger(leaf) || leaf < 0) return json(400, { ok: false, error: "That reading unit is not recognised." });

      // Requirements come from the catalogue (one leaf per current-reader unit)
      // or from the trusted server-side novel pack for legacy multi-leaf pages.
      // A browser can no longer create or overwrite a global requirement.
      if (catalogue && leaf !== 0) return json(400, { ok: false, error: "That reading unit is not recognised." });
      const data = catalogue ? null : leavesOf(unit);
      const needHere = catalogue ? catalogue.need : data?.need?.[leaf];
      if (!Number.isFinite(needHere) || needHere <= 0) return json(400, { ok: false, error: "That reading unit is not recognised." });
      const now = new Date();
      const row = await store.readingRow(who.account.id, unit, leaf);
      const last = row?.last_beat ? new Date(row.last_beat).getTime() : 0;
      const gap = last ? (now.getTime() - last) / 1000 : null;
      const plan = planEngagedBeat({
        beatVersion: form.beat_v2,
        activeMs: Number(form.active_ms),
        activityAgeMs: Number(form.activity_age_ms),
        beatId,
        previousSeconds: row?.seconds || 0,
        needSeconds: needHere,
        gapSeconds: gap,
      });
      if (!plan.allowed) return json(200, { ok: true, credited: 0, reason: plan.reason, seconds: round1(row?.seconds || 0) });

      // Determine completion BEFORE writing the new row. After the upsert the
      // snapshot already shows the crossing, so a "wasRead" check there never
      // fires. Paginate both reads: a few catalogue works have >500 units.
      const work = CATALOGUE.find((entry) => entry.slug === (catalogue?.book || book));
      let completionCheck = null;
      if (work) {
        const bookPattern = encodeURIComponent(`${work.slug}::%`);
        const [bookReading, bookRequirements] = await Promise.all([
          store.restAll(`/reading?account_id=eq.${encodeURIComponent(who.account.id)}&unit=like.${bookPattern}&select=unit,leaf,seconds,last_beat&order=account_id.asc,unit.asc,leaf.asc`).catch(() => []),
          store.restAll(`/leaf_requirements?unit=like.${bookPattern}&leaf=eq.0&select=unit,leaf,need&order=unit.asc,leaf.asc`).catch(() => []),
        ]);
        const nextRows = [
          ...bookReading.filter((row) => !(String(row.unit) === unit && Number(row.leaf) === leaf)),
          { unit, leaf, seconds: plan.seconds },
        ];
        const nowRead = readBookFor(work, nextRows, bookRequirements).read;
        const priorEvent = nowRead
          ? await store.restCall(`/events?kind=eq.work-read&account_id=eq.${encodeURIComponent(who.account.id)}&unit=eq.${encodeURIComponent(work.slug)}&select=id&limit=1`).catch(() => [])
          : [];
        completionCheck = { work, shouldLog: nowRead && !priorEvent.length };
      }
      await store.upsertReading({ accountId: who.account.id, unit, leaf, seconds: plan.seconds, lastBeat: now.toISOString() });
      if (book && plan.credited > 0) await store.addAttention({
        accountId: who.account.id,
        book,
        unit,
        seconds: Math.min(60, plan.credited),
      });
      // Only countable engagement reaches the raw log. At the leaf ceiling
      // there is no beat event at all, so event sums equal progress gained.
      if (plan.credited > 0) await logEvent({
        kind: "beat",
        accountId: who.account.id,
        unit,
        leaf,
        seconds: plan.credited,
        meta: { version: 2, beatId: plan.beatId, activeMs: round1(plan.activeMs), activityAgeMs: round1(plan.activityAgeMs) },
      });
      // Record the first moment this work reaches the read threshold. This is
      // strict rather than best-effort telemetry; if it fails, the next beat
      // sees no work-read event yet and retries.
      if (completionCheck?.shouldLog) {
        await store.restCall("/events", {
          method: "POST",
          body: { kind: "work-read", account_id: who.account.id, unit: completionCheck.work.slug, meta: { book: completionCheck.work.slug } },
          prefer: "return=minimal",
        }).catch((error) => console.error("work-read event:", error.message));
      }
      return json(200, {
        ok: true,
        credited: plan.credited,
        seconds: plan.seconds,
        need: needHere,
        reason: plan.reason || undefined,
        state: data ? await stateFor(who.account.id, unit) : null,
      });
      });
    }

    // Offline reading arrives later, with the time it happened. Keep it as a
    // separate capped engagement signal: never add it to verified reading rows.
    if (url.pathname === "/beat-offline" && req.method === "POST") {
      if (!who || who.account.role !== "pupil") return json(401, { ok: false });
      if (rateExceeded(`beat-offline:${who.account.id}`, 60, 60 * 1000)) {
        return json(429, { ok: false, error: "Wait a moment before syncing offline reading again." });
      }
      const form = await body(req);
      let entries;
      try {
        entries = JSON.parse(String(form.batch || "[]"));
      } catch {
        return json(400, { ok: false, error: "Could not read the offline reading batch." });
      }
      if (!Array.isArray(entries)) return json(400, { ok: false, error: "Offline reading must be a batch." });

      return withReadingBeatLock(who.account.id, async () => {
        const since = new Date(Date.now() - OFFLINE_MAX_AGE_MS).toISOString();
        let existing;
        try {
          existing = await store.restAll(
            `/events?account_id=eq.${encodeURIComponent(who.account.id)}&kind=in.(beat,beat-offline)&at=gte.${encodeURIComponent(since)}&select=at,kind,seconds,meta&limit=5000`,
          );
        } catch {
          return json(503, { ok: false, error: "Offline reading could not be checked yet. It is still on this device." });
        }

        const plan = planOfflineBeats({ accountId: who.account.id, entries, existing, nowMs: Date.now() });
        if (plan.rows.length) {
          try {
            await store.restCall("/events", { method: "POST", body: plan.rows, prefer: "return=minimal" });
          } catch {
            return json(503, { ok: false, error: "Offline reading could not be saved yet. It is still on this device." });
          }
        }
        return json(200, { ok: true, results: plan.results, recorded: plan.rows.length });
      });
    }

    // ---------------------------------------------------------------- social
    const mySectionIds = async () => {
      if (!who) return [];
      const sections = who.account.role === "teacher" ? await store.sectionsFor(who.account.id) : await store.sectionsForPupil?.(who.account.id) ?? [];
      return sections.map((section) => section.id);
    };
    const viewerCanAccessNote = async (note) => {
      if (!who || !note) return false;
      if (isOperator(who.account)) return true;
      const mine = await mySectionIds();
      const author = await store.findAccountById(note.account_id).catch(() => null);
      if (!author) return false;
      const theirs = author.role === "teacher"
        ? await store.sectionsFor(author.id).catch(() => [])
        : await store.sectionsForPupil(author.id).catch(() => []);
      return theirs.some((section) => mine.includes(section.id));
    };
    const noteForAccess = async (noteId) => {
      if (!/^[0-9a-f-]{36}$/i.test(String(noteId || ""))) return null;
      const rows = await store.restCall(
        `/notes?id=eq.${encodeURIComponent(noteId)}&deleted_at=is.null&select=id,account_id,shared,unit&limit=1`,
      ).catch(() => []);
      return rows[0] || null;
    };
    const sharedNoteForViewer = async (noteId) => {
      const note = await noteForAccess(noteId);
      return note && note.shared && (await viewerCanAccessNote(note)) ? note : null;
    };

    const mentionsIn = (text, names) => {
      const source = String(text || "");
      const found = [];
      for (const name of names) {
        const token = "@" + name;
        let at = source.indexOf(token);
        while (at !== -1) {
          const before = at === 0 || /\s/.test(source[at - 1]);
          const after = at + token.length >= source.length || /[\s.,!?;:)\]]/.test(source[at + token.length]);
          if (before && after) { found.push(name); break; }
          at = source.indexOf(token, at + 1);
        }
      }
      return found;
    };

    const notifyMentions = async (text, targetUrl, preview) => {
      if (!who) return;
      const sectionIds = await mySectionIds();
      if (!sectionIds.length) return;
      const members = await store.accountsInSections(sectionIds);
      const names = members.map((member) => member.pen_name).filter(Boolean).sort((a, b) => b.length - a.length);
      for (const name of new Set(mentionsIn(text, names))) {
        const member = members.find((row) => row.pen_name === name);
        if (!member || member.id === who.account.id) continue;
        await notify({
          accountId: member.id,
          kind: "mention",
          sectionId: sectionIds[0],
          actorId: who.account.id,
          targetUrl,
          preview,
        }).catch(() => {});
      }
    };

    // ---------------------------------------------------------------- clubs
    const mySections = async () => {
      if (!who) return [];
      if (who.account.role === "teacher") return store.sectionsFor(who.account.id);
      return (await store.sectionsForPupil?.(who.account.id)) ?? [];
    };

    if ((url.pathname === "/club-board" || url.pathname === "/clubs/board") && (req.method === "GET" || req.method === "POST")) {
      if (!who) return send(303, "", { Location: "login" });
      const isTeacher = who.account.role === "teacher";
      if (req.method === "POST") {
        if (!isTeacher) return send(403, page("Board", notice("Only a steward can take a snapshot.")));
        try {
          await computeSnapshot();
          return send(303, "", { Location: "/club-board?notice=" + encodeURIComponent("Snapshot taken.") });
        } catch (error) {
          return send(303, "", { Location: "/club-board?error=" + encodeURIComponent("Could not take the snapshot: " + String(error.message).slice(0, 120)) });
        }
      }
      const board = await latestBoard();
      return send(200, page("Club board", boardPage(board, { isTeacher, error: url.searchParams.get("error") || "", notice: url.searchParams.get("notice") || "" })));
    }

    if (url.pathname === "/messages" && url.searchParams.get("notifications") === "1" && req.method === "GET") {
      if (!who) return json(200, { ok: true, unread: 0, items: [] });
      const [items, unread] = await Promise.all([notificationsFor(who.account.id), unreadNotifications(who.account.id)]);
      return json(200, { ok: true, unread, items });
    }

    if (url.pathname === "/messages" && url.searchParams.get("notifications") === "1" && req.method === "POST") {
      if (!who) return json(401, { ok: false });
      const form = await body(req);
      const ids = String(form.ids || "").split(",").filter(Boolean);
      await markNotificationsRead(who.account.id, ids);
      return json(200, { ok: true });
    }

    if (url.pathname === "/messages" && req.method === "GET") {
      if (!who) return send(303, "", { Location: "login" });
      const people = await peopleFor(who.account);
      if (!people.length) return send(200, page("Messages", messagesPage({ account: who.account, people: [], selected: null, messages: [] }), { wide: true }));

      const isTeacher = who.account.role === "teacher";
      const wanted = String(url.searchParams.get(isTeacher ? "reader" : "with") || "");
      const wantedSection = String(url.searchParams.get("section") || "");
      let selectedPerson = people.find((person) => person.accountId === wanted && (!wantedSection || person.sectionId === wantedSection))
        || people.find((person) => person.accountId === wanted)
        || (isTeacher ? null : people[0]);
      if (!selectedPerson) return send(200, page("Messages", messagesPage({ account: who.account, people, selected: null, messages: [] }), { wide: true }));
      const readerId = isTeacher ? selectedPerson.accountId : who.account.id;
      const stewardId = isTeacher ? who.account.id : selectedPerson.accountId;
      const sectionId = selectedPerson.sectionId;
      const fetchedMessages = await messagesIn(sectionId, readerId, stewardId);
      const messages = fetchedMessages.filter((message) => !message.held || message.sender_id === who.account.id || isTeacher || isOperator(who.account));
      const lastRows = await lastMessages(who.account);
      const latestByPerson = new Map();
      for (const row of lastRows.values()) {
        const key = isTeacher ? `${row.section_id}|${row.reader_id}` : `${row.section_id}|${row.steward_id}`;
        latestByPerson.set(key, row);
      }
      await markRead({ sectionId, readerId, stewardId, viewerId: who.account.id });
      return send(200, page("Messages", messagesPage({
        account: who.account, people, messages,
        selected: { person: selectedPerson, readerId, stewardId, sectionId, latestByPerson, unreadByPerson: new Map() },
        error: url.searchParams.get("error") || "", notice: url.searchParams.get("notice") || "",
      }), { wide: true }));
    }

    if (url.pathname === "/note-reply" && req.method === "POST") {
      if (!who || who.account.role !== "teacher") return send(403, page("Not yours", notice("That screen is the steward's.")));
      if (rateExceeded(`note-reply:${who.account.id}`, 30, 60 * 1000)) return send(429, page("Slow down", notice("Too many replies. Wait a minute and try again.")));
      const form = await body(req);
      const pasteMeta = parsePasteOrigin(form);
      const rows = await store.restCall(`/notes?id=eq.${encodeURIComponent(String(form.note || ""))}&select=id,account_id,unit,quote,body,from_word,to_word,parent_id,shared,held_at,deleted_at&limit=1`).catch(() => []);
      const note = rows[0];
      if (!note || note.deleted_at) return send(404, page("No such note", notice("That note no longer exists.")));
      if (!note.shared || note.held_at) return send(403, page("Not a public thread", notice("Only shared annotations can be replied to publicly.")));
      const sections = await mySections();
      let sectionId = "";
      for (const section of sections) {
        const member = await store.restCall(`/section_memberships?account_id=eq.${encodeURIComponent(note.account_id)}&section_id=eq.${encodeURIComponent(section.id)}&ended_at=is.null&select=account_id&limit=1`).catch(() => []);
        if (member.length) { sectionId = section.id; break; }
      }
      if (!sectionId) return send(404, page("No such reader", notice("That reader is not in your group.")));
      const body = String(form.body || "").trim().slice(0, 1000);
      if (!body) return send(400, page("Reply", notice("Write a reply first.")));
      const replyId = newId();
      await store.createNote({
        id: replyId,
        account_id: who.account.id,
        unit: note.unit,
        from_word: note.from_word,
        to_word: note.to_word,
        quote: note.quote || "",
        body,
        tag: "reply",
        shared: true,
        parent_id: note.parent_id || note.id,
        paste_meta: pasteMeta,
      });
      await logEvent({ kind: "note-reply", accountId: who.account.id, meta: { note: note.id, reader: note.account_id } });
      const [book, chapter] = String(note.unit || "").split("::");
      await notifyMentions(body, `/book/${encodeURIComponent(book)}/${encodeURIComponent(chapter || "1")}/`, "You were mentioned in a reply");
      invalidateFieldCache();
      return send(303, "", { Location: `/reader?id=${encodeURIComponent(note.account_id)}&notice=${encodeURIComponent("Reply posted publicly on the annotation.")}` });
    }

    if (url.pathname === "/note-comment" && req.method === "POST") {
      return send(303, "", { Location: "/console" });
    }

    if (url.pathname === "/message" && req.method === "POST") {
      if (!who) return send(303, "", { Location: "login" });
      if (rateExceeded(`message:${who.account.id}`, 20, 60 * 1000)) return send(429, page("Slow down", notice("Too many messages. Wait a minute and try again.")));
      const form = await body(req);
      const sectionId = String(form.section || "");
      let readerId = String(form.reader || "");
      let stewardId = String(form.steward || "");
      const isTeacher = who.account.role === "teacher";
      if (isTeacher) {
        stewardId = who.account.id;
        const sections = await mySections();
        if (!sections.some((section) => section.id === sectionId)) return send(403, page("Messages", notice("That group is not yours.")));
        const member = await store.restCall(`/section_memberships?account_id=eq.${encodeURIComponent(readerId)}&section_id=eq.${encodeURIComponent(sectionId)}&ended_at=is.null&select=account_id&limit=1`).catch(() => []);
        if (!member.length) return send(404, page("Messages", notice("That reader is not in this group.")));
      } else {
        readerId = who.account.id;
        const sections = await mySections();
        const section = sections.find((row) => row.id === sectionId);
        if (!section) return send(403, page("Messages", notice("That group is not yours.")));
        stewardId = section.teacher_id;
      }
      const result = await sendMessage({ from: who.account, sectionId, readerId, stewardId, body: form.body, pasteMeta: parsePasteOrigin(form) });
      if (result.ok && !result.held) {
        const recipient = isTeacher ? readerId : stewardId;
        await notify({
          accountId: recipient,
          kind: "message",
          sectionId,
          actorId: who.account.id,
          targetUrl: isTeacher
            ? `/messages?reader=${encodeURIComponent(readerId)}&section=${encodeURIComponent(sectionId)}`
            : `/messages?with=${encodeURIComponent(stewardId)}&section=${encodeURIComponent(sectionId)}`,
          preview: "New private message",
        });
      }
      const back = isTeacher
        ? `/messages?reader=${encodeURIComponent(readerId)}&section=${encodeURIComponent(sectionId)}`
        : `/messages?with=${encodeURIComponent(stewardId)}&section=${encodeURIComponent(sectionId)}`;
      const notice = result.ok ? (result.held ? "That message was stopped for review. It was not delivered to the other person." : "Sent privately.") : (result.error || "Could not send.");
      return send(303, "", { Location: back + (result.ok ? "&notice=" + encodeURIComponent(notice) : "&error=" + encodeURIComponent(notice)) });
    }

    if (url.pathname === "/operator-messages" && req.method === "GET") {
      if (!who || !isOperator(who.account)) return send(404, page("Not here", notice("That page does not exist.")));
      const all = await allThreads();
      const q = String(url.searchParams.get("q") || "").toLowerCase();
      const filter = String(url.searchParams.get("filter") || "");
      const threads = all.filter((thread) => {
        if (filter === "flagged" && !thread.urgent) return false;
        if (!q) return true;
        return thread.readerName.toLowerCase().includes(q)
          || thread.stewardName.toLowerCase().includes(q)
          || thread.messages.some((message) => String(message.body || "").toLowerCase().includes(q));
      });
      const wanted = String(url.searchParams.get("thread") || "");
      const selected = threads.find((thread) => `${thread.sectionId}|${thread.readerId}|${thread.stewardId}` === wanted) || threads[0] || null;
      return send(200, page("Private messages", operatorMessagesPage({ threads, selected, q, filter, total: all.length, error: url.searchParams.get("error") || "", notice: url.searchParams.get("notice") || "" }), { wide: true }));
    }

    if (url.pathname === "/handouts") {
      if (!who || who.account.role !== "teacher") return send(403, page("Not yours", notice("That screen is the steward's.")));
      const requested = String(url.searchParams.get("section") || "");
      const query = requested ? `?section=${encodeURIComponent(requested)}&view=reading#set-reading` : "?view=reading#set-reading";
      return send(303, "", { Location: `/console${query}` });
    }

    if (url.pathname === "/handout-delete" && req.method === "POST") {
      if (!who || who.account.role !== "teacher") return send(403, page("Not yours", notice("That screen is the steward's.")));
      const form = await body(req);
      const ids = await mySectionIds();
      const handout = await handoutById(String(form.id || ""));
      if (!handout || !ids.includes(handout.section_id)) return send(404, page("No such handout", notice("That handout is not yours.")));
      await archiveHandout(handout.id, handout.section_id);
      await logEvent({ kind: "handout-archive", accountId: who.account.id, meta: { handout: handout.id } });
      return send(303, "", { Location: "/handouts?notice=" + encodeURIComponent("Handout archived.") });
    }

    const canSeeHandout = async (handout) => {
      if (!handout) return false;
      if (isOperator(who.account)) return true;
      if (who.account.role === "teacher") return (await mySectionIds()).includes(handout.section_id);
      const member = await store.restCall(`/section_memberships?account_id=eq.${encodeURIComponent(who.account.id)}&section_id=eq.${encodeURIComponent(handout.section_id)}&ended_at=is.null&select=account_id&limit=1`).catch(() => []);
  if (!member.length) return false;
  if (!handout.club_id) return true;
  // A club reading is visible to members only after the host accepts it.
  if (!handout.accepted_at) return false;
  const inClub = await store.restCall(`/club_members?club_id=eq.${encodeURIComponent(handout.club_id)}&account_id=eq.${encodeURIComponent(who.account.id)}&select=club_id&limit=1`).catch(() => []);
      return inClub.length > 0;
    };

    if (url.pathname === "/handout-note" && req.method === "POST") {
      if (!who) return send(303, "", { Location: "/login" });
      const form = await body(req);
      const pasteMeta = parsePasteOrigin(form);
      const handout = await handoutById(String(form.id || ""));
      if (!handout || !(await canSeeHandout(handout))) return send(404, page("No such handout", notice("That handout is not yours to read.")));
      const text = String(form.body || "").trim().slice(0, 400);
      if (!text) return send(303, "", { Location: `/handout?id=${encodeURIComponent(handout.id)}&error=` + encodeURIComponent("Say what you notice.") });
      const rawIndex = Number(form.paragraph);
      const paragraphCount = paragraphs(handout.body).length;
      if (!Number.isInteger(rawIndex) || rawIndex < 0 || rawIndex >= paragraphCount) {
        return send(303, "", { Location: `/handout?id=${encodeURIComponent(handout.id)}&error=` + encodeURIComponent("Choose a paragraph first.") });
      }
      const index = rawIndex;
      const safety = await screenVisibleText({ accountId: who.account.id, text, unit: `handout::${handout.id}::p${index}` });
      if (!safety.ok) {
        return send(303, "", { Location: `/handout?id=${encodeURIComponent(handout.id)}&error=` + encodeURIComponent(safety.error) });
      }
      await store.createNote({
        id: newId(), account_id: who.account.id,
        unit: `handout::${handout.id}::p${index}`,
        from_word: index, to_word: index,
        quote: "", body: text,
        tag: "observation", shared: true, paste_meta: pasteMeta,
      });
      await logEvent({ kind: "handout-note", accountId: who.account.id, unit: `handout::${handout.id}`, meta: { paragraph: index } });
      return send(303, "", { Location: `/handout?id=${encodeURIComponent(handout.id)}#p${index}` });
    }

    if (url.pathname === "/handout-accept" && req.method === "POST") {
      if (!who) return send(303, "", { Location: "/login" });
      const form = await body(req);
      const result = await acceptHandout(String(form.id || ""), String(form.club || ""), who.account.id);
      const location = result.ok
        ? "/club?id=" + encodeURIComponent(form.club) + "&notice=" + encodeURIComponent("Reading accepted into the club shelf.")
        : "/club?id=" + encodeURIComponent(form.club) + "&error=" + encodeURIComponent(result.error || "Could not accept.");
      return send(303, "", { Location: location });
    }

    if (url.pathname === "/handout" && req.method === "GET") {
      if (!who) return send(303, "", { Location: "/login" });
      const handout = await handoutById(String(url.searchParams.get("id") || ""));
      if (!handout || !(await canSeeHandout(handout))) return send(404, page("No such handout", notice("That handout is not yours to read.")));
      const sectionRows = await store.restCall(`/sections?id=eq.${encodeURIComponent(handout.section_id)}&select=id,name&limit=1`).catch(() => []);
      const section = sectionRows[0] || null;
      const clubRows = handout.club_id ? await store.restCall(`/clubs?id=eq.${encodeURIComponent(handout.club_id)}&select=id,name&limit=1`).catch(() => []) : [];
      const club = clubRows[0] || null;
      const isSteward = who.account.role === "teacher" || isOperator(who.account);
      const raw = await store.restCall(`/notes?unit=like.${encodeURIComponent(`handout::${handout.id}::%`)}&deleted_at=is.null&select=account_id,unit,body,quote,tag,shared,created_at,paste_meta&order=created_at&limit=500`).catch(() => []);
      const visible = raw.filter((note) => isSteward || note.shared || note.account_id === who.account.id);
      const authors = new Map();
      for (const note of visible) {
        if (!authors.has(note.account_id)) {
          const account = await store.findAccountById(note.account_id).catch(() => null);
          authors.set(note.account_id, account?.pen_name || "a reader");
        }
      }
      const notes = visible.map((note) => ({
        ...note,
        paragraph: Number(String(note.unit).split("::p").pop()) || 0,
        own: note.account_id === who.account.id,
        author: authors.get(note.account_id) || "a reader",
        pasteCue: isSteward ? pasteCue(note.paste_meta) : null,
      }));
      const parts = paragraphs(handout.body);
      return send(200, page(`Handout · ${handout.title}`, handoutPage({
        handout, section, club, paragraphs: parts, notes,
        isSteward, accepted: Boolean(handout.accepted_at),
        error: url.searchParams.get("error") || "", notice: url.searchParams.get("notice") || "",
      })));
    }

    if (url.pathname === "/clubs" && (req.method === "GET" || req.method === "POST")) {
      if (!who) return send(303, "", { Location: "login" });
      const sections = await mySections();
      const ids = sections.map((section) => section.id);
      if (req.method === "POST") {
        const form = await body(req);
        const result = await createClub(who.account, ids, String(form.section || ids[0] || ""), form.name || "", form.charter || "");
        const location = result.ok ? "/clubs?notice=" + encodeURIComponent("Club created.") : "/clubs?error=" + encodeURIComponent(result.error || "Could not create the club.");
        return send(303, "", { Location: location });
      }
      const clubs = await clubsFor(who.account, ids);
      return send(200, page("Clubs", clubsPage({ clubs, sections, canCreate: who.account.role === "pupil", error: url.searchParams.get("error") || "", notice: url.searchParams.get("notice") || "" })));
    }

    if (url.pathname === "/club" && (req.method === "GET" || req.method === "POST")) {
      if (!who) return send(303, "", { Location: "login" });
      const sections = await mySections();
      const ids = sections.map((section) => section.id);
      const clubId = String(url.searchParams.get("id") || (req.method === "POST" ? "" : ""));
      if (req.method === "POST") {
        const form = await body(req);
        const id = String(form.club || "");
        let result = { ok: false, error: "Unknown action." };
        if (form.action === "join") result = await joinClub(who.account, ids, id);
        if (form.action === "leave") result = await leaveClub(who.account, ids, id);
   if (form.action === "open") result = await openText(who.account, ids, id, String(form.book || ""));
   if (form.action === "archive") {
   const rows = who.account.role === "teacher"
     ? await store.restCall(`/clubs?id=eq.${encodeURIComponent(id)}&active=is.true&select=*&limit=1`).catch(() => [])
     : [];
   const circle = rows[0];
   if (who.account.role !== "teacher") result = { ok: false, error: "Only a teacher can archive a Circle." };
   else if (!circle || !ids.includes(circle.section_id)) result = { ok: false, error: "That Circle is not in one of your Clubs." };
          else if (String(form.confirm || "").trim() !== circle.name) result = { ok: false, error: "Circle name did not match. Nothing was archived." };
          else {
            await store.restCall(`/clubs?id=eq.${encodeURIComponent(circle.id)}`, { method: "PATCH", body: { active: false, archived_at: new Date().toISOString(), archived_by: who.account.id } });
            await logEvent({ kind: "circle-archived", accountId: who.account.id, meta: { circle: circle.id, name: circle.name } });
            return send(303, "", { Location: `/clubs?notice=${encodeURIComponent("Archived the Circle “" + circle.name + "”. Reader accounts and reading data were kept.")}` });
          }
        }
        const location = result.ok
          ? "/club?id=" + encodeURIComponent(id) + "&notice=" + encodeURIComponent(form.action === "open" ? "Text opened for the club." : "Done.")
          : "/club?id=" + encodeURIComponent(id) + "&error=" + encodeURIComponent(result.error || "That did not work.");
        return send(303, "", { Location: location });
      }
      const view = await clubView(who.account, ids, clubId);
      if (!view) return send(404, page("Club", notice("That club is not yours, or no longer exists.")));
      view.handouts = await handoutsForClub(view.club.id);
      return send(200, page(view.club.name, clubPage(view, { error: url.searchParams.get("error") || "", notice: url.searchParams.get("notice") || "" })));
    }

    // ---------------------------------------------------------------- the field (FIELD)
    if (url.pathname === "/thread" && req.method === "GET") {
      if (!who) return send(303, "", { Location: "login" });
      const id = String(url.searchParams.get("id") || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
        return send(404, page("No such room", notice("That thread does not exist.")));
      }
      const roots = await store.restCall(`/notes?id=eq.${encodeURIComponent(id)}&deleted_at=is.null&select=*&limit=1`).catch(() => []);
      const rootNote = roots[0];
      if (!rootNote || !rootNote.shared || rootNote.held_at) {
        return send(404, page("No such thread", notice("That thread is not in the shared field.")));
      }
      const sections = isOperator(who.account)
        ? await store.restAll("/sections?select=id&limit=1000").catch(() => [])
        : await mySections();
      const members = await store.accountsInSections(sections.map((section) => section.id)).catch(() => []);
      if (!isOperator(who.account) && !members.some((member) => member.id === rootNote.account_id)) {
        return send(404, page("No such room", notice("That thread is not in one of your classes.")));
      }
      const pen = new Map(members.map((member) => [member.id, member.pen_name || "a reader"]));
      const replies = await store.restCall(`/notes?thread_id=eq.${encodeURIComponent(id)}&deleted_at=is.null&select=id,account_id,unit,parent_id,thread_id,body,created_at,shared,held_at,paste_meta&order=created_at.asc&limit=200`).catch(() => []);
      const liveReplies = replies.filter((reply) => reply.shared && !reply.held_at);
      const [votes, lifts] = await Promise.all([
        store.restCall(`/votes?note_id=eq.${encodeURIComponent(id)}&select=voter_id,value&limit=500`).catch(() => []),
        store.restCall(`/lifts?note_id=eq.${encodeURIComponent(id)}&select=account_id&limit=500`).catch(() => []),
      ]);
      const byParent = new Map();
      for (const reply of liveReplies) {
        const list = byParent.get(reply.parent_id) || [];
        list.push(reply);
        byParent.set(reply.parent_id, list);
      }
      const roleById = new Map(members.map((member) => [member.id, member.role || "pupil"]));
      const seesPaste = who.account.role === "teacher" || isOperator(who.account);
      const build = (parentId, depth) => (byParent.get(parentId) || []).map((reply) => ({
        id: reply.id,
        parentId: reply.parent_id,
        rootId: rootNote.id,
        depth,
        accountId: reply.account_id,
        role: roleById.get(reply.account_id) || "pupil",
        penName: pen.get(reply.account_id) || "a reader",
        body: reply.body || "",
        created: reply.created_at,
        pasteCue: seesPaste ? pasteCue(reply.paste_meta) : null,
        children: build(reply.id, depth + 1),
      }));
      const root = {
        id: rootNote.id,
        rootId: rootNote.id,
        depth: 0,
        accountId: rootNote.account_id,
        role: roleById.get(rootNote.account_id) || "pupil",
        penName: pen.get(rootNote.account_id) || "a reader",
        body: rootNote.body || "",
        quote: rootNote.quote || "",
        created: rootNote.created_at,
        pasteCue: seesPaste ? pasteCue(rootNote.paste_meta) : null,
        children: build(rootNote.id, 1),
        descendants: liveReplies.length,
      };
      const selectedId = String(url.searchParams.get("reply") || "");
      const flatten = (nodes) => nodes.flatMap((node) => [node, ...flatten(node.children || [])]);
      const selected = flatten(root.children).find((node) => node.id === selectedId) || root;
      const heat = heatFor({
        participants: new Set([rootNote.account_id, ...liveReplies.map((reply) => reply.account_id), ...votes.map((vote) => vote.voter_id)]).size,
        replies: liveReplies.length,
        helpful: votes.filter((vote) => Number(vote.value) === 1).length,
        lifts: lifts.length,
        ageDays: Math.max(0, (Date.now() - new Date(rootNote.created_at).getTime()) / 86400000),
      });
      return send(200, page("Thread", threadView({ root, votes, heat, unit: rootNote.unit, selected, canReply: selected.depth < 2, back: String(url.searchParams.get("back") || ""), error: String(url.searchParams.get("error") || "") })));
    }

    if (url.pathname === "/mention-names" && req.method === "GET") {
      if (!who) return json(200, { ok: true, names: [] });
      const sectionIds = await mySectionIds();
      const people = sectionIds.length ? await store.accountsInSections(sectionIds) : [];
      const names = [...new Set(people.map((person) => person.pen_name).filter(Boolean))]
        .filter((name) => name !== who.account.pen_name)
        .sort((a, b) => a.localeCompare(b));
      return json(200, { ok: true, names });
    }

    const viewerNotes = async (accountId, book, chapter, unitTitle) => {
      const userUnit = book ? `${book}::${chapter}::${unitTitle}` : unitTitle;
      const rows = (await store.notesForUnit(accountId, userUnit)).filter((row) => !isClaimTag(row.tag) && !isDebateTag(row.tag) && !isCheckpointTag(row.tag) && !String(row.tag || "").startsWith("claim-verdict:"));
      const ids = rows.map((row) => row.id);
      const commentsByNote = {};
      if (ids.length) {
        const comments = await store.restCall(`/messages?reader_id=eq.${encodeURIComponent(accountId)}&note_id=in.(${ids.map(encodeURIComponent).join(",")})&held=eq.false&select=note_id,body,created_at,sender_id&order=created_at.asc&limit=500`).catch(() => []);
        const senderIds = [...new Set(comments.map((comment) => comment.sender_id))];
        const senders = senderIds.length ? await store.restCall(`/accounts?id=in.(${senderIds.map(encodeURIComponent).join(",")})&select=id,pen_name&limit=20`).catch(() => []) : [];
        const nameById = new Map(senders.map((sender) => [sender.id, sender.pen_name || "your steward"]));
        for (const comment of comments) {
          (commentsByNote[comment.note_id] = commentsByNote[comment.note_id] || []).push({
            body: String(comment.body || "").slice(0, 600),
            created: comment.created_at,
            by: nameById.get(comment.sender_id) || "your steward",
          });
        }
      }
      return rows.map((row) => ({
        id: row.id,
        from: row.from_word,
        to: row.to_word,
        quote: row.quote || "",
        body: row.body || "",
        tag: row.tag || "observation",
        subtype: row.subtype || "",
        shared: Boolean(row.shared),
        held: Boolean(row.held_at),
        heldReason: row.held_reason || "",
        created: row.created_at,
        comments: commentsByNote[row.id] || [],
      }));
    };

    if (url.pathname === "/field" && req.method === "GET") {
      const book = url.searchParams.get("book") || "";
      const chapter = url.searchParams.get("chapter") || "";
      const unit = url.searchParams.get("unit") || "";
      const key = `${book}::${chapter}::${unit}`;
      const extras = url.searchParams.get("extras") === "1";
      const offset = url.searchParams.get("offset");
      if (!who) {
        if (!extras) return json(200, { ok: true, groups: [], mine: [] });
        const [definitions, intertextLinks, readingScore] = await Promise.all([
          definitionsPayload(null, book, chapter),
          intertextLinksPayload(book, key).catch(() => []),
          readingScorePayload(null, offset),
        ]);
        return json(200, { ok: true, groups: [], mine: [], definitions, intertextLinks, homework: [], readingScore, me: null });
      }
      const sectionIds = await mySectionIds();
      const [groups, mine, definitions, intertextLinks, homework, readingScore] = await Promise.all([
        fieldForThreads(who.account, key, sectionIds),
        viewerNotes(who.account.id, book, chapter, unit),
        extras ? definitionsPayload(who, book, chapter) : Promise.resolve([]),
        extras ? intertextLinksPayload(book, key).catch(() => []) : Promise.resolve([]),
        extras ? homeworkBroadcastPayload(who.account).catch(() => []) : Promise.resolve([]),
        extras ? readingScorePayload(who.account, offset).catch(() => ({ ok: true, rating: null })) : Promise.resolve(null),
      ]);
      return json(200, {
        ok: true, groups, mine,
        ...(extras ? { definitions, intertextLinks, homework, readingScore, me: { ok: true, role: who.account.role, code: openCode(who.account.code_sealed) || "" } } : {}),
      });
    }

    if (url.pathname === "/vote" && req.method === "POST") {
      if (!who) return json(401, { ok: false });
      const form = await body(req);
      const noteId = String(form.note || "");
      const value = Number(form.value);
      if (!noteId || ![1, 0, -1].includes(value)) return json(400, { ok: false, error: "That vote did not make sense." });
      if (!(await sharedNoteForViewer(noteId))) return json(404, { ok: false, error: "That reading is not in your class." });
      const result = await castVote(who.account, noteId, value, form.restatement || "", form.reason || "");
      if (!result.ok) return json(result.status || 400, { ok: false, error: result.error });
      const notes = await store.restCall(`/notes?id=eq.${encodeURIComponent(noteId)}&select=unit`).catch(() => []);
      await logEvent({ kind: "vote", accountId: who.account.id, unit: notes[0]?.unit || "", meta: { note: noteId, value } });
      invalidateFieldCache();
      return json(200, { ok: true });
    }

    if (url.pathname === "/reply" && req.method === "POST") {
      if (!who) return json(401, { ok: false });
      if (rateExceeded(`reply:${who.account.id}`, 30, 60 * 1000)) return json(429, { ok: false, error: "Slow down. Wait a minute before posting another reply." });
      const form = await body(req);
      if (!(await sharedNoteForViewer(String(form.parent || "")))) {
        const redirect = safeLocalPath(String(form.redirect || ""), "");
        if (redirect.startsWith("/thread")) {
          return send(303, "", { Location: redirect + (redirect.includes("?") ? "&" : "?") + "error=" + encodeURIComponent("That reading is not in your class.") });
        }
        return json(404, { ok: false, error: "That reading is not in your class." });
      }
      try {
        const result = await replyToThread(who.account, String(form.parent || ""), form.body || "", parsePasteOrigin(form));
        if (result.ok) {
          invalidateFieldCache();
          if (!result.duplicate) {
            const [book, chapter] = String(result.unit || "").split("::");
            await notifyMentions(String(form.body || ""), `/book/${encodeURIComponent(book)}/${encodeURIComponent(chapter || "1")}/`, "You were mentioned in a literary reply");
          }
        }
        const redirect = safeLocalPath(String(form.redirect || ""), "");
        if (redirect.startsWith("/thread")) {
          const location = result.ok
            ? redirect + "#reply-" + encodeURIComponent(result.id)
            : redirect + (redirect.includes("?") ? "&" : "?") + "error=" + encodeURIComponent(result.error || "Could not post that reply.");
          return send(303, "", { Location: location });
        }
        return json(result.ok ? 200 : result.status || 400, result);
      } catch {
        return json(503, { ok: false, error: "Replies are not switched on yet — the field tables have not been created." });
      }
    }

    if (url.pathname === "/lift" && req.method === "POST") {
      if (!who) return json(401, { ok: false });
      const form = await body(req);
      if (!(await sharedNoteForViewer(String(form.note || "")))) return json(404, { ok: false, error: "That reading is not in your class." });
      try {
        const result = await liftThread(who.account, String(form.note || ""), form.reason || "");
        if (result.ok) invalidateFieldCache();
        return json(result.ok ? 200 : result.status || 400, result);
      } catch {
        return json(503, { ok: false, error: "Lifting is not switched on yet — the field tables have not been created." });
      }
    }

    if (url.pathname === "/trace" && req.method === "POST") {
      if (!who) return json(401, { ok: false });
      const form = await body(req);
      if (!(await sharedNoteForViewer(String(form.note || "")))) return json(404, { ok: false, error: "That reading is not in your class." });
      try {
        const result = await traceThread(who.account, String(form.note || ""), String(form.book || ""), String(form.unit || ""), String(form.relation || ""), form.evidence || "");
        if (result.ok) invalidateFieldCache();
        return json(result.ok ? 200 : result.status || 400, result);
      } catch {
        return json(503, { ok: false, error: "Tracing is not switched on yet — the field tables have not been created." });
      }
    }

    if (url.pathname === "/trace-targets" && req.method === "GET") {
      if (!who) return json(401, { ok: false });
      const targets = await targetsFor(url.searchParams.get("book") || "");
      return json(200, { ok: true, targets });
    }

    if (url.pathname === "/traces" && req.method === "GET") {
      if (!who) return json(401, { ok: false });
      const traces = await tracesFor(url.searchParams.get("book") || "", who.account);
      return json(200, { ok: true, traces });
    }

    if (url.pathname === "/trace-veto" && req.method === "POST") {
      if (!who || who.account.role !== "teacher") return json(403, { ok: false });
      const form = await body(req);
      const traceId = String(form.id || "");
      const traceRows = /^[0-9a-f-]{36}$/i.test(traceId)
        ? await store.restCall(`/traces?id=eq.${encodeURIComponent(traceId)}&select=id,source_note_id&limit=1`).catch(() => [])
        : [];
      const trace = traceRows[0];
      if (!trace) return json(404, { ok: false, error: "That trace is not available." });
      const source = await noteForAccess(trace.source_note_id);
      if (!source || !(await viewerCanAccessNote(source))) return json(404, { ok: false, error: "That trace is not in one of your classes." });
      await vetoTrace(trace.id);
      return json(200, { ok: true });
    }

    // ---------------------------------------------------------------- review (votes and flags)
    if ((url.pathname === "/safeguard/status" || url.pathname === "/safeguard-status") && req.method === "GET") {
      if (!who || (who.account.role !== "teacher" && !isOperator(who.account))) return json(403, { ok: false });
      const sections = isOperator(who.account)
        ? await store.restAll("/sections?select=id&limit=1000").catch(() => [])
        : await store.sectionsFor(who.account.id);
      const flags = await listFlags(sections.map((section) => section.id)).catch(() => []);
      return json(200, {
        ok: true,
        rules: "engaged",
        qwen: modelEnabled() ? "engaged" : "rules-only",
        openFlags: flags.length,
        urgentFlags: flags.filter((flag) => flag.urgent).length,
        waitingOn: flags.length ? "steward review" : "nothing",
      });
    }

    if (url.pathname === "/review" && req.method === "GET") {
      if (!who || (who.account.role !== "teacher" && !isOperator(who.account))) return send(403, page("Not yours", notice("That screen is the teacher's.")));
      return send(200, reviewPage());
    }

    if (url.pathname === "/review-votes" && req.method === "GET") {
      if (!who || (who.account.role !== "teacher" && !isOperator(who.account))) return json(401, { ok: false });
      const sections = isOperator(who.account)
        ? await store.restAll("/sections?select=id&limit=1000").catch(() => [])
        : await store.sectionsFor(who.account.id);
      const votes = await listDownvotes(sections.map((section) => section.id));
      return json(200, { ok: true, votes });
    }

    if (url.pathname === "/review-qwen" && req.method === "POST") {
      if (!who || (who.account.role !== "teacher" && !isOperator(who.account))) return json(403, { ok: false });
      const form = await body(req);
      try {
        const result = await judgeVote(who.account, String(form.vote || ""));
        return json(result.ok ? 200 : result.status || 400, result);
      } catch (error) {
        return json(503, { ok: false, error: "That vote could not be checked automatically. Review it manually.", detail: String(error && error.message || "").slice(0, 220) });
      }
    }

    if (url.pathname === "/review-vote" && req.method === "POST") {
      if (!who || (who.account.role !== "teacher" && !isOperator(who.account))) return json(403, { ok: false });
      const form = await body(req);
      try {
        const result = await reviewVote(who.account, String(form.vote || ""), String(form.outcome || ""), form.note || "");
        return json(result.ok ? 200 : result.status || 400, result);
      } catch {
        return json(503, { ok: false, error: "Review is not switched on yet — the review tables have not been created." });
      }
    }

    if (url.pathname === "/flags" && req.method === "GET") {
      if (!who || who.account.role !== "teacher") return json(401, { ok: false });
      const sections = await store.sectionsFor(who.account.id);
      const flags = await listFlags(sections.map((section) => section.id));
      return json(200, { ok: true, flags });
    }

    if (url.pathname === "/flag-action" && req.method === "POST") {
      if (!who || who.account.role !== "teacher") return json(403, { ok: false });
      const form = await body(req);
      try {
        const result = await flagAction(who.account, String(form.flag || ""), String(form.status || ""), form.note || "");
        return json(result.ok ? 200 : result.status || 400, result);
      } catch {
        return json(503, { ok: false, error: "Flags are not switched on yet — the review tables have not been created." });
      }
    }

    if (url.pathname === "/wall" && req.method === "GET") {
      if (!who) return json(401, { ok: false });
      const book = url.searchParams.get("book") || "";
      const sectionIds = await mySectionIds();
      let accountIds;
      if (who.account.role === "teacher") {
        const members = await store.accountsInSection(sectionIds[0]) ?? [];
        accountIds = members.map((row) => row.id);
      } else {
        const members = await store.accountsInSections(sectionIds);
        accountIds = members.map((row) => row.id);
      }
      const notes = await store.sharedNotesFor(accountIds, book);
      const people = await store.accountsInSections(sectionIds);
    const byId = new Map(people.map((row) => [row.id, row.pen_name || "a reader"]));
      return json(200, {
        ok: true,
        notes: notes.map((note) => ({
          id: note.id,
          penName: byId.get(note.account_id) || "a reader",
          unit: String(note.unit || "").split("::")[2] || "",
          from: note.from_word,
          to: note.to_word,
          quote: note.quote || "",
          body: note.body || "",
          tag: note.tag || "observation",
          subtype: note.subtype || "",
          created: note.created_at,
        })),
      });
    }

    if (url.pathname === "/notifications" && req.method === "GET") {
      if (!who) return json(401, { ok: false });
      const [items, unread] = await Promise.all([notificationsFor(who.account.id), unreadNotifications(who.account.id)]);
      return json(200, { ok: true, unread, items });
    }

    if (url.pathname === "/notifications" && req.method === "POST") {
      if (!who) return json(401, { ok: false });
      const form = await body(req);
      const ids = String(form.ids || "").split(",").filter(Boolean);
      await markNotificationsRead(who.account.id, ids);
      return json(200, { ok: true });
    }

    if (url.pathname === "/push-key" && req.method === "GET") {
      const cfg = await pushConfig();
      return json(200, { enabled: Boolean(cfg), publicKey: cfg?.publicKey || "" });
    }

    if (url.pathname === "/push-subscribe" && req.method === "POST") {
      if (!who) return json(401, { ok: false });
      const form = await body(req);
      const result = await subscribePush(who.account, {
        endpoint: form.endpoint,
        p256dh: form.p256dh,
        auth: form.auth,
        userAgent: String(req.headers["user-agent"] || ""),
      });
      return json(result.ok ? 200 : 400, { ok: result.ok, error: result.error });
    }

    if (url.pathname === "/push-unsubscribe" && req.method === "POST") {
      if (!who) return json(401, { ok: false });
      const form = await body(req);
      const result = await unsubscribePush(who.account, form.endpoint);
      return json(200, { ok: result.ok });
    }

    if (url.pathname === "/push-test" && req.method === "POST") {
      if (!who) return json(401, { ok: false });
      const result = await pushToAccount(who.account.id, { title: "Jollimo", body: "Test alert from Jollimo", url: "/home" });
      return json(200, { ok: true, sent: result.sent || 0, errors: result.errors || [] });
    }

    if (url.pathname === "/chat" && req.method === "GET") {
      if (!who) return json(401, { ok: false });
      const book = url.searchParams.get("book") || "";
      const sectionIds = await mySectionIds();
      const messages = await store.chatFor(sectionIds, book);
      const people = await store.accountsInSections(sectionIds);
    const byId = new Map(people.map((row) => [row.id, row.pen_name || "a reader"]));
      const names = [...new Set(people.map((row) => byId.get(row.id)).filter(Boolean))];
      return json(200, {
        ok: true,
        people: names,
        myPenName: byId.get(who.account.id) || "",
        messages: messages
          .reverse()
          .map((row) => ({ id: row.id, penName: byId.get(row.account_id) || "a reader", body: row.body, created: row.created_at })),
      });
    }

    if (url.pathname === "/chat" && req.method === "POST") {
      if (!who) return json(401, { ok: false });
      if (rateExceeded(`chat:${who.account.id}`, 30, 60 * 1000)) return json(429, { ok: false, error: "Slow down. Wait a minute before sending another message." });
      const form = await body(req);
      const book = String(form.book || "");
      const text = String(form.body || "").trim().slice(0, 280);
      if (!text) return json(400, { ok: false });
      const audit = await screenEnriched(text);
      if (!modelEnabled() || audit.source !== "rules+qwen") {
        await logEvent({ kind: "chat-paused", accountId: who.account.id, meta: { book } }).catch(() => {});
        return json(503, { ok: false, error: "The room is paused while moderation is unavailable. Nothing was sent." });
      }
      if (Array.isArray(audit.categories) && audit.categories.length) {
        await logEvent({ kind: "chat-held", accountId: who.account.id, meta: { book, categories: audit.categories } }).catch(() => {});
        return json(400, { ok: false, error: "That message was stopped for review. Try saying it another way." });
      }
      const sectionIds = await mySectionIds();
      const sectionId = who.account.role === "teacher" ? String(form.section || sectionIds[0] || "") : sectionIds[0];
      if (!sectionId) return json(400, { ok: false, error: "no class" });
      await store.createChatMessage({
        id: newId(),
        section_id: sectionId,
        book,
        account_id: who.account.id,
        body: text,
      });
      await logEvent({ kind: "chat", accountId: who.account.id, meta: { book } });
      const members = await store.accountsInSections(sectionIds);
      const names = members.map((member) => member.pen_name).filter(Boolean).sort((a, b) => b.length - a.length);
      const mentioned = names.filter((name) => {
        const token = "@" + name;
        let at = text.indexOf(token);
        while (at !== -1) {
          const before = at === 0 || /\s/.test(text[at - 1]);
          const after = at + token.length >= text.length || /[\s.,!?;:)]/.test(text[at + token.length]);
          if (before && after) return true;
          at = text.indexOf(token, at + 1);
        }
        return false;
      });
      for (const name of new Set(mentioned)) {
        const member = members.find((row) => row.pen_name === name);
        if (!member || member.id === who.account.id) continue;
        await notify({
          accountId: member.id,
          kind: "mention",
          sectionId,
          actorId: who.account.id,
          targetUrl: book === "class" ? "/book/frankenstein/5/" : `/book/${encodeURIComponent(book)}/1/`,
          preview: "You were mentioned in the class room",
        });
      }
      return json(200, { ok: true });
    }

    if (url.pathname === "/chat" && req.method === "DELETE") {
      if (!who || who.account.role !== "teacher") return json(403, { ok: false });
      const id = url.searchParams.get("id") || "";
      if (id) {
        await store.deleteChatMessage(id);
        await logEvent({ kind: "chat-deleted", accountId: who.account.id, meta: { id } });
      }
      return json(200, { ok: true });
    }

    if (url.pathname === "/board" && req.method === "GET") {
      if (!who) return json(401, { ok: false });
      const sectionIds = await mySectionIds();
      const members = await store.accountsInSections(sectionIds);
      const stats = await store.participationFor(members.map((row) => row.id));
      const byId = new Map(members.map((row) => [row.id, row.pen_name || ""]));
      const board = stats
        .map((row) => ({
          penName: byId.get(row.accountId) || "a reader",
          blocks: row.blocks,
          minutes: Math.round(row.seconds / 60),
          notes: row.notes,
        }))
        .sort((a, b) => b.blocks - a.blocks)
        .slice(0, 30);
      return json(200, { ok: true, board });
    }

    // ---------------------------------------------------------------- the game
    // content first from the database, so a correction does not need a build
    const contentCache = new Map();
    const gameContentFor = async (kind, book, unit) => {
      const key = `${kind}::${book}::${unit}`;
      if (contentCache.has(key)) return contentCache.get(key);
      let rows = null;
      try {
        const filter = `kind=eq.${encodeURIComponent(kind)}&book=eq.${encodeURIComponent(book)}&published=eq.true&select=body,unit&order=updated_at.desc`;
        rows = await store.restCall(`/game_content?${filter}`);
      } catch (error) {
        rows = null; // the table may not exist yet: the bundle answers instead
      }
      const found = Array.isArray(rows) ? rows.filter((row) => !unit || row.unit === unit) : [];
      const value = found.length ? found.map((row) => row.body) : null;
      contentCache.set(key, value);
      return value;
    };

    if (url.pathname === "/game-items" && req.method === "GET") {
      if (!who || who.account.role !== "pupil") return json(401, { ok: false });
      const book = url.searchParams.get("book") || "";
      const unit = url.searchParams.get("unit") || "";
      let rows = await gameContentFor("item", book, unit);
      let set = null;
      if (rows) {
        const items = rows.filter((row) => row && row.id && Array.isArray(row.chips));
        if (items.length) set = { items, vocabulary: items[0].vocabulary || ["observation", "imagery", "narration", "character", "structure", "setting"] };
      }
      if (!set) {
        const module = await import("./game-items.mjs");
        const bundled = module.GAME_ITEMS[`${book}::${unit}`];
        if (bundled) set = { items: bundled.items, vocabulary: bundled.vocabulary };
      }
      if (!set) return json(404, { ok: false, error: "no items for that chapter" });
      // answers and feedback stay here: the client gets the choice and the anchors only
      return json(200, {
        ok: true,
        book,
        unit,
        vocabulary: set.vocabulary,
        items: set.items.map((item) => ({ id: item.id, from: item.from, to: item.to, quote: item.quote, chips: item.chips, level: item.level })),
      });
    }

    if (url.pathname === "/game-start" && req.method === "POST") {
      if (!who || who.account.role !== "pupil") return json(401, { ok: false });
      const form = await body(req);
      const promptedBy = String(form.promptedBy || "").slice(0, 40);
      await logEvent({ kind: "game-start", accountId: who.account.id, unit: String(form.unit || ""), meta: { prompted_by: promptedBy } });
      return json(200, { ok: true });
    }

    if (url.pathname === "/game-answer" && req.method === "POST") {
      if (!who || who.account.role !== "pupil") return json(401, { ok: false });
      const form = await body(req);
      const rows = await gameContentFor("item", String(form.book || ""), String(form.unit || ""));
      const module = await import("./game-items.mjs");
      const bundled = module.GAME_ITEMS[`${form.book || ""}::${form.unit || ""}`];
      const pool = (rows && rows.length ? rows : bundled ? bundled.items : []);
      const item = pool.find((candidate) => candidate.id === String(form.itemId || ""));
      if (!item) return json(404, { ok: false, error: "unknown item" });
      const chosen = String(form.chip || "");
      const correct = chosen === item.correct;
      const defensible = item.chips.indexOf(chosen) !== -1 && [item.correct, ...(item.defensible || [])].includes(chosen);
      await logEvent({
        kind: "game-answer",
        accountId: who.account.id,
        unit: String(form.unit || ""),
        meta: { item: item.id, chip: chosen, correct, level: item.level, hinted: String(form.hinted || "") === "yes" },
      });
      return json(200, {
        ok: true,
        correct,
        correctChip: item.correct,
        feedback: correct ? item.feedback : `Not quite. The clearer reading is ${item.correct}. ${item.feedback}`,
        alternative: item.alternative,
      });
    }

    if (url.pathname === "/game-session" && req.method === "POST") {
      if (!who) return json(401, { ok: false, error: "Sign in to save this Reading Boost session." });
      if (who.account.role !== "pupil") return json(403, { ok: false, error: "Reading Boost sessions are for readers." });
      if (rateExceeded(`game-session:${who.account.id}`, 12, 60 * 1000)) return json(429, { ok: false, error: "Slow down. Wait a minute before saving another game session." });
      const form = await body(req);
      const game = gameFor(form.game);
      const completed = String(form.completed || "") === "yes" || String(form.completed || "") === "true";
      const stages = Number(form.stages || 0);
      const version = Number(form.version || 0);
      if (!game || version !== game.version || !completed || stages !== game.stages) {
        return json(400, { ok: false, error: "Not a valid completed Reading Boost session." });
      }
      const seconds = Math.max(0, Math.min(3600, Math.round(Number(form.seconds) || 0)));
      const wrongCount = form.wrong === undefined || form.wrong === null
        ? null
        : Math.max(0, Math.min(9999, Math.round(Number(form.wrong) || 0)));
      const points = scoreCompletion(game.stages, wrongCount);
      const since = startOfWeek();
      const existing = await store.restCall(
        `/events?kind=eq.game-session&account_id=eq.${encodeURIComponent(who.account.id)}&at=gte.${encodeURIComponent(since)}&unit=eq.${encodeURIComponent(game.unit)}&select=id&limit=1`,
      ).catch(() => []);
      let recorded = false;
      if (!existing.length) {
        try {
          // Strict insert (logEvent is best-effort): a lost unique-key race
          // must report recorded:false, not "Saved".
          await store.restCall("/events", {
            method: "POST",
            body: {
              kind: "game-session",
              account_id: who.account.id,
              unit: game.unit,
              seconds,
              meta: { game: game.id, book: game.book, version: game.version, scenes: game.scenes, stages, completed: true, wrongCount, points: points.points, clean: points.clean },
            },
            prefer: "return=minimal",
          });
          recorded = true;
        } catch {
          // A concurrent submission won the unique weekly-session index.
        }
      }
      invalidateStandingCache();
      return json(200, { ok: true, recorded, gameComplete: true, seconds });
    }

    if (url.pathname === "/notes" && req.method === "GET") {
      if (!who) return json(200, { ok: true, notes: [] });
      const book = url.searchParams.get("book") || "";
      const chapter = url.searchParams.get("chapter") || "";
      const unitTitle = url.searchParams.get("unit") || "";
      return json(200, { ok: true, notes: await viewerNotes(who.account.id, book, chapter, unitTitle) });
    }

    if (url.pathname === "/note" && req.method === "DELETE") {
      if (!who) return json(401, { ok: false });
      const id = url.searchParams.get("id") || "";
      if (id) await store.deleteNote(id, who.account.id);
      invalidateFieldCache();
      return json(200, { ok: true });
    }

    if (url.pathname === "/gloss-glow" && req.method === "GET") {
      if (!who) return json(200, { ok: true, glows: [] });
      const book = url.searchParams.get("book") || "";
      const chapter = url.searchParams.get("chapter") || "";
      try {
        const rows = await store.restCall(`/definitions?active=is.true&book=eq.${encodeURIComponent(book)}&chapter=eq.${encodeURIComponent(chapter)}&select=id,word,language,section_id,body,quote,account_id,created_at&limit=300`);
        const viewerSections = await sectionsForViewer(who.account);
        const allowed = new Set(viewerSections.map((section) => section.id));
        const visible = rows.filter((row) => !row.section_id || allowed.has(row.section_id));
        const ids = visible.map((row) => row.id);
        const authorIds = [...new Set(visible.map((row) => row.account_id).filter(Boolean))];
        const authors = authorIds.length ? await store.restCall(`/accounts?id=in.(${authorIds.map(encodeURIComponent).join(",")})&select=id,pen_name`).catch(() => []) : [];
        const names = new Map(authors.map((author) => [author.id, author.pen_name || "a reader"]));
        const votes = ids.length ? await store.restAll(`/definition_votes?definition_id=in.(${ids.map(encodeURIComponent).join(",")})&select=definition_id,account_id,value,created_at&limit=5000`).catch(() => []) : [];
        const score = new Map();
        const weekly = new Map();
        const mine = new Map();
        const weekAgo = Date.now() - 7 * 86400000;
        for (const vote of votes) {
          score.set(vote.definition_id, (score.get(vote.definition_id) || 0) + Number(vote.value));
          if (new Date(vote.created_at).getTime() >= weekAgo) weekly.set(vote.definition_id, (weekly.get(vote.definition_id) || 0) + Number(vote.value));
          if (vote.account_id === who.account.id) mine.set(vote.definition_id, Number(vote.value));
        }
        const glows = visible
          .map((row) => ({
            id: row.id,
            word: row.word,
            language: row.language,
            body: row.body,
            quote: row.quote || "",
            penName: row.account_id ? names.get(row.account_id) || "a reader" : "Jollimo",
            score: score.get(row.id) || 0,
            weeklyScore: weekly.get(row.id) || 0,
            myVote: mine.get(row.id) || 0,
            createdAt: row.created_at,
            glow: (score.get(row.id) || 0) >= 3,
            weeklyGlow: (weekly.get(row.id) || 0) >= 3,
          }))
          .sort((a, b) => b.score - a.score || String(a.word).localeCompare(String(b.word)))
          .slice(0, 8);
        return json(200, { ok: true, glows });
      } catch {
        return json(200, { ok: true, glows: [] });
      }
    }

    if (url.pathname === "/notes-export" && req.method === "GET") {
      if (!who) return send(303, "", { Location: "login" });
      const notes = await notesArchive(who.account.id);
      const format = String(url.searchParams.get("format") || "md").toLowerCase();
      const stamp = new Date().toISOString().slice(0, 10);
      const safeName = `jollimo-notes-${stamp}`;
      const where = (note) => [note.bookTitle, note.chapter && `chapter ${note.chapter}`, note.unit].filter(Boolean).join(" · ");
      if (format === "json") {
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="${safeName}.json"` });
        return res.end(JSON.stringify({ exportedAt: new Date().toISOString(), penName: who.account.pen_name || "", notes }, null, 2));
      }
      if (format === "csv") {
        const cell = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
        const rows = [["book","chapter","unit","quote","note","tag","visibility","created_at","link"].map(cell).join(",")];
        for (const note of notes) rows.push([note.bookTitle, note.chapter, note.unit, note.quote, note.body, note.tag, note.shared ? "shared" : "private", note.at, note.href].map(cell).join(","));
        res.writeHead(200, { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${safeName}.csv"` });
        return res.end("\uFEFF" + rows.join("\n"));
      }
      const groups = new Map();
      for (const note of notes) {
        if (!groups.has(note.bookTitle)) groups.set(note.bookTitle, []);
        groups.get(note.bookTitle).push(note);
      }
      const lines = [
        `# Jollimo notes${who.account.pen_name ? ` — ${who.account.pen_name}` : ""}`,
        "",
        `Exported ${new Date().toISOString().slice(0, 10)} · ${notes.length} note${notes.length === 1 ? "" : "s"}`,
        "",
      ];
      for (const [bookTitle, bookNotes] of groups) {
        lines.push(`## ${bookTitle}`, "");
        for (const note of bookNotes) {
          lines.push(`### ${where(note)}`, "");
          if (note.quote) lines.push(`> ${note.quote.replace(/\n/g, "\n> ")}`, "");
          lines.push(note.body, "");
          lines.push(`*${new Date(note.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} · ${note.tag} · ${note.shared ? "shared" : "private"}*`, "");
        }
      }
      res.writeHead(200, { "Content-Type": "text/markdown; charset=utf-8", "Content-Disposition": `attachment; filename="${safeName}.md"` });
      return res.end(lines.join("\n"));
    }


    if (url.pathname === "/definitions" && req.method === "GET") {
      const book = url.searchParams.get("book") || "";
      const chapter = url.searchParams.get("chapter") || "";
      return json(200, { ok: true, definitions: await definitionsPayload(who, book, chapter) });
    }

    if (url.pathname === "/definitions" && req.method === "POST") {
      if (!who || (who.account.role !== "pupil" && who.account.role !== "teacher")) return json(401, { ok: false });
      if (rateExceeded(`definition:${who.account.id}`, 30, 60 * 1000)) return json(429, { ok: false, error: "Slow down. Wait a minute before adding another gloss." });
      const form = await body(req);
      const book = String(form.book || "").slice(0, 120);
      const chapter = String(form.chapter || "").slice(0, 20);
      const unit = String(form.unit || "").slice(0, 200);
      const word = cleanVocabularyWord(form.word).slice(0, 60);
      if (!isVocabularyWord(word)) {
        return json(400, { ok: false, error: "Choose one word, without punctuation or extra selections." });
      }
      const language = ["en", "zh"].includes(String(form.language || "")) ? String(form.language) : "en";
      const cefr = ["C1", "C2"].includes(String(form.cefr || "").toUpperCase()) ? String(form.cefr).toUpperCase() : "C1";
      const definition = String(form.body || "").trim().slice(0, 300);
      const example = String(form.example || "").trim().slice(0, 240);
      const quote = String(form.quote || "").trim().slice(0, 240);
      if (!book || !chapter || !word || !definition) return json(400, { ok: false, error: "Choose a word and give its gloss." });
      const safety = await screenVisibleText({
        accountId: who.account.id,
        text: `${definition}\n${example}\n${quote}`,
        unit
      });
      if (!safety.ok) return json(safety.status || 400, { ok: false, error: safety.error });
      const viewerSections = await sectionsForViewer(who.account);
      const sectionId = viewerSections[0]?.id || null;
      try {
        await store.restCall("/definitions", {
          method: "POST",
          body: { book, chapter, unit, word, language, cefr, body: definition, example, quote, section_id: sectionId, account_id: who.account.id, active: true },
        });
        return json(200, { ok: true });
      } catch {
        return json(503, { ok: false, error: "Glosses are not switched on yet — the definitions table has not been created." });
      }
    }

    if (url.pathname === "/definition-vote" && req.method === "POST") {
      if (!who) return json(401, { ok: false });
      const form = await body(req);
      const id = String(form.id || "");
      const value = Number(form.value);
      if (!id || ![1, -1].includes(value)) return json(400, { ok: false });
      const definitionRows = await store.restCall(`/definitions?id=eq.${encodeURIComponent(id)}&select=id,word,book,chapter,unit,section_id,account_id&limit=1`).catch(() => []);
      const definition = definitionRows[0] || null;
      if (!definition) return json(404, { ok: false, error: "That definition is not available." });
      if (definition.account_id === who.account.id) return json(400, { ok: false, error: "You cannot vote on your own definition." });
      if (definition.section_id) {
        const mine = await mySectionIds();
        if (!isOperator(who.account) && !mine.includes(definition.section_id)) return json(404, { ok: false, error: "That definition is not in your class." });
      }
      const existing = await store.restCall(`/definition_votes?definition_id=eq.${encodeURIComponent(id)}&account_id=eq.${encodeURIComponent(who.account.id)}&select=id,value&limit=1`).catch(() => []);
      const beforeVotes = await store.restCall(`/definition_votes?definition_id=eq.${encodeURIComponent(id)}&select=value`).catch(() => []);
      const beforeScore = beforeVotes.reduce((sum, vote) => sum + Number(vote.value || 0), 0);
      try {
        if (existing[0] && Number(existing[0].value) === value) {
          await store.restCall(`/definition_votes?id=eq.${encodeURIComponent(existing[0].id)}`, { method: "DELETE" });
        } else if (existing[0]) {
          await store.restCall(`/definition_votes?id=eq.${encodeURIComponent(existing[0].id)}`, { method: "PATCH", body: { value } });
        } else {
          await store.restCall("/definition_votes", { method: "POST", body: { definition_id: id, account_id: who.account.id, value } });
        }
        const votes = await store.restCall(`/definition_votes?definition_id=eq.${encodeURIComponent(id)}&select=value`).catch(() => []);
        const score = votes.reduce((sum, vote) => sum + Number(vote.value || 0), 0);
        if (definition && beforeScore < 3 && score >= 3) {
          const sectionIds = definition.section_id ? [definition.section_id] : await mySectionIds();
          const members = sectionIds.length ? await store.accountsInSections(sectionIds).catch(() => []) : [];
          const targetUrl = `/book/${encodeURIComponent(definition.book)}/${encodeURIComponent(definition.chapter)}/?margin=esl`;
          for (const member of members) {
            if (member.id === definition.account_id) continue;
            await notify({
              accountId: member.id,
              kind: "glow",
              sectionId: definition.section_id || sectionIds[0],
              actorId: who.account.id,
              targetUrl,
              preview: `“${definition.word}” just started glowing in the class glossary.`,
            }).catch(() => {});
          }
        }
        return json(200, { ok: true, score, myVote: existing[0] && Number(existing[0].value) === value ? 0 : value });
      } catch {
        return json(503, { ok: false, error: "Gloss voting is not switched on yet." });
      }
    }

    if (url.pathname === "/claims" && req.method === "GET") {
      if (!who) return send(303, "", { Location: "login" });
      const section = await sectionForAccount(who.account, url.searchParams.get("section"));
      const book = String(url.searchParams.get("book") || "");
      const chapter = String(url.searchParams.get("chapter") || "");
      const unitRaw = String(url.searchParams.get("unit") || "");
      const unit = unitRaw.includes("::") ? unitRaw : `${book}::${chapter}::${unitRaw}`;
      if (!section) return send(200, page("Claims", claimsPage({ book, chapter, unit, section: null, claims: [], account: who.account, boost: boostActive(), error: "Join a reading group before claiming an element." })));
      const claims = await claimsFor({ viewer: who.account, sectionId: section.id, book, chapter, unit });
      return send(200, page("Claims", claimsPage({
        book, chapter, unit, section, claims, account: who.account, boost: boostActive(),
        attention: await attentionFor({ sectionId: section.id, book, chapter, unit }),
        prefill: { quote: url.searchParams.get("quote") || "", from: url.searchParams.get("from") || 0, to: url.searchParams.get("to") || 0 },
        challenge: url.searchParams.get("challenge") || "",
        notice: url.searchParams.get("notice") || "", error: url.searchParams.get("error") || "",
      })));
    }

    if (url.pathname === "/claim-element" && req.method === "POST") {
      if (!who) return send(303, "", { Location: "login" });
      const form = await body(req);
      const section = await strictSectionForAccount(who.account, String(form.section || ""));
      const book = String(form.book || "");
      const chapter = String(form.chapter || "1");
      const unitRaw = String(form.unit || "");
      const unit = unitRaw.includes("::") ? unitRaw : `${book}::${chapter}::${unitRaw}`;
      const base = `/claims?book=${encodeURIComponent(book)}&chapter=${encodeURIComponent(chapter)}&unit=${encodeURIComponent(unit)}`;
      if (!section) return send(303, "", { Location: base + "&error=" + encodeURIComponent("Join a reading group first.") });
      const result = await createClaim(who.account, {
        sectionId: section.id, book, chapter, unit,
        element: String(form.element || ""),
        from: form.from, to: form.to,
        quote: form.quote, body: form.body,
      });
      return send(303, "", { Location: base + (result.ok
        ? `&claim=${encodeURIComponent(result.id)}&notice=${encodeURIComponent("Claim posted. The class can vote now.")}`
        : `&error=${encodeURIComponent(result.error || "Could not make that claim.")}`) });
    }

    if (url.pathname === "/claim-vote" && req.method === "POST") {
      if (!who) return send(303, "", { Location: "login" });
      const form = await body(req);
      const section = await strictSectionForAccount(who.account, String(form.section || ""));
      const book = String(form.book || "");
      const chapter = String(form.chapter || "1");
      const unitRaw = String(form.unit || "");
      const unit = unitRaw.includes("::") ? unitRaw : `${book}::${chapter}::${unitRaw}`;
      const base = `/claims?book=${encodeURIComponent(book)}&chapter=${encodeURIComponent(chapter)}&unit=${encodeURIComponent(unit)}`;
      if (!section) return send(303, "", { Location: base + "&error=" + encodeURIComponent("Join a reading group first.") });
      const result = await voteOnClaim(who.account, { claimId: String(form.id || ""), sectionId: section.id, unit, value: Number(form.value) });
      if (result.ok) {
        const after = await claimsFor({ viewer: who.account, sectionId: section.id, book, chapter, unit }).catch(() => []);
        const claim = after.find((row) => row.id === String(form.id || ""));
        if (claim) await settleClaimAwards({ sectionId: section.id, unit, claim }).catch(() => null);
      }
      const anchor = `#claim-${encodeURIComponent(String(form.id || ""))}`;
      return send(303, "", { Location: result.ok
        ? base + anchor
        : base + (base.includes("?") ? "&" : "?") + "error=" + encodeURIComponent(result.error || "Vote failed.") + anchor });
    }

    if (url.pathname === "/claim-challenge" && req.method === "POST") {
      if (!who) return send(303, "", { Location: "login" });
      const form = await body(req);
      const section = await strictSectionForAccount(who.account, String(form.section || ""));
      const book = String(form.book || "");
      const chapter = String(form.chapter || "1");
      const unitRaw = String(form.unit || "");
      const unit = unitRaw.includes("::") ? unitRaw : `${book}::${chapter}::${unitRaw}`;
      const base = `/claims?book=${encodeURIComponent(book)}&chapter=${encodeURIComponent(chapter)}&unit=${encodeURIComponent(unit)}`;
      if (!section) return send(303, "", { Location: base + "&error=" + encodeURIComponent("Join a reading group first.") });
      const result = await createChallenge(who.account, {
        claimId: String(form.id || ""), sectionId: section.id, unit,
        from: form.from, to: form.to, quote: form.quote, body: form.body,
      });
      return send(303, "", { Location: base + (result.ok
        ? `&claim=${encodeURIComponent(String(form.id || ""))}&notice=${encodeURIComponent("Challenge filed. The class can vote.")}`
        : `&claim=${encodeURIComponent(String(form.id || ""))}&error=${encodeURIComponent(result.error || "Could not file that challenge.")}`) });
    }

    if (url.pathname === "/gloss-debate" && req.method === "GET") {
      const id = String(url.searchParams.get("id") || "");
      const debate = who ? await debateFor(id, who.account) : null;
      return send(200, page("Gloss debate", glossDebatePage({
        debate,
        notice: url.searchParams.get("notice") || "",
        error: url.searchParams.get("error") || "",
        user: who?.account || null,
      })));
    }

    if (url.pathname === "/gloss-debate" && req.method === "POST") {
      if (!who) return send(303, "", { Location: "login" });
      const form = await body(req);
      const id = String(form.id || "");
      const result = await addDebate(who.account, { definitionId: id, body: form.body });
      return send(303, "", { Location: `/gloss-debate?id=${encodeURIComponent(id)}${result.ok ? "&notice=" + encodeURIComponent("Argument added to the debate.") : "&error=" + encodeURIComponent(result.error || "Could not add that argument.")}` });
    }

    if (url.pathname === "/claim-settle" && req.method === "POST") {
      if (!who || who.account.role !== "teacher") return send(403, page("Not yours", notice("Only a steward can settle a claim.")));
      const form = await body(req);
      const section = await strictSectionForAccount(who.account, String(form.section || ""));
      if (!section) return send(303, "", { Location: "/claims" });
      const result = await settleClaim(who.account, { claimId: String(form.id || ""), sectionId: section.id, unit: String(form.unit || ""), outcome: String(form.outcome || "") });
      const base = `/claims?book=${encodeURIComponent(String(form.book || ""))}&chapter=${encodeURIComponent(String(form.chapter || "1"))}&unit=${encodeURIComponent(String(form.unit || ""))}`;
      if (result.ok) {
        const after = await claimsFor({ viewer: who.account, sectionId: section.id, book: String(form.book || ""), chapter: String(form.chapter || "1"), unit: String(form.unit || "") }).catch(() => []);
        const claim = after.find((row) => row.id === String(form.id || ""));
        if (claim) await settleClaimAwards({ sectionId: section.id, unit: String(form.unit || ""), claim }).catch(() => null);
      }
      return send(303, "", { Location: result.ok ? `${base}&notice=${encodeURIComponent("Steward decision recorded.")}` : `${base}&error=${encodeURIComponent(result.error || "Could not settle that claim.")}` });
    }

    if (url.pathname === "/checkpoint-save" && req.method === "POST") {
      if (!who || who.account.role !== "pupil") return json(401, { ok: false, error: "Sign in as a reader to save a checkpoint." });
      const form = await body(req);
      const result = await saveCheckpoint(who.account, {
        book: form.book,
        chapter: form.chapter,
        unit: form.unit,
        key: form.key,
        prompt: form.prompt,
        body: form.body,
      });
      return result.ok ? json(200, { ok: true, id: result.id }) : json(400, { ok: false, error: result.error });
    }

    if (url.pathname === "/checkpoint-judgment" && req.method === "POST") {
      if (!who || who.account.role !== "teacher") return send(403, page("Not yours", notice("Only a teacher can judge a checkpoint.")));
      const form = await body(req);
      const section = await strictSectionForAccount(who.account, String(form.section || ""));
      if (!section) return send(303, "", { Location: "/console" });
      const result = await saveJudgment(who.account, {
        checkpointId: String(form.id || ""),
        sectionId: section.id,
        decision: String(form.decision || ""),
        body: form.body,
      }).catch((error) => {
        console.error("checkpoint judgment route failed:", { section: section.id, checkpoint: String(form.id || ""), message: error?.message });
        return { ok: false, error: "The judgment could not be saved. Nothing changed. Try again." };
      });
      return send(303, "", { Location: `/console/checkpoints?section=${encodeURIComponent(section.id)}${result.ok ? "&notice=" + encodeURIComponent("Judgment saved. Queue updated.") + "&done=" + encodeURIComponent(String(form.id || "")) : "&error=" + encodeURIComponent(result.error || "Could not save that judgment.")}` });
    }

    if (url.pathname === "/checkpoint-draft" && req.method === "POST") {
      if (!who || who.account.role !== "teacher") return send(403, page("Not yours", notice("Only a teacher can request a checkpoint draft.")));
      const form = await body(req);
      const section = await strictSectionForAccount(who.account, String(form.section || ""));
      if (!section) return send(303, "", { Location: "/console" });
      if (rateExceeded(`checkpoint-draft:${who.account.id}`, 20, 10 * 60 * 1000)) {
        return send(303, "", { Location: `/console/checkpoints?section=${encodeURIComponent(section.id)}&error=${encodeURIComponent("Too many AI draft requests. Wait a few minutes.")}` });
      }
      const checkpoint = (await checkpointsForSection(section.id)).find((row) => row.id === String(form.id || "") && !row.judgment && !row.draft);
      if (!checkpoint) {
        return send(303, "", { Location: `/console/checkpoints?section=${encodeURIComponent(section.id)}&error=${encodeURIComponent("That checkpoint is no longer waiting for a draft.")}` });
      }
      const draft = await draftCheckpoint(checkpoint).catch(() => null);
      if (!draft) {
        return send(303, "", { Location: `/console/checkpoints?section=${encodeURIComponent(section.id)}&error=${encodeURIComponent("The AI draft is unavailable right now. Write the judgment yourself.")}` });
      }
          await saveDraft(checkpoint.id, draft, checkpoint.account_id).catch(() => {});
      return send(303, "", { Location: `/console/checkpoints?section=${encodeURIComponent(section.id)}&notice=${encodeURIComponent("AI draft generated. Review it before using it.")}#checkpoint-${encodeURIComponent(checkpoint.id)}` });
    }

    if (url.pathname === "/console/checkpoints" && req.method === "GET") {
      if (!who || who.account.role !== "teacher") return send(403, page("Not yours", notice("That screen is the teacher's.")));
      const sections = await store.sectionsFor(who.account.id);
      const section = sections.find((row) => row.id === url.searchParams.get("section")) ?? sections[0] ?? null;
      if (!section) return send(303, "", { Location: "/console" });
      const checkpoints = await checkpointsForSection(section.id);
      const pendingCheckpoints = checkpoints.filter((row) => !row.judgment);
      const completedCheckpoints = checkpoints.filter((row) => row.judgment);
      return send(200, page("Checkpoints", checkpointsView({
        section, checkpoints, pending: pendingCheckpoints, completed: completedCheckpoints,
        justDone: url.searchParams.get("done") || "",
        notice: url.searchParams.get("notice") || "",
        error: url.searchParams.get("error") || "",
      }), { wide: true }));
    }

    if (url.pathname === "/console/reports" && req.method === "GET") {
      if (!who || who.account.role !== "teacher") return send(403, page("Not yours", notice("That screen is the teacher's.")));
      const sections = await store.sectionsFor(who.account.id);
      const section = sections.find((row) => row.id === url.searchParams.get("section")) ?? sections[0] ?? null;
      return send(200, page("Reports", reportsView({ section }), { wide: true }));
    }

    if (url.pathname === "/structure" && req.method === "GET") {
      const book = url.searchParams.get("book") || "";
      const chapter = url.searchParams.get("chapter") || "";
      try {
        const marks = await store.restCall(`/structure_marks?active=is.true&book=eq.${encodeURIComponent(book)}&chapter=eq.${encodeURIComponent(chapter)}&select=id,book,chapter,unit,kind,from_word,to_word,quote,label,created_at&order=from_word,kind&limit=300`);
        return json(200, { ok: true, marks });
      } catch {
        return json(200, { ok: true, marks: [] });
      }
    }

    if (url.pathname === "/structure" && req.method === "POST") {
      if (!who || who.account.role !== "teacher") return json(403, { ok: false, error: "Only a teacher can mark story structure." });
      const ownedSections = await store.sectionsFor(who.account.id).catch(() => []);
      if (!ownedSections.length && !isOperator(who.account)) return json(403, { ok: false, error: "Only a club lead can add this reading mark." });
      if (rateExceeded(`structure:${who.account.id}`, 60, 60 * 1000)) return json(429, { ok: false, error: "Slow down. Wait a minute before adding another structure mark." });
      const form = await body(req);
      const kinds = ["exposition", "inciting", "rising", "climax", "falling", "resolution"];
      const kind = String(form.kind || "");
      const book = String(form.book || "").slice(0, 120);
      const chapter = String(form.chapter || "").slice(0, 20);
      const unit = String(form.unit || "").slice(0, 200);
      const quote = String(form.quote || "").slice(0, 240);
      const label = String(form.label || "").slice(0, 200);
      const from = Number(form.from || 0);
      const to = Number(form.to || from);
      if (!book || !chapter || !quote || !kinds.includes(kind)) return json(400, { ok: false, error: "Pick a structure term and a word in the text." });
      try {
        const id = newId();
        await store.restCall("/structure_marks", {
          method: "POST",
          body: { id, book, chapter, unit, kind, from_word: from, to_word: to, quote, label, account_id: who.account.id, active: true },
        });
        const rows = await store.restCall(`/structure_marks?id=eq.${encodeURIComponent(id)}&select=id,book,chapter,unit,kind,from_word,to_word,quote,label,created_at&limit=1`);
        return json(200, { ok: true, mark: rows[0] || null });
      } catch {
        return json(503, { ok: false, error: "Story structure is not switched on yet — the structure table has not been created." });
      }
    }

    if (url.pathname === "/structure" && req.method === "DELETE") {
      if (!who || who.account.role !== "teacher") return json(403, { ok: false });
      const id = String(url.searchParams.get("id") || "");
      if (!id) return json(400, { ok: false });
      const owned = await store.restCall(`/structure_marks?id=eq.${encodeURIComponent(id)}&select=account_id&limit=1`, { method: "GET" }).catch(() => []);
      if (!owned[0]) return json(404, { ok: false, error: "That structure mark is not available." });
      if (owned[0].account_id !== who.account.id && !isOperator(who.account)) return json(403, { ok: false, error: "That structure mark was made by another teacher." });
      try {
        await store.restCall(`/structure_marks?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
        return json(200, { ok: true });
      } catch {
        return json(503, { ok: false, error: "Could not remove that structure mark." });
      }
    }

    if (url.pathname === "/note" && req.method === "POST") {
      if (!who || (who.account.role !== "pupil" && who.account.role !== "teacher")) return json(401, { ok: false });
      if (rateExceeded(`note:${who.account.id}`, 30, 60 * 1000)) return json(429, { ok: false, error: "Slow down. Wait a minute before writing another note." });
      const form = await body(req);
      const pasteMeta = parsePasteOrigin(form);
      const text = String(form.body || "").trim().slice(0, 400);
      const quote = String(form.quote || "").trim().slice(0, 300);
      if (!text) return json(400, { ok: false, error: "Say what you notice." });
      const noteUnit = form.book ? `${form.book}::${form.chapter || ""}::${form.unit || ""}` : String(form.unit || "");
      const from = Number(form.from || 0);
      const to = Number(form.to || 0);
      const tag = String(form.tag || "observation");
      const subtype = String(form.subtype || "").trim().slice(0, 64);
      const auto = String(form.auto || "") === "yes" || String(form.auto || "") === "true";
      if (isReservedClaimTag(tag) || isCheckpointTag(tag)) {
        return json(403, { ok: false, error: "Claims, checkpoints and verdicts must be written through their own routes." });
      }
      if (!isKnownNoteTag(tag) && !isAnnotationFamily(tag)) {
        return json(400, { ok: false, error: "That lens is not available. Choose one from the reading panel." });
      }
      if (!isKnownAnnotationPair(tag, subtype)) {
        return json(400, { ok: false, error: "That annotation subtype is not available for this family." });
      }
      // Saved locally at once; /note-review runs the model check before it is shared.
      const shared = false;
      const existing = await store.restCall(
        `/notes?account_id=eq.${encodeURIComponent(who.account.id)}&unit=eq.${encodeURIComponent(noteUnit)}&from_word=eq.${from}&to_word=eq.${to}&deleted_at=is.null&select=id,tag&limit=1`,
      ).catch(() => []);
      if (existing[0] && (isReservedClaimTag(String(existing[0].tag || "")) || isCheckpointTag(String(existing[0].tag || "")))) {
        return json(403, { ok: false, error: "That reserved note cannot be edited through the ordinary note route." });
      }
      if (existing && existing[0] && auto) {
        return json(200, { ok: true, id: existing[0].id, created: false, existing: true, auto });
      }
      const noteId = existing?.[0]?.id || newId();
      let created = false;
      if (existing && existing[0]) {
        const patch = { quote, body: text, tag, subtype: subtype || null, shared, held_at: null, held_reason: null };
        // A legacy or no-JS edit has no paste signal; keep the metadata already recorded rather than erasing it.
        if (pasteMeta !== null) patch.paste_meta = pasteMeta;
        await store.restCall(`/notes?id=eq.${encodeURIComponent(noteId)}`, { method: "PATCH", body: patch });
      } else {
        await store.createNote({
          id: noteId, account_id: who.account.id, unit: noteUnit,
          from_word: from, to_word: to, quote, body: text, tag, subtype: subtype || null, shared, paste_meta: pasteMeta,
        });
        created = true;
      }
      const pasted = pasteMeta?.pasteCount || 0;
      await logEvent({ kind: "note", accountId: who.account.id, unit: String(form.unit || ""), meta: { pasted, paste: pasteMeta } });
      invalidateFieldCache();
      return json(200, { ok: true, id: noteId, pending: true, created });
    }

    if (url.pathname === "/note-review" && req.method === "POST") {
      if (!who) return json(401, { ok: false });
      if (rateExceeded(`note-review:${who.account.id}`, 60, 60 * 1000)) return json(429, { ok: false, error: "Review is busy. Try again in a minute." });
      const form = await body(req);
      const id = String(form.note || "").trim();
      if (!id) return json(400, { ok: false, error: "No annotation to review." });
      const rows = await store.restCall(`/notes?id=eq.${encodeURIComponent(id)}&select=id,account_id,unit,quote,body,tag,shared,held_at,held_reason,deleted_at&limit=1`).catch(() => []);
      const note = rows[0];
      if (!note || note.deleted_at) return json(200, { ok: true, missing: true });
      if (note.account_id !== who.account.id) return json(403, { ok: false });
      if (note.shared && !note.held_at) return json(200, { ok: true, published: true, already: true });
      if (isReservedClaimTag(String(note.tag || "")) || isCheckpointTag(String(note.tag || ""))) return json(200, { ok: true, published: Boolean(note.shared), skipped: true });
      const text = String(note.body || "");
      const isPupil = who.account.role === "pupil";
      const [review, audit] = await Promise.all([
        isPupil ? classifyGloss({ text, quote: note.quote || "", unit: note.unit || "", timeoutMs: 4000 }).catch(() => null) : Promise.resolve(null),
        screenEnriched(text).catch(() => null),
      ]);
      // A safety check that could not run is not a pass. Keep the note private
      // rather than publishing on a rules-only or empty result while the model
      // is unavailable (the same fail-closed rule as private messaging).
      if (!audit || !Array.isArray(audit.categories) || (isPupil && audit.source !== "rules+qwen")) {
        await store.restCall(`/notes?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: { shared: false } }).catch(() => {});
        invalidateFieldCache();
        return json(503, { ok: true, published: false, pending: true, message: "Saved privately. The safety check is unavailable right now; try sharing again in a moment." });
      }
      const gloss = isPupil && ((review?.isGloss && review.confidence >= 0.82) || (!review && looksLikeGlossRule(text)));
      const categories = audit.categories;
      if (categories.length) {
        await screenAndFlag({ noteId: id, body: text, unit: note.unit, accountId: who.account.id, result: audit }).catch(() => {});
        await store.restCall(`/notes?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: { shared: false, held_at: new Date().toISOString(), held_reason: categories.join(",") } }).catch(() => {});
        invalidateFieldCache();
        return json(200, { ok: true, published: false, reason: "review", held: true, message: "Saved. A teacher will review this before it appears on the Club wall." });
      }
      if (gloss) {
        await store.restCall(`/notes?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: { shared: false, held_at: new Date().toISOString(), held_reason: "gloss" } });
        await logEvent({ kind: "note-review", accountId: who.account.id, unit: note.unit, meta: { note: id, state: "gloss" } });
        invalidateFieldCache();
        return json(200, { ok: true, published: false, reason: "gloss", message: "That is a glossary gloss, not literary criticism. Add it in ESL support → the glossary channel." });
      }
      await store.restCall(`/notes?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: { shared: true, held_at: null, held_reason: null } });
      const [book, chapter] = String(note.unit || "").split("::");
      await notifyMentions(text, `/book/${encodeURIComponent(book)}/${encodeURIComponent(chapter || "1")}/`, "You were mentioned in a literary note").catch(() => {});
      await logEvent({ kind: "note-review", accountId: who.account.id, unit: note.unit, meta: { note: id, state: "published", source: audit?.source || "rules" } });
      invalidateFieldCache();
      return json(200, { ok: true, published: true });
    }

    if ((url.pathname === "/console/release" || url.pathname === "/console-release") && req.method === "GET") {
      if (!who) return send(303, "", { Location: "/login" });
      return send(303, "", { Location: "/console" });
    }

    if ((url.pathname === "/console/release" || url.pathname === "/console-release") && req.method === "POST") {
      if (!who || who.account.role !== "teacher") return send(403, page("Not yours", notice("That screen is the teacher's.")));
      const form = await body(req);
      const accountId = String(form.account || "");
      if (!accountId) return send(400, page("Console", notice("Choose a reader before releasing a device.")));
      const sections = await store.sectionsFor(who.account.id);
      const members = (await Promise.all(sections.map((section) => store.accountsInSection(section.id)))).flat();
      if (!members.some((member) => member.id === accountId)) {
        return send(403, page("Not yours", notice("That reader is not in one of your groups.")));
      }
      await store.releaseHeldDevices(accountId);
      await logEvent({ kind: "release", accountId });
      return send(303, "", { Location: "console" });
    }

    // the teacher's own copy of everything, as one file
    if (url.pathname === "/export-json" && req.method === "GET") {
      if (!who || who.account.role !== "teacher") return json(401, { ok: false });
      const sections = await store.sectionsFor(who.account.id);
      const chosen = sections.find((section) => section.id === url.searchParams.get("section")) ?? sections[0] ?? null;
      const members = chosen ? await store.accountsInSection(chosen.id) : [];
      const ids = members.map((member) => member.id);
      const [stats, reading, notes, assignments, messages, shared] = await Promise.all([
        store.participationFor(ids),
        store.allReading(),
        ids.length
          ? store.restAll(`/notes?account_id=in.(${ids.map(encodeURIComponent).join(",")})&deleted_at=is.null&shared=eq.true&held_at=is.null&select=account_id,unit,from_word,to_word,quote,body,tag,subtype,shared,created_at&limit=1000`)
          : [],
        chosen ? assignmentRows(chosen.id) : [],
        chosen ? store.allChatFor([chosen.id]) : [],
        store.allSharedNotesFor(ids),
      ]);
      const statById = new Map(stats.map((row) => [row.accountId, row]));
      const readingBy = new Map();
      for (const row of reading) {
        if (!ids.includes(row.account_id)) continue;
        readingBy.set(row.account_id, [...(readingBy.get(row.account_id) || []), { unit: row.unit, leaf: row.leaf, seconds: row.seconds, lastBeat: row.last_beat }]);
      }
      const notesBy = new Map();
      for (const row of notes) {
        if (!ids.includes(row.account_id)) continue;
        notesBy.set(row.account_id, [...(notesBy.get(row.account_id) || []), {
          unit: row.unit, quote: row.quote, body: row.body, tag: row.tag, subtype: row.subtype || "", shared: Boolean(row.shared), createdAt: row.created_at,
        }]);
      }
      const payload = {
        exportedAt: new Date().toISOString(),
        class: chosen ? { id: chosen.id, name: chosen.name, classCode: classCodeFor(chosen.id) } : null,
        pupils: members.map((member) => ({
          id: member.id,
          code: openCode(member.code_sealed) || null,
          penName: member.pen_name || null,
          blocks: statById.get(member.id)?.blocks || 0,
          seconds: Math.round(statById.get(member.id)?.seconds || 0),
          notesWritten: (notesBy.get(member.id) || []).length,
          reading: readingBy.get(member.id) || [],
          notes: notesBy.get(member.id) || [],
        })),
        assignments: assignments.map((row) => ({ text: row.unit, book: row.book, due: row.due_on, note: row.note })),
        sharedNotes: shared.map((row) => ({ penName: row.penName, unit: row.unit, body: row.body, quote: row.quote, tag: row.tag, subtype: row.subtype || "" })),
        messages: messages.map((row) => ({ penName: row.penName, book: row.book, body: row.body, at: row.at })),
      };
      return send(200, JSON.stringify(payload, null, 2), {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="jollimo-${(chosen ? chosen.name : "class").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.json"`,
      });
    }

    if (url.pathname === "/social" && req.method === "GET") {
      if (!who) return send(303, "", { Location: "login" });
      if (who.account.role !== "teacher") return send(403, page("Not yours", notice("That screen is the teacher's.")));
      const sections = await store.sectionsFor(who.account.id);
      const chosen = sections.find((section) => section.id === url.searchParams.get("section")) ?? sections[0] ?? null;
      const members = chosen ? await store.accountsInSection(chosen.id) : [];
      const ids = members.map((row) => row.id);
      const [stats, shared] = await Promise.all([
        store.participationFor(ids),
        store.allSharedNotesFor(ids),
      ]);
      const byId = new Map(members.map((row) => [row.id, row.pen_name || row.id.slice(0, 6)]));
      const byCode = new Map(members.map((row) => [row.id, openCode(row.code_sealed) || ""]));
      const board = stats
        .map((row) => {
          const minutes = Math.round(row.seconds / 60);
          return {
            id: row.accountId,
            penName: byId.get(row.accountId) || "a reader",
            code: byCode.get(row.accountId) || "",
            blocks: row.blocks,
            minutes,
            minutesLabel: minutes > 0 ? String(minutes) : row.seconds > 0 ? "under 1" : "0",
            notes: row.notes,
          };
        })
        .sort((a, b) => b.blocks - a.blocks)
        .slice(0, 40);
      const bookTitle = (unit) => BOOK_TITLES[String(unit || "").split("::")[0]] || "";
      return send(200, page("The class", socialView(
        board,
        shared.map((note) => ({ ...note, where: bookTitle(note.unit), pasteCue: pasteCue(note.paste_meta) })),
        chosen?.name,
      )));
    }

    if (url.pathname === "/social-delete" && req.method === "POST") {
      if (!who || who.account.role !== "teacher") return send(403, page("Not yours", notice("That screen is the teacher's.")));
      const form = await body(req);
      const kind = String(form.kind || "");
      const id = String(form.id || "");
      if (kind === "note" && id) {
        const rows = /^[0-9a-f-]{36}$/i.test(id)
          ? await store.restCall(`/notes?id=eq.${encodeURIComponent(id)}&deleted_at=is.null&select=id,account_id&limit=1`).catch(() => [])
          : [];
        const note = rows[0];
        if (!note) return send(404, page("No such note", notice("That note is not available.")));
        if (!(await viewerCanAccessNote(note))) return send(403, page("Not yours", notice("That note is not from one of your classes.")));
        await store.restCall(`/notes?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: { deleted_at: new Date().toISOString(), shared: false } });
      }
      await logEvent({ kind: "moderated", accountId: who.account.id, meta: { kind, id } });
      return send(303, "", { Location: "social" });
    }

    if (url.pathname === "/social" && req.method === "DELETE") {
      if (!who || who.account.role !== "teacher") return json(403, { ok: false });
      const kind = url.searchParams.get("kind") || "";
      const id = url.searchParams.get("id") || "";
      if (kind === "note" && id) {
        const rows = /^[0-9a-f-]{36}$/i.test(id)
          ? await store.restCall(`/notes?id=eq.${encodeURIComponent(id)}&deleted_at=is.null&select=id,account_id&limit=1`).catch(() => [])
          : [];
        const note = rows[0];
        if (!note) return json(404, { ok: false, error: "That note is not available." });
        if (!(await viewerCanAccessNote(note))) return json(403, { ok: false, error: "That note is not from one of your classes." });
        await store.restCall(`/notes?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: { deleted_at: new Date().toISOString(), shared: false } });
      }
      await logEvent({ kind: "moderated", accountId: who.account.id, meta: { kind, id } });
      return json(200, { ok: true });
    }

    if (url.pathname === "/telemetry") {
      if (!who) return send(303, "", { Location: "login" });
      if (who.account.role !== "teacher") return send(403, page("Not yours", notice("That screen is the teacher's.")));
      const sections = await store.sectionsFor(who.account.id);
      const chosen = sections.find((section) => section.id === url.searchParams.get("section")) ?? sections[0] ?? null;
      return send(200, page("Telemetry", telemetryView({ ...(await telemetry(chosen?.id ?? null)), sections, chosen })));
    }

    if (url.pathname === "/qwen-status" && req.method === "GET") {
      if (!who || who.account.role !== "teacher") return json(403, { ok: false });
      await configureQwenFromStore();
      const probe = await qwenProbe();
      return json(200, { ok: true, enabled: modelEnabled(), probe });
    }

    if (url.pathname === "/export.csv") {
      if (!who) return send(303, "", { Location: "login" });
      if (who.account.role !== "teacher") return send(403, page("Not yours", notice("That screen is the teacher's.")));
      const mySections = await store.sectionsFor(who.account.id);
      const requestedSection = url.searchParams.get("section");
      const sectionForCsv = requestedSection
        ? mySections.find((section) => section.id === requestedSection)
        : mySections[0] ?? null;
      if (requestedSection && !sectionForCsv) return send(403, page("Not yours", notice("That group is not one of yours.")));
      if (!sectionForCsv) return send(400, page("Console", notice("Make a reading group before downloading data.")));

      const weeksWanted = Math.max(1, Math.min(52, Number(url.searchParams.get("weeks") || 12)));
      const mondayOf = (date) => {
        const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
        d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
        return d;
      };
      const isoDate = (date) => date.toISOString().slice(0, 10);
      const thisMonday = mondayOf(new Date());
      const weeks = [];
      for (let index = weeksWanted - 1; index >= 0; index -= 1) {
        const start = new Date(thisMonday);
        start.setUTCDate(start.getUTCDate() - index * 7);
        const end = new Date(start);
        end.setUTCDate(end.getUTCDate() + 6);
        weeks.push({ start, end, key: isoDate(start) });
      }
      const since = weeks[0].start.toISOString();
      const accounts = await store.accountsInSection(sectionForCsv.id);
      const ids = accounts.map((account) => account.id);
      const fetchAll = async (path) => {
        const rows = [];
        for (let offset = 0; ; offset += 1000) {
          const pageRows = await store.restCall(`${path}&limit=1000&offset=${offset}`).catch(() => []);
          rows.push(...pageRows);
          if (pageRows.length < 1000) break;
        }
        return rows;
      };
      const eventRows = ids.length ? await fetchAll(`/events?kind=eq.beat&account_id=in.(${ids.map(encodeURIComponent).join(",")})&at=gte.${encodeURIComponent(since)}&select=account_id,unit,seconds,at&order=at.asc`) : [];
      const noteRows = ids.length ? await fetchAll(`/notes?account_id=in.(${ids.map(encodeURIComponent).join(",")})&created_at=gte.${encodeURIComponent(since)}&deleted_at=is.null&select=account_id,unit,created_at&order=created_at.asc`) : [];
      const weekKeys = new Set(weeks.map((week) => week.key));
      const stats = new Map();
      const statFor = (accountId, weekKey) => {
        const key = `${accountId}|${weekKey}`;
        if (!stats.has(key)) stats.set(key, { seconds: 0, days: new Set(), units: new Set(), notes: 0, last: null });
        return stats.get(key);
      };
      for (const event of eventRows) {
        if (!event.at || !ids.includes(event.account_id)) continue;
        const weekKey = isoDate(mondayOf(new Date(event.at)));
        if (!weekKeys.has(weekKey)) continue;
        const stat = statFor(event.account_id, weekKey);
        stat.seconds += Number(event.seconds) || 0;
        stat.days.add(event.at.slice(0, 10));
        if (event.unit) stat.units.add(event.unit);
        if (!stat.last || event.at > stat.last) stat.last = event.at;
      }
      for (const note of noteRows) {
        if (!note.created_at || !ids.includes(note.account_id)) continue;
        const weekKey = isoDate(mondayOf(new Date(note.created_at)));
        if (!weekKeys.has(weekKey)) continue;
        const stat = statFor(note.account_id, weekKey);
        stat.notes += 1;
        if (!stat.last || note.created_at > stat.last) stat.last = note.created_at;
      }
      const csvCell = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
      const lines = [["week_start","week_end","section","reader_code","pen_name","reading_minutes","active_days","reading_units","notes_written","last_read","week_group_minutes"].map(csvCell).join(",")];
      for (const week of weeks) {
        const groupMinutes = accounts.reduce((sum, account) => sum + (stats.get(`${account.id}|${week.key}`)?.seconds || 0), 0) / 60;
        for (const account of accounts) {
          const stat = stats.get(`${account.id}|${week.key}`) || { seconds: 0, days: new Set(), units: new Set(), notes: 0, last: null };
          lines.push([
            week.key,
            isoDate(week.end),
            sectionForCsv.name,
            openCode(account.code_sealed) || "",
            account.pen_name || "",
            (stat.seconds / 60).toFixed(1),
            stat.days.size,
            stat.units.size,
            stat.notes,
            stat.last || "",
            groupMinutes.toFixed(1),
          ].map(csvCell).join(","));
        }
      }
      const csv = "\uFEFF" + lines.join("\n");
      res.writeHead(200, {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="jollimo-weekly-reading-${isoDate(thisMonday)}.csv"`,
      });
      return res.end(csv);
    }
    if (url.pathname === "/tokens" || url.pathname === "/slips") {
      if (!who || who.account.role !== "teacher") return send(403, page("Not yours", notice("That screen is the teacher's.")));
      if (who.account.active === false) return send(403, page("Not yours", notice("This account is closed.")));
      const sections = await store.sectionsFor(who.account.id);
      const chosen = sections.find((section) => section.id === url.searchParams.get("section")) ?? sections[0] ?? null;
      if (req.method === "POST" && chosen) {
        const form = await body(req);
        const count = Math.max(1, Math.min(60, Number(form.count || 10)));
        const issued = [];
        for (let i = 0; i < count; i += 1) {
          const code = await mintPupilCode();
        const pupil = await store.createAccount({
          identifier: identifierFor(code),
          codeSealed: sealCode(code),
          passwordHash: store.LOCKED,
          role: "pupil",
          penName: await generatePenName(),
        });
          await store.addMembership({ sectionId: chosen.id, accountId: pupil.id });
          const token = enrolmentCode();
          await store.createSectionToken({
            tokenHash: hashToken(token),
            sectionId: chosen.id,
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
            accountId: pupil.id,
          });
          issued.push({ code, token, claimed: false });
        }
        return send(200, page("Slips", slipsView({ sections, chosen, issued, existing: await slipsForView(chosen.id) })));
      }
      return send(200, page("Slips", slipsView({ sections, chosen, issued: [], existing: chosen ? await slipsForView(chosen.id) : [] })));
    }

      // ---------------------------------------------------------------- homework (HOMEWORK)
      if (url.pathname === "/assign" && req.method === "POST") {
        if (!who || who.account.role !== "teacher") return send(303, "", { Location: "login" });
        const form = await body(req);
        const sectionId = String(form.section || "");
        const target = String(form.target || "");
        const [requestedBook, ...rest] = target.split("::");
        const book = requestedBook || "";
        const ordinalPart = rest.length >= 2 && /^\d+$/.test(rest[0]) ? rest[0] : "";
        const requestedTitle = ordinalPart ? rest.slice(1).join("::") : rest.join("::");
        const work = CATALOGUE.find((entry) => entry.slug === book);
        const candidates = work
          ? work.units.filter((unit, index) => ordinalPart ? String(unit.index || index + 1) === ordinalPart : unit.title === requestedTitle)
          : [];
        if (!work || candidates.length !== 1) {
          return send(400, page("Console", notice("That assignment did not make sense. Pick a text unit from the catalogue and try again.")));
        }
        const chosenUnit = candidates[0];
        const chosenOrdinal = chosenUnit.index || work.units.indexOf(chosenUnit) + 1;
        const unit = chosenUnit.title;
        const unitKey = `${work.slug}::${chosenOrdinal}`;
        // A legacy null-key row may only join the identity by title when that
        // title is unique in the work. For duplicate titles, unit_key is the
        // only safe identity (otherwise a new ordinal would hijack the old row).
        const titleCount = work.units.filter((unit) => unit.title === chosenUnit.title).length;
        const identityFilter = titleCount === 1
          ? `or=(unit_key.eq.${encodeURIComponent(unitKey)},and(unit_key.is.null,unit.eq.${encodeURIComponent(unit)}))`
          : `unit_key=eq.${encodeURIComponent(unitKey)}`;
        const due = String(form.due || "").slice(0, 10) || null;
        const noteText = String(form.note || "").slice(0, 300);
        const passage = String(form.passage || "").trim().slice(0, 500);
        const note = [passage ? `Selected passage: “${passage}”` : "", noteText].filter(Boolean).join(" — ").slice(0, 500);
        const sections = await store.sectionsFor(who.account.id);
        if (!sections.some((section) => section.id === sectionId) || !book || !unit) {
          return send(400, page("Console", notice("That assignment did not make sense. Pick a text and try again.")));
        }
        // (section, book, unit) is the assignment identity while active. A new
        // due date or note corrects that row in place instead of archiving the
        // newly inserted one and keeping the stale date.
        const already = await store.restCall(`/assignments?section_id=eq.${encodeURIComponent(sectionId)}&book=eq.${encodeURIComponent(book)}&archived=is.false&${identityFilter}&select=id,due_on,note,created_at&order=created_at.asc,id.asc&limit=10`).catch(() => []);
        if (already.length) {
          const existing = already[0];
          const changed = String(existing.due_on || "") !== String(due || "") || String(existing.note || "") !== String(note || "");
          for (const row of already.slice(1)) {
            await store.restCall(`/assignments?id=eq.${encodeURIComponent(row.id)}`, { method: "PATCH", body: { archived: true } }).catch(() => {});
          }
          if (changed) {
            await store.restCall(`/assignments?id=eq.${encodeURIComponent(existing.id)}`, { method: "PATCH", body: { due_on: due, note, unit_key: unitKey, created_by: who.account.id } });
          }
          if (changed) {
            const readers = await store.accountsInSection(sectionId);
            const href = await assignmentReaderHref(book, unit, unitKey);
            await Promise.all(readers.map((reader) => notify({
              accountId: reader.id,
              kind: "assignment",
              sectionId,
              actorId: who.account.id,
              targetUrl: href,
              preview: `Reading updated: ${unit}`,
            })));
          }
          return send(303, "", { Location: `console?section=${sectionId}` });
        }
        try {
          const inserted = await store.restCall("/assignments", {
            method: "POST",
            prefer: "return=representation",
            body: { section_id: sectionId, book, unit, unit_key: unitKey, due_on: due, note, created_by: who.account.id },
          });
          if (!Array.isArray(inserted) || !inserted[0]) {
            return send(303, "", { Location: `console?section=${sectionId}` });
          }
          const readers = await store.accountsInSection(sectionId);
          const href = await assignmentReaderHref(book, unit, unitKey);
          await Promise.all(readers.map((reader) => notify({
            accountId: reader.id,
            kind: "assignment",
            sectionId,
            actorId: who.account.id,
            targetUrl: href,
            preview: `New reading set: ${unit}`,
          })));
        } catch (error) {
          if (/23505|duplicate key|409/i.test(String(error?.message || ""))) {
            // Another request won the unique active-assignment index; apply
            // the same in-place correction it would have applied.
            const raced = await store.restCall(`/assignments?section_id=eq.${encodeURIComponent(sectionId)}&book=eq.${encodeURIComponent(book)}&archived=is.false&${identityFilter}&select=id,due_on,note&order=created_at.asc,id.asc&limit=1`).catch(() => []);
            if (raced[0] && (String(raced[0].due_on || "") !== String(due || "") || String(raced[0].note || "") !== String(note || ""))) {
              await store.restCall(`/assignments?id=eq.${encodeURIComponent(raced[0].id)}`, { method: "PATCH", body: { due_on: due, note, unit_key: unitKey, created_by: who.account.id } }).catch(() => {});
            }
            return send(303, "", { Location: `console?section=${sectionId}` });
          }
          return send(500, page("Console", notice("The assignments table is not there yet. Paste door/schema-assignments.sql and try again.")));
        }
        return send(303, "", { Location: `console?section=${sectionId}` });
      }

      if (url.pathname === "/assign-archive" && req.method === "POST") {
        if (!who || who.account.role !== "teacher") return send(303, "", { Location: "login" });
        const form = await body(req);
        const id = String(form.id || "");
        let sectionId = String(form.section || "");
        const rows = /^[0-9a-f-]{36}$/i.test(id)
          ? await store.restCall(`/assignments?id=eq.${encodeURIComponent(id)}&select=id,section_id&limit=1`).catch(() => [])
          : [];
        const assignment = rows[0];
        if (!assignment) return send(404, page("No such assignment", notice("That assignment is not available.")));
        const owned = isOperator(who.account) || (await store.sectionsFor(who.account.id)).some((section) => section.id === assignment.section_id);
        if (!owned) return send(404, page("No such assignment", notice("That assignment is not in one of your classes.")));
        sectionId = assignment.section_id || sectionId;
        try {
          await store.restCall(`/assignments?id=eq.${id}`, { method: "PATCH", body: { archived: true } });
        } catch {}
        return send(303, "", { Location: `console?section=${sectionId}` });
      }

      if (url.pathname === "/assignments" && req.method === "GET") {
        if (!who || who.account.role !== "pupil") return json(401, { ok: false });
        const list = await pupilAssignments(who.account.id);
        return json(200, { ok: true, assignments: list });
      }

    if (url.pathname === "/catalogue-search" && req.method === "GET") {
      if (!who) return json(401, { ok: false, error: "Sign in first." });
      const terms = String(url.searchParams.get("q") || "").toLowerCase().trim().split(/\s+/).filter(Boolean);
      if (!terms.length) return json(200, { ok: true, results: [] });
      const results = [];
      for (const book of CATALOGUE) {
        for (const [unitIndex, unit] of (book.units || []).entries()) {
          const haystack = `${book.title} ${book.author} ${unit.title}`.toLowerCase();
          if (!terms.every((term) => haystack.includes(term))) continue;
          results.push({ value: `${book.slug}::${unit.index || unitIndex + 1}::${unit.title}`, title: book.title, author: book.author, unit: unit.title });
          if (results.length >= 40) break;
        }
        if (results.length >= 40) break;
      }
      return json(200, { ok: true, results });
    }

    if (url.pathname === "/console") {
      if (!who) return send(303, "", { Location: "login" });
      if (who.account.role !== "teacher") return send(403, page("Not yours", notice("That screen is the teacher's.")));
      const heldAccounts = new Set(await store.heldDeviceAccountIds());
      const sections = await store.sectionsFor(who.account.id);
      const chosen = sections.find((section) => section.id === url.searchParams.get("section")) ?? sections[0] ?? null;
      const homework = await assignmentsWithCounts(chosen?.id ?? null);
      const pendingDeletions = await pendingRequests(sections.map((section) => section.id));
      const [baseRows, habits] = chosen ? await Promise.all([classRows(chosen.id), habitTrend(chosen.id)]) : [[], null];
      const memberIds = new Set(baseRows.map((row) => row.id));
      const memberFilter = [...memberIds].map((id) => encodeURIComponent(id)).join(",");
      const claimRows = chosen && memberFilter
        ? await store.restCall(`/notes?tag=like.${encodeURIComponent(`claim:${chosen.id}:%`)}&account_id=in.(${memberFilter})&deleted_at=is.null&select=id,tag,body,unit,created_at,account_id&order=created_at.desc&limit=500`).catch(() => [])
        : [];
      const challengeRows = chosen && memberFilter
        ? await store.restCall(`/notes?tag=like.${encodeURIComponent(`challenge:${chosen.id}:%`)}&account_id=in.(${memberFilter})&deleted_at=is.null&select=id,tag,body,unit,created_at,account_id&order=created_at.desc&limit=500`).catch(() => [])
        : [];
      const checkpointRows = chosen ? await checkpointsForSection(chosen.id) : [];
      const rows = baseRows.map((row) => ({ ...row, habit: habits?.people.get(row.id) || null, held: heldAccounts.has(row.id) }));
      const held = rows.filter((row) => row.held).length;
      const reviews = {
        checkpoints: checkpointRows.filter((row) => !row.judgment).length,
        claims: claimRows.length,
        readNoNote: rows.filter((row) => row.flag === "read, no note").length,
      };
      const requestedView = url.searchParams.get("view");
      const view = ["today", "people", "reading"].includes(requestedView) ? requestedView : "today";
      const requestedShow = url.searchParams.get("show");
      const show = ["all", "reading now", "read, no note", "not started"].includes(requestedShow) ? requestedShow : "all";
      const catalogue = (await import("./catalogue.mjs")).CATALOGUE;
      const preset = String(url.searchParams.get("set") || "");
      const passage = String(url.searchParams.get("passage") || "").slice(0, 500);
      return send(200, page("Console", consoleView(rows, held, { sections, chosen, view, show, reviews, classCode: chosen ? classCodeFor(chosen.id) : "", assignments: homework, pendingDeletions, habitGroup: habits?.group || null, claimActivity: { claims: claimRows.filter((row) => memberIds.has(row.account_id)), challenges: challengeRows.filter((row) => memberIds.has(row.account_id)) }, catalogue, preset, passage, operator: isOperator(who.account), error: url.searchParams.get("error") || "", notice: url.searchParams.get("notice") || "" })));
    }

    if (url.pathname === "/reader-archive" && req.method === "POST") {
      if (!who || who.account.role !== "teacher") return send(403, page("Not yours", notice("That screen is the teacher's.")));
      const form = await body(req);
      const target = await store.findAccountById(String(form.account || ""));
      if (!target || target.role !== "pupil") return send(404, page("No such reader", notice("That reader is not in your Club.")));
      const operator = isOperator(who.account);
      const [targets, owned] = await Promise.all([store.sectionsForPupil(target.id).catch(() => []), store.sectionsFor(who.account.id).catch(() => [])]);
      const sharedSections = targets.filter((section) => owned.some((mine) => mine.id === section.id));
      if (!sharedSections.length && !operator) return send(404, page("No such reader", notice("That reader is not in your Club.")));
      if (target.active === false || target.archived_at) return send(303, "", { Location: `/reader-record?id=${encodeURIComponent(target.id)}&error=${encodeURIComponent("That reader is already archived or inactive.")}` });
      const expected = String(openCode(target.code_sealed) || target.pen_name || "Reader").trim();
      if (String(form.confirm || "").trim() !== expected) {
        return send(303, "", { Location: `/reader-record?id=${encodeURIComponent(target.id)}&error=${encodeURIComponent("Reader code did not match. Nothing was archived.")}` });
      }
      const now = new Date().toISOString();
      if (operator) {
        await store.restCall(`/accounts?id=eq.${encodeURIComponent(target.id)}`, { method: "PATCH", body: { active: false, archived_at: now, archived_by: who.account.id } });
        await store.restCall(`/section_memberships?account_id=eq.${encodeURIComponent(target.id)}&ended_at=is.null`, { method: "PATCH", body: { ended_at: now } }).catch(() => {});
        await store.restCall(`/sessions?account_id=eq.${encodeURIComponent(target.id)}`, { method: "DELETE" }).catch(() => {});
        await store.restCall(`/devices?account_id=eq.${encodeURIComponent(target.id)}`, { method: "DELETE" }).catch(() => {});
      } else {
        // A teacher can remove a pupil only from the clubs they own; the
        // account and the pupil's other classes remain untouched.
        for (const section of sharedSections) {
          await store.endMembership(section.id, target.id);
          store.invalidateSectionMembers(section.id);
        }
      }
      const shared = sharedSections[0] || null;
      await logEvent({ kind: operator ? "reader-archived" : "reader-removed-from-club", accountId: who.account.id, meta: { reader: target.id, club: shared?.id || null } });
      const destination = shared ? `/console?section=${encodeURIComponent(shared.id)}` : "/operator";
      const message = operator
        ? "Archived the reader “" + expected + "”. Their reading and annotations were kept."
        : "Removed the reader “" + expected + "” from your Club. Their account and other classes were not changed.";
      return send(303, "", { Location: `${destination}${destination.includes("?") ? "&" : "?"}notice=${encodeURIComponent(message)}` });
    }

    if (url.pathname === "/reader" && req.method === "GET") {
      if (!who) return send(303, "", { Location: "login" });
      const id = String(url.searchParams.get("id") || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
        return send(404, page("No such reader", notice("That link is not a reader. Ask the console for a fresh one.")));
      }
      const account = await store.findAccountById(id);
      if (!account || account.role !== "pupil" || account.active === false) return send(404, page("No such reader", notice("That reader is not in this class.")));
      const theirs = await store.sectionsForPupil(account.id).catch(() => []);
      let sharedSection = null;
      if (isOperator(who.account)) {
        sharedSection = theirs[0] || null;
      } else if (who.account.role === "teacher") {
        const mine = await store.sectionsFor(who.account.id).catch(() => []);
        sharedSection = theirs.find((section) => mine.some((mySection) => mySection.id === section.id)) || null;
        if (!sharedSection) return send(404, page("No such reader", notice("That reader is not in your class.")));
      } else {
        const mine = await store.sectionsForPupil(who.account.id).catch(() => []);
        sharedSection = theirs.find((section) => mine.some((mySection) => mySection.id === section.id)) || null;
        if (!sharedSection) return send(404, page("No such reader", notice("That reader is not in your class.")));
      }
      const [standing, sharedNotes, profile] = await Promise.all([
        standingForIds([account.id]),
        store.topSharedNotesFor(account.id).catch(() => []),
        profileOf(account.id).catch(() => ({ books: [], notes: [] })),
      ]);
      const comments = sharedNotes.filter((note) => !isClaimTag(note.tag) && !isDebateTag(note.tag) && !isCheckpointTag(note.tag) && !String(note.tag || "").startsWith("claim-verdict:"));
      const publicBooks = profile.books.slice(0, 6).map((book) => ({
        slug: book.book,
        title: book.title,
        author: book.author,
        chapters: book.chaptersStarted,
        notes: book.notes,
      }));
      const sharedProfileNotes = profile.notes.filter((note) => note.shared && !isClaimTag(note.tag) && !isDebateTag(note.tag) && !isCheckpointTag(note.tag) && !String(note.tag || "").startsWith("claim-verdict:"));
      const sharedIds = sharedProfileNotes.map((note) => note.id);
      const helpfulVotes = sharedIds.length
        ? await store.restAll(`/votes?note_id=in.(${sharedIds.map(encodeURIComponent).join(",")})&value=eq.1&select=note_id&limit=5000`).catch(() => [])
        : [];
      return send(200, page(`Reader · ${account.pen_name || "reader"}`, publicReaderView({
        person: account,
        section: sharedSection?.name || "",
        standing: standing[0],
        notes: comments,
        books: publicBooks,
        stats: {
          booksOpened: profile.books.length,
          chaptersStarted: profile.books.reduce((sum, book) => sum + Number(book.chaptersStarted || 0), 0),
          sharedNotes: sharedProfileNotes.length,
          helpful: helpfulVotes.length,
        },
      }), { wide: true, noindex: true }));
    }

    if (url.pathname === "/reader-record" || (url.pathname.startsWith("/console/") && url.pathname !== "/console/release")) {
      if (!who) return send(303, "", { Location: "login" });
      if (who.account.role !== "teacher" && !isOperator(who.account)) return send(403, page("Not yours", notice("That screen is the teacher's.")));
      const id = url.pathname === "/reader-record" ? String(url.searchParams.get("id") || "") : url.pathname.split("/").pop();
        // a malformed id must be a 404, not a Postgres cast error
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
          return send(404, page("No such reader", notice("That link is not a reader. Ask the console for a fresh one.")));
        }
      const account = await store.findAccountById(id);
      if (!account) return send(404, page("No such reader", notice("That reader is not in this class.")));

      const sectionIds = await mySectionIds();
      const memberships = await store.restCall(`/section_memberships?account_id=eq.${encodeURIComponent(account.id)}&ended_at=is.null&select=section_id,started_at`).catch(() => []);
      const allowed = isOperator(who.account) || memberships.some((row) => sectionIds.includes(row.section_id));
      if (!allowed) return send(404, page("No such reader", notice("That reader is not in your group.")));

      const weekStartIso = new Date(Date.now() - 7 * 86400000).toISOString();
      const shanghaiNow = new Date(Date.now() + 8 * 3600000);
      const todayStartIso = new Date(Date.UTC(shanghaiNow.getUTCFullYear(), shanghaiNow.getUTCMonth(), shanghaiNow.getUTCDate()) - 8 * 3600000).toISOString();
      const [reading, notes, shelf, events, allSections, weekBeatEvents] = await Promise.all([
        store.restCall(`/reading?account_id=eq.${encodeURIComponent(account.id)}&select=unit,leaf,seconds,last_beat&limit=500`).catch(() => []),
        store.restCall(`/notes?account_id=eq.${encodeURIComponent(account.id)}&deleted_at=is.null&shared=eq.true&held_at=is.null&select=*&order=created_at.desc&limit=200`).catch(() => []),
        shelfBooksFor(account.id),
        store.restCall(`/events?account_id=eq.${encodeURIComponent(account.id)}&kind=neq.beat&select=kind,unit,at,meta&order=at.desc&limit=20`).catch(() => []),
        store.restCall(`/sections?id=in.(${memberships.map((row) => row.section_id).join(",") || "00000000-0000-0000-0000-000000000000"})&select=id,name`).catch(() => []),
        store.restAll(`/events?account_id=eq.${encodeURIComponent(account.id)}&kind=eq.beat&at=gte.${encodeURIComponent(weekStartIso)}&select=seconds,at&order=id.asc`).catch(() => []),
      ]);

      const prettyNotes = notes.map((note) => {
        const parts = String(note.unit || "").split("::");
        const bookTitle = BOOK_TITLES[parts[0]] || parts[0];
        const detail = parts.length >= 3 && parts[2] !== bookTitle ? parts.slice(2).join(" · ") : (parts.length === 2 ? parts[1] : "");
        const where = detail ? `${bookTitle} · ${detail}` : bookTitle || "a book";
        return { ...note, where, pasteCue: pasteCue(note.paste_meta) };
      });

      const perUnit = new Map();
      let totalSeconds = 0;
      let lastSeen = null;
      for (const row of reading) {
        const entry = perUnit.get(row.unit) || { unit: row.unit, seconds: 0, leaves: new Set(), lastBeat: null };
        perUnit.set(row.unit, entry);
        entry.seconds += Number(row.seconds || 0);
        entry.leaves.add(row.leaf);
        if (row.last_beat && (!entry.lastBeat || row.last_beat > entry.lastBeat)) entry.lastBeat = row.last_beat;
        if (row.last_beat && (!lastSeen || row.last_beat > lastSeen)) lastSeen = row.last_beat;
        totalSeconds += Number(row.seconds || 0);
      }
      // Period minutes come from beat events in the period, never from the
      // lifetime total of a unit that happened to be touched again.
      const weekSeconds = Math.round(weekBeatEvents.reduce((sum, event) => sum + Number(event.seconds || 0), 0));
      const todaySeconds = Math.round(weekBeatEvents.filter((event) => String(event.at || "") >= todayStartIso).reduce((sum, event) => sum + Number(event.seconds || 0), 0));
      const units = [...perUnit.values()].map((entry) => {
        const label = cockpitLabel(entry.unit);
        const recent = entry.lastBeat && Date.now() - new Date(entry.lastBeat).getTime() < 15 * 60000;
        return { unit: entry.unit, label: `${label.book}${label.unit ? " · " + label.unit : ""}`, state: recent ? "reading now" : "opened", leaves: entry.leaves.size, cleared: entry.leaves.size, remaining: 0, seconds: entry.seconds };
      }).sort((a, b) => b.seconds - a.seconds);

      const noteIds = prettyNotes.filter((note) => !note.parent_id).map((note) => note.id);
      const replyRows = noteIds.length
        ? await store.restCall(`/notes?parent_id=in.(${noteIds.map(encodeURIComponent).join(",")})&deleted_at=is.null&select=id,parent_id,account_id,body,created_at,paste_meta&order=created_at&limit=500`).catch(() => [])
        : [];
      const replyAuthorIds = [...new Set(replyRows.map((row) => row.account_id).filter(Boolean))];
      const replyAuthors = replyAuthorIds.length
        ? await store.restCall(`/accounts?id=in.(${replyAuthorIds.map(encodeURIComponent).join(",")})&select=id,pen_name`).catch(() => [])
        : [];
      const replyNames = new Map(replyAuthors.map((author) => [author.id, author.pen_name || "a reader"]));
      const repliesByNote = {};
      for (const row of replyRows) {
        (repliesByNote[row.parent_id] = repliesByNote[row.parent_id] || []).push({
          ...row,
          penName: replyNames.get(row.account_id) || "a reader",
          pasteCue: pasteCue(row.paste_meta),
        });
      }
      const section = allSections.find((row) => memberships.some((member) => member.section_id === row.id));
      const data = {
        id: account.id,
        code: openCode(account.code_sealed) || "—",
        penName: account.pen_name || "Reader",
        active: account.active !== false,
        archived: Boolean(account.archived_at),
        group: section?.name || "",
        sectionId: section?.id || "",
        noteReplies: repliesByNote,
        memberSince: memberships[0]?.started_at || account.created_at,
        lastSeen,
        totalSeconds, weekSeconds, todaySeconds,
        units, shelf, events, notes: prettyNotes,
        sharedCount: notes.filter((note) => note.shared).length,
        pendingDeletion: await pendingForAccount(account.id),
      };
      await logEvent({ kind: "reader-view", accountId: who.account.id, meta: { reader: account.id } });
      return send(200, page(`Reader · ${account.pen_name || "reader"}`, readerDetailView(data), { wide: true }));
    }

    return send(404, page("Not here", notice("That page does not exist.")));
  } catch (error) {
    console.error("door error:", error.message);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "text/html; charset=utf-8" });
      res.end(page("Something broke", notice("That did not work. Nothing was saved. Try again.")));
    }
  }
}



// ---------------------------------------------------------------- the cockpit's data (COCKPIT)
const COCKPIT_TITLES = {"frankenstein":"Frankenstein","dracula":"Dracula","jekyll":"Dr Jekyll and Mr Hyde","dorian-gray":"The Picture of Dorian Gray","turn-of-the-screw":"The Turn of the Screw","gatsby":"The Great Gatsby","hamlet":"Hamlet","macbeth":"Macbeth","midsummer":"A Midsummer Night's Dream","romeo-and-juliet":"Romeo and Juliet","merchant-of-venice":"The Merchant of Venice","leaves-of-grass":"Leaves of Grass","certain-slant-of-light":"There's a certain Slant of light","anecdote-of-the-jar":"Anecdote of the Jar","nothing-gold-can-stay":"Nothing Gold Can Stay","putting-in-the-seed":"Putting in the Seed","acquainted-with-the-night":"Acquainted with the Night","ozymandias":"Ozymandias","to-his-coy-mistress":"To His Coy Mistress"};

function cockpitLabel(unit) {
  const parts = String(unit || "").split("::").map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) return { book: COCKPIT_TITLES.frankenstein, unit: parts[0] || "" };
  const book = parts.shift();
  const label = CATALOGUE_BY_SLUG.get(book)?.title || COCKPIT_TITLES[book] || book;
  const text = parts.join(" · ");
  return { book: label, unit: text === label ? "" : text };
}

function ago(iso) {
  if (!iso) return "never";
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return minutes + " min ago";
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours + " h ago";
  const days = Math.round(hours / 24);
  return days + " d ago";
}

async function classRows(sectionId = null) {
  const accountsPromise = sectionId ? store.accountsInSection(sectionId) : store.accountsForTeacher();
  const accounts = await accountsPromise;
  const memberIds = accounts.map((account) => account.id);
  const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const memberFilterIds = memberIds.map(encodeURIComponent).join(",");
  const [reading, noteIndex, weekEvents, weekBeats] = await Promise.all([
    store.readingForAccounts(memberIds),
    store.noteIndexForAccounts(memberIds),
    memberFilterIds
      ? store.restAll(`/events?account_id=in.(${memberFilterIds})&kind=eq.note&at=gte.${encodeURIComponent(weekStart)}&select=account_id,meta&limit=5000`).catch(() => [])
      : [],
    memberFilterIds
      ? store.restAll(`/events?account_id=in.(${memberFilterIds})&kind=eq.beat&at=gte.${encodeURIComponent(weekStart)}&select=account_id,seconds&order=id.asc`).catch(() => [])
      : [],
  ]);
  const pastedByAccount = new Map();
  for (const event of weekEvents) {
    if (event.kind !== "note" || !event.meta || !event.meta.pasted) continue;
    pastedByAccount.set(event.account_id, (pastedByAccount.get(event.account_id) || 0) + 1);
  }
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const weekSecondsByAccount = new Map();
  for (const event of weekBeats) {
    weekSecondsByAccount.set(event.account_id, (weekSecondsByAccount.get(event.account_id) || 0) + Number(event.seconds || 0));
  }

  return accounts.map((account) => {
    const mine = reading.filter((row) => row.account_id === account.id);
    const notesMine = noteIndex.filter((note) => note.account_id === account.id);
    const weekSeconds = Math.round(weekSecondsByAccount.get(account.id) || 0);
    const minutes = Math.round(weekSeconds / 60);
    const latest = mine
      .filter((row) => row.last_beat)
      .sort((a, b) => new Date(b.last_beat) - new Date(a.last_beat))[0];
    const now = latest ? cockpitLabel(latest.unit) : null;
    const lastSeen = latest ? ago(latest.last_beat) : "never";
    const live = latest && Date.now() - new Date(latest.last_beat).getTime() < 10 * 60 * 1000;
    const books = new Set(mine.map((row) => String(row.unit).split("::")[0])).size;
    const flag = live ? "reading now" : weekSeconds > 0 ? (minutes >= 2 && notesMine.length === 0 ? "read, no note" : "has read") : "not started";
    return {
      id: account.id,
      code: openCode(account.code_sealed) || "",
      identifier: account.identifier,
      penName: account.pen_name || "",
      minutes,
      minutesLabel: minutes > 0 ? minutes + " min" : weekSeconds > 0 ? "under a minute" : "—",
      notes: notesMine.length,
      pastedNotes: pastedByAccount.get(account.id) || 0,
      shared: notesMine.filter((note) => note.shared).length,
      books,
      now: now ? (now.unit ? now.book + " · " + now.unit : now.book) : "",
      nowUnit: latest ? latest.unit : "",
      lastSeen,
      live: Boolean(live),
      flag,
    };
  });
}
  

// ---------------------------------------------------------------- homework helpers (HOMEWORK)
async function assignmentRows(sectionId) {
  if (!sectionId) return [];
  try {
    return await store.restCall(`/assignments?section_id=eq.${sectionId}&archived=is.false&select=*&order=created_at.desc`);
  } catch {
    return [];
  }
}

async function assignmentsWithCounts(sectionId) {
  const rows = await assignmentRows(sectionId);
  if (!rows.length) return [];
  const seen = new Set();
  const uniqueRows = rows.filter((row) => {
    const key = `${row.book}|${row.unit_key || row.unit}|${row.due_on || ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const members = await store.accountsInSection(sectionId);
  const memberList = members.map((member) => member.id);
  const [reading, notes] = await Promise.all([
    store.readingForAccounts(memberList),
    store.noteIndexForAccounts(memberList),
  ]);
  const memberIds = new Set(members.map((member) => member.id));
  return uniqueRows.map((row) => {
    const starters = new Set(
      reading.filter((r) => unitMatchesAssignment(r.unit, row.book, row.unit, row.unit_key) && (r.seconds || 0) > 0 && memberIds.has(r.account_id)).map((r) => r.account_id),
    );
    const noters = new Set(
      notes.filter((n) => unitMatchesAssignment(n.unit, row.book, row.unit, row.unit_key) && memberIds.has(n.account_id)).map((n) => n.account_id),
    );
    for (const id of noters) starters.add(id);
    const started = starters.size;
    const noted = noters.size;
    return { ...row, total: members.length, started, noted };
  });
}

async function assignmentHref(book, unitTitle, unitKey = "") {
  if (unitKey) {
    const parts = String(unitKey).split("::");
    if (parts[0] === book && /^\d+$/.test(parts[1] || "")) return `/book/${encodeURIComponent(book)}/${parts[1]}/`;
  }
  const { CATALOGUE } = await import("./catalogue.mjs");
  const found = CATALOGUE.find((entry) => entry.slug === book);
  const index = found ? found.units.findIndex((unit) => unit.title === unitTitle) : -1;
  return index === -1 ? `/book/${book}/1/` : `/book/${book}/${index + 1}/`;
}

async function assignmentReaderHref(book, unitTitle, unitKey = "") {
  if (unitKey) {
    const parts = String(unitKey).split("::");
    if (parts[0] === book && /^\d+$/.test(parts[1] || "")) return `/book/${encodeURIComponent(book)}/${parts[1]}/`;
  }
  const { CATALOGUE } = await import("./catalogue.mjs");
  const found = CATALOGUE.find((entry) => entry.slug === book);
  const index = found ? found.units.findIndex((unit) => unit.title === unitTitle) : -1;
  return index === -1 ? `/book/${book}/1/` : `/book/${book}/${index + 1}/`;
}

async function pupilAssignments(accountId) {
  const sections = await store.sectionsForPupil(accountId).catch(() => []);
  const out = [];
  const [reading, notes] = await Promise.all([
    store.restAll(`/reading?account_id=eq.${encodeURIComponent(accountId)}&select=account_id,unit,leaf,seconds,last_beat&limit=5000`).catch(() => []),
    store.restAll(`/notes?account_id=eq.${encodeURIComponent(accountId)}&deleted_at=is.null&select=account_id,unit&limit=5000`).catch(() => []),
  ]);
  for (const section of sections) {
    for (const row of await assignmentRows(section.id)) {
      const mine = reading.filter((r) => r.account_id === accountId && unitMatchesAssignment(r.unit, row.book, row.unit, row.unit_key));
      const myNotes = notes.filter((n) => n.account_id === accountId && unitMatchesAssignment(n.unit, row.book, row.unit, row.unit_key));
      out.push({
        id: row.id,
        book: row.book,
        unit: row.unit,
        unit_key: row.unit_key || null,
        due: row.due_on,
        note: row.note,
        section: section.name,
        href: await assignmentHref(row.book, row.unit, row.unit_key),
        readerHref: await assignmentReaderHref(row.book, row.unit, row.unit_key),
        bookTitle: (await import("./catalogue.mjs")).CATALOGUE.find((entry) => entry.slug === row.book)?.title || row.book,
        started: mine.some((r) => (r.seconds || 0) > 0) || myNotes.length > 0,
        noted: myNotes.length > 0,
      });
    }
  }
  const unique = new Map();
  for (const item of out) {
    const key = `${item.section}|${item.book}|${item.unit_key || item.unit}`;
    const existing = unique.get(key);
    if (!existing) {
      unique.set(key, item);
      continue;
    }
    existing.started = existing.started || item.started;
    existing.noted = existing.noted || item.noted;
    if (!existing.note && item.note) existing.note = item.note;
    if (!existing.due && item.due) existing.due = item.due;
  }
  return [...unique.values()];
}
  

// ---------------------------------------------------------------- field helpers (FIELD)
async function secondsOn(accountId, key) {
  const rows = await store.restCall(`/reading?account_id=eq.${encodeURIComponent(accountId)}&unit=eq.${encodeURIComponent(key)}&select=seconds`).catch(() => []);
  return rows.reduce((sum, row) => sum + Number(row.seconds || 0), 0);
}

async function notesOn(accountId, key) {
  const rows = await store.restCall(`/notes?account_id=eq.${encodeURIComponent(accountId)}&unit=eq.${encodeURIComponent(key)}&deleted_at=is.null&select=id`).catch(() => []);
  return rows.length;
}

function paragraphOf(key, word) {
  const unit = PARAGRAPHS[key];
  if (!unit || !unit.starts.length) return 0;
  let index = 0;
  for (let i = 0; i < unit.starts.length; i += 1) if (Number(word) >= unit.starts[i]) index = i;
  return index;
}

async function fieldFor(account, key, sectionIds) {
  const members = await store.accountsInSections(sectionIds);
  const accountIds = members.map((row) => row.id);
  if (!accountIds.length) return [];
  const book = key.split("::")[0];
  const notes = (await store.sharedNotesFor(accountIds, book)).filter((note) => note.unit === key);
  if (!notes.length) return [];

  let votes = [];
  let voting = true;
  try {
    const ids = notes.map((note) => note.id).join(",");
    votes = await store.restCall(`/votes?note_id=in.(${ids})&select=note_id,voter_id,value,reason,q`);
  } catch {
    voting = false;
  }
  const voterIds = [...new Set(votes.map((vote) => vote.voter_id))];
  const voters = voterIds.length ? await store.restCall(`/accounts?id=in.(${voterIds.join(",")})&select=id,role,pen_name`).catch(() => []) : [];
  const roleById = new Map(voters.map((voter) => [voter.id, voter.role]));
    const penById = new Map(members.map((row) => [row.id, row.pen_name || "a reader"]));
  const myVotes = new Map(votes.filter((vote) => vote.voter_id === account.id).map((vote) => [vote.note_id, Number(vote.value)]));

  const groups = new Map();
  for (const note of notes) {
    const paragraph = paragraphOf(key, note.from_word);
    const list = groups.get(paragraph) || [];
    list.push({
      id: note.id,
      paragraph,
      penName: penById.get(note.account_id) || "a reader",
      body: note.body || "",
      quote: note.quote || "",
      tag: note.tag || "observation",
      subtype: note.subtype || "",
      created: note.created_at,
      from: note.from_word,
      to: note.to_word,
      myVote: myVotes.get(note.id) || 0,
      votes: votes
        .filter((vote) => vote.note_id === note.id)
        .map((vote) => ({ voter: vote.voter_id, value: Number(vote.value), q: Number(vote.q) || 0, role: roleById.get(vote.voter_id) || "pupil", reason: vote.reason || "" })),
    });
    groups.set(paragraph, list);
  }

  return [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([paragraph, comments]) => {
      const field = chooseField(comments, 5);
      return {
        paragraph,
        lead: field.lead,
        visible: field.visible,
        hidden: field.hidden,
        voting,
      };
    });
}
  
