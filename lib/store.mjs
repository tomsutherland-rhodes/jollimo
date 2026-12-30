// THE DOOR 鈥?STORE. One place that knows how to talk to the database.
//
// The tables live in a `door` schema on Supabase. The server authenticates with the service key (the only role granted
// access), and every request names the schema explicitly with Accept-Profile/Content-Profile. Nothing here knows about
// HTTP, cookies or HTML; that is the server's business.

import { readFileSync } from "node:fs";
import { identifierFor } from "./auth.mjs";

const ENV_FILE = process.env.DOOR_ENV_FILE || "C:\\Users\\south\\.dsh\\secrets\\jollimo-retired.env";
let env = [];
try {
  env = readFileSync(ENV_FILE, "utf8").split(/\r?\n/);
} catch {
  env = []; // in production there is no file: the values come from the environment
}
const value = (name) =>
  process.env[name] || (env.find((line) => line.startsWith(`${name}=`)) || "").split("=").slice(1).join("=").trim();

const URL_BASE = value("SUPABASE_URL") || "https://zpfrpugmwmlfehalzhgf.supabase.co";

function serviceKey() {
  const key = value("SUPABASE_SERVICE_ROLE_KEY");
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured. Set it in the environment or DOOR_ENV_FILE.");
  return key;
}

const REST = `${URL_BASE}/rest/v1`;
const SCHEMA = "door";

async function call(path, { method = "GET", body, prefer } = {}) {
  const key = serviceKey();
  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Accept-Profile": SCHEMA,
    "Content-Profile": SCHEMA,
    "Content-Type": "application/json",
  };
  if (prefer) headers.Prefer = prefer;
  const response = await fetch(`${REST}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path} 鈫?${response.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

const q = (value) => encodeURIComponent(value);

// ---------------------------------------------------------------- accounts
export const findAccountByIdentifier = async (identifier) =>
  (await call(`/accounts?identifier=eq.${q(identifier)}&select=*&limit=1`))[0] ?? null;

export const findAccountById = async (id) => (await call(`/accounts?id=eq.${q(id)}&select=*&limit=1`))[0] ?? null;

export const createAccount = async ({ identifier, codeSealed, passwordHash, role, penName = null, provenance = "school", consentBy = null, email = null, emailVerifiedAt = null }) =>
  (
    await call("/accounts", {
      method: "POST",
      body: {
        identifier,
        code_sealed: codeSealed,
        password_hash: passwordHash,
        role,
        pen_name: penName,
        provenance,
        outside_consent_by: consentBy,
        ...(email ? { email: String(email).trim().toLowerCase() } : {}),
        ...(emailVerifiedAt ? { email_verified_at: emailVerifiedAt } : {}),
      },
      prefer: "return=representation",
    })
  )[0];

export const accountsForTeacher = async () => call("/accounts?role=eq.pupil&active=is.true&select=id,identifier,code_sealed,pen_name");

// ---------------------------------------------------------------- devices and sessions
export const findDeviceByToken = async (accountId, tokenHash) =>
  (await call(`/devices?account_id=eq.${q(accountId)}&token_hash=eq.${q(tokenHash)}&select=*&limit=1`))[0] ?? null;

/** A device is "live" if it holds a session created inside the window. */
export const liveDeviceCount = async (accountId, sinceIso) => {
  const sessions = await call(`/sessions?account_id=eq.${q(accountId)}&created_at=gt.${q(sinceIso)}&select=device_id&limit=50`);
  return new Set(sessions.map((row) => row.device_id).filter(Boolean)).size;
};

export const liveDeviceExists = async (accountId, sinceIso) =>
  (await call(`/devices?account_id=eq.${q(accountId)}&held=is.false&select=id`)).length > 0 &&
  (await call(`/sessions?account_id=eq.${q(accountId)}&created_at=gt.${q(sinceIso)}&select=id&limit=1`)).length > 0;

export const createDevice = async ({ accountId, tokenHash, label, held }) =>
  (
    await call("/devices", {
      method: "POST",
      body: { account_id: accountId, token_hash: tokenHash, label, held },
      prefer: "return=representation",
    })
  )[0];

export const createSession = async ({ id, accountId, deviceId, expiresAt }) =>
  call("/sessions", { method: "POST", body: { id, account_id: accountId, device_id: deviceId, expires_at: expiresAt } });

export const findSession = async (id) => (await call(`/sessions?id=eq.${q(id)}&select=*&limit=1`))[0] ?? null;
export const findSessionWithAccount = async (id) => (await call(`/sessions?id=eq.${q(id)}&select=*,accounts(*)&limit=1`))[0] ?? null;

export const deleteSession = async (id) => call(`/sessions?id=eq.${q(id)}`, { method: "DELETE" });

export const heldDevices = async () => (await call("/devices?held=is.true&select=id")).length;

export const heldDeviceAccountIds = async () =>
  [...new Set((await call("/devices?held=is.true&select=account_id&limit=500")).map((row) => row.account_id).filter(Boolean))];

export const releaseDevice = async (id) =>
  call(`/devices?id=eq.${q(id)}`, { method: "PATCH", body: { held: false } });

export const releaseHeldDevices = async (accountId) =>
  call(`/devices?${accountId ? `account_id=eq.${q(accountId)}&` : ""}held=is.true`, {
    method: "PATCH",
    body: { held: false },
  });

// ---------------------------------------------------------------- enrolment tokens
export const findEnrolmentToken = async (tokenHash) =>
  (
    await call(`/enrolment_tokens?token_hash=eq.${q(tokenHash)}&used_at=is.null&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=*&order=expires_at.desc&limit=1`)
  )[0] ?? null;

// Conditional on used_at being null: two simultaneous enrolments cannot both
// spend the same token. Returns true only for the request that won.
export const useEnrolmentToken = async (id, accountId) => {
  const rows = await call(`/enrolment_tokens?id=eq.${q(id)}&used_at=is.null`, {
    method: "PATCH",
    body: { used_at: new Date().toISOString(), account_id: accountId },
    prefer: "return=representation",
  });
  return Array.isArray(rows) && rows.length > 0;
};

export const createEnrolmentToken = async ({ tokenHash, expiresAt, createdBy }) =>
  call("/enrolment_tokens", { method: "POST", body: { token_hash: tokenHash, expires_at: expiresAt, created_by: createdBy } });

// ---------------------------------------------------------------- reading
export const readingFor = async (accountId, unit) =>
  call(`/reading?account_id=eq.${q(accountId)}&unit=eq.${q(unit)}&select=leaf,seconds,last_beat`);

export const readingRow = async (accountId, unit, leaf) =>
  (await call(`/reading?account_id=eq.${q(accountId)}&unit=eq.${q(unit)}&leaf=eq.${leaf}&select=*&limit=1`))[0] ?? null;

export const upsertReading = async ({ accountId, unit, leaf, seconds, lastBeat }) =>
  call("/reading?on_conflict=account_id,unit,leaf", {
    method: "POST",
    body: { account_id: accountId, unit, leaf, seconds, last_beat: lastBeat },
    prefer: "resolution=merge-duplicates,return=minimal",
  });

// ---------------------------------------------------------------- atlas attention
export const attentionForBook = async (accountId, book) =>
  call(`/atlas_attention?account_id=eq.${q(accountId)}&book=eq.${q(book)}&select=unit,seconds`);

export const addAttention = async ({ accountId, book, unit, seconds }) => {
  const existing = await call(`/atlas_attention?account_id=eq.${q(accountId)}&book=eq.${q(book)}&unit=eq.${q(unit)}&select=seconds&limit=1`);
  const total = Number(existing[0]?.seconds || 0) + Math.max(0, Number(seconds) || 0);
  return call("/atlas_attention?on_conflict=account_id,book,unit", {
    method: "POST",
    body: { account_id: accountId, book, unit, seconds: total, last_beat: new Date().toISOString() },
    prefer: "resolution=merge-duplicates,return=minimal",
  });
};

export const atlasClearanceFor = async (accountId, box) =>
  (await call(`/atlas_clearances?account_id=eq.${q(accountId)}&box=eq.${q(box)}&select=*&limit=1`))[0] ?? null;

export const createAtlasClearance = async ({ accountId, box, gatewayBook, attentionSeconds }) => {
  const result = await call("/atlas_clearances?on_conflict=account_id,box", {
    method: "POST",
    body: {
      account_id: accountId,
      box,
      gateway_book: gatewayBook,
      attention_seconds: attentionSeconds,
    },
    prefer: "resolution=merge-duplicates,return=representation",
  });
  return Array.isArray(result) ? result[0] : result;
};

export const allReading = async (limit = 200000) => {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const batch = await call(`/reading?select=account_id,unit,leaf,seconds,last_beat&limit=1000&offset=${from}&order=account_id.asc&order=unit.asc&order=leaf.asc`);
    rows.push(...batch);
    if (batch.length < 1000 || rows.length >= limit) break;
  }
  return rows;
};

/** Reading rows for one group, paged the same way as allReading but filtered to the members. */
export const readingForAccounts = async (accountIds, limit = 200000) => {
  if (!accountIds.length) return [];
  const filter = `account_id=in.(${accountIds.map(encodeURIComponent).join(",")})`;
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const batch = await call(`/reading?${filter}&select=account_id,unit,leaf,seconds,last_beat&limit=1000&offset=${from}&order=account_id.asc&order=unit.asc&order=leaf.asc`);
    rows.push(...batch);
    if (batch.length < 1000 || rows.length >= limit) break;
  }
  return rows;
};

export const allLeafRequirements = async () => {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const batch = await call(`/leaf_requirements?select=*&limit=1000&offset=${from}&order=unit.asc&order=leaf.asc`);
    rows.push(...batch);
    if (batch.length < 1000) break;
  }
  return rows;
};

export const upsertLeafRequirements = async (rows) =>
  call("/leaf_requirements?on_conflict=unit,leaf", {
    method: "POST",
    body: rows,
    prefer: "resolution=merge-duplicates,return=minimal",
  });

// ---------------------------------------------------------------- notes
export const hasAnchoredNote = async (accountId, unit) =>
  (
    await call(`/notes?account_id=eq.${q(accountId)}&unit=eq.${q(unit)}&deleted_at=is.null&quote=neq.&select=id&limit=1`)
  ).length > 0;

export const createNote = async (note) => call("/notes", { method: "POST", body: note, prefer: "return=minimal" });

export const notesFor = async (accountId, limit = 50) =>
  call(`/notes?account_id=eq.${q(accountId)}&deleted_at=is.null&select=*&order=created_at.desc&limit=${limit}`);

export const allNoteIndex = async () => restAll("/notes?deleted_at=is.null&select=account_id,unit&order=account_id.asc&order=unit.asc");

export const noteIndexForAccounts = async (accountIds, limit = 200000) => {
  if (!accountIds.length) return [];
  const filter = `account_id=in.(${accountIds.map(encodeURIComponent).join(",")})`;
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const batch = await call(`/notes?${filter}&deleted_at=is.null&select=account_id,unit&limit=1000&offset=${from}&order=account_id.asc&order=unit.asc`);
    rows.push(...batch);
    if (batch.length < 1000 || rows.length >= limit) break;
  }
  return rows;
};

export const deleteNote = async (id, accountId) =>
  call(`/notes?id=eq.${q(id)}&account_id=eq.${q(accountId)}`, {
    method: "PATCH",
    body: { deleted_at: new Date().toISOString() },
  });

export const schema = SCHEMA;
export const restCall = call;

// PostgREST caps a single response at 1,000 rows. Any read that feeds scoring,
// exports or whole-class lists must page instead of trusting limit=5000.
const PAGE_SIZE = 1000;
export async function restAll(path, { max = 200000 } = {}) {
  // PostgREST uses one comma-separated order list; repeated order= parameters
  // silently keep only the first, which makes offset pages duplicate rows.
  const parsed = new URL(String(path), "https://postgrest.invalid");
  const orders = parsed.searchParams.getAll("order").flatMap((value) => value.split(",")).filter(Boolean);
  parsed.searchParams.delete("order");
  parsed.searchParams.delete("limit");
  parsed.searchParams.delete("offset");
  if (orders.length) parsed.searchParams.set("order", orders.join(","));
  const rows = [];
  for (let offset = 0; offset < max; offset += PAGE_SIZE) {
    parsed.searchParams.set("limit", String(PAGE_SIZE));
    parsed.searchParams.set("offset", String(offset));
    const batch = await call(`${parsed.pathname}${parsed.search}`);
    if (!Array.isArray(batch) || !batch.length) break;
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
  }
  return rows;
}

/** Durable fixed-window throttle: true when this hit exceeds max within the window. */
export const rateHit = async (key, max, windowSeconds) =>
  call("/rpc/rate_hit", {
    method: "POST",
    body: {
      p_key: String(key),
      p_max: Math.max(0, Math.floor(Number(max) || 0)),
      p_window_seconds: Math.max(1, Math.floor(Number(windowSeconds) || 1)),
    },
  });

// ---------------------------------------------------------------- sections and membership
export const sectionsFor = async (teacherId) =>
  restCall(`/sections?teacher_id=eq.${q(teacherId)}&archived_at=is.null&select=*&order=created_at.asc`);

export const createSection = async ({ teacherId, name }) =>
  (await restCall("/sections", { method: "POST", body: { teacher_id: teacherId, name }, prefer: "return=representation" }))[0];

export const sectionById = async (id) =>
  (await restCall(`/sections?id=eq.${q(id)}&select=*&limit=1`))[0] ?? null;

/** Who is in a section now 鈥?membership with no end date. */
export const membersOf = async (sectionId) =>
  restCall(`/section_memberships?section_id=eq.${q(sectionId)}&ended_at=is.null&select=account_id,started_at`);

export const ownSectionIds = async (teacherId) => (await sectionsFor(teacherId)).map((section) => section.id);

export const accountsInSection = async (sectionId) => {
  const ids = (await membersOf(sectionId)).map((row) => row.account_id);
  if (!ids.length) return [];
  return restCall(`/accounts?id=in.(${ids.join(",")})&select=id,identifier,code_sealed,pen_name&order=created_at.asc`);
};

export const addMembership = async ({ sectionId, accountId }) => {
  const existing = await restCall(
    `/section_memberships?section_id=eq.${q(sectionId)}&account_id=eq.${q(accountId)}&ended_at=is.null&select=section_id&limit=1`,
  ).catch(() => []);
  if (existing.length) { invalidateSectionMembers(sectionId); return; }
  try {
    await restCall("/section_memberships", {
      method: "POST",
      body: { section_id: sectionId, account_id: accountId },
      prefer: "return=minimal",
    });
  } catch (error) {
    // Two joins can race; the partial unique index is the backstop.
    const raced = await restCall(
      `/section_memberships?section_id=eq.${q(sectionId)}&account_id=eq.${q(accountId)}&ended_at=is.null&select=section_id&limit=1`,
    ).catch(() => []);
    if (!raced.length) throw error;
  }
  invalidateSectionMembers(sectionId);
};

export const endMembership = async (sectionId, accountId) => {
  await restCall(`/section_memberships?section_id=eq.${q(sectionId)}&account_id=eq.${q(accountId)}&ended_at=is.null`, {
    method: "PATCH",
    body: { ended_at: new Date().toISOString() },
  });
  invalidateSectionMembers(sectionId);
};

export const tokensForSection = async (sectionId) =>
  restCall(`/enrolment_tokens?section_id=eq.${q(sectionId)}&select=*&order=created_at.desc`);

export const createSectionToken = async ({ tokenHash, sectionId, expiresAt, accountId = null }) =>
  restCall("/enrolment_tokens", {
    method: "POST",
    body: { token_hash: tokenHash, section_id: sectionId, expires_at: expiresAt, account_id: accountId },
    prefer: "return=minimal",
  });

// ---------------------------------------------------------------- teacher identity, slips
export const findAccountByEmail = async (email) => findAccountByIdentifier(identifierFor(String(email).trim().toLowerCase()));

export const setPassword = async (accountId, passwordHash) =>
  restCall(`/accounts?id=eq.${q(accountId)}`, { method: "PATCH", body: { password_hash: passwordHash } });

/** A pupil account exists before the pupil does: the slip carries its code, and the password is locked until claimed. */
export const LOCKED = "locked:not-yet-claimed";
export const isClaimed = (account) => Boolean(account?.password_hash) && !String(account.password_hash).startsWith("locked:");

export const slipsFor = async (sectionId) => {
  const tokens = await restAll(`/enrolment_tokens?section_id=eq.${q(sectionId)}&select=*&order=created_at.desc&order=id.asc`);
  const ids = tokens.map((token) => token.account_id).filter(Boolean);
  if (!ids.length) return [];
  const accounts = await restAll(`/accounts?id=in.(${ids.join(",")})&select=id,code_sealed,password_hash,created_at&order=id.asc`);
  return tokens.map((token) => {
    const account = accounts.find((row) => row.id === token.account_id);
    return { token, account, claimed: isClaimed(account) };
  });
};

export const allSections = async () => restAll("/sections?select=*&order=created_at.asc&order=id.asc");

/** Pen names already used in a class, lowercased. Uniqueness inside the class is the whole rule. */
export const penNamesIn = async (sectionId) =>
  (await accountsInSection(sectionId)).map((account) => String(account.pen_name || "").toLowerCase()).filter(Boolean);

/** Every pen name on the shelf, lowercased — used to keep auto-generated names globally unique. */
export const globalPenNames = async () =>
  (await restAll("/accounts?select=pen_name&order=id.asc").catch(() => [])).map((account) => String(account.pen_name || "").toLowerCase()).filter(Boolean);

/**
 * Complete, transactional erasure of one account and every row that identifies
 * or contains their content. The database function is the deletion contract;
 * throwing here means nothing was reported as deleted.
 */
export const eraseAccount = async (accountId) => {
  // verdicts.decided_by has no foreign key, so the account delete cascade does
  // not reach it. Remove the teacher's legacy claim verdicts first.
  await restCall(`/verdicts?decided_by=eq.${q(accountId)}`, { method: "DELETE", prefer: "return=minimal" }).catch(() => {});
  const result = await restCall("/rpc/erase_account", { method: "POST", body: { p_account: accountId } });
  if (!result || result.ok !== true) throw new Error("Account erasure did not complete.");
  return result;
};

export const notesForAccount = async (accountId) =>
  restCall(`/notes?account_id=eq.${q(accountId)}&select=id,unit,quote,body,created_at&order=created_at.desc&limit=100`);

/** One pupil's notes for one unit of one book. */
export const notesForUnit = async (accountId, unit) =>
  restCall(
    `/notes?account_id=eq.${q(accountId)}&unit=eq.${q(unit)}&deleted_at=is.null&select=id,from_word,to_word,quote,body,tag,subtype,created_at,shared,held_at,held_reason&order=created_at.asc`,
  );

// ---------------------------------------------------------------- social
const sectionMembersCache = new Map();
const SECTION_MEMBERS_TTL = 5 * 60 * 1000;

export const accountsInSections = async (sectionIds) => {
  if (!sectionIds.length) return [];
  const cacheKey = [...sectionIds].sort().join(",");
  const hit = sectionMembersCache.get(cacheKey);
  if (hit && Date.now() - hit.at < SECTION_MEMBERS_TTL) return hit.rows;
  const rows = await restCall(`/section_memberships?section_id=in.(${sectionIds.map(encodeURIComponent).join(",")})&ended_at=is.null&select=account_id,accounts(id,pen_name,code_sealed,role)&limit=500`);
  const seen = new Set();
  const people = [];
  for (const row of rows) {
    const person = row.accounts;
    if (!person || seen.has(person.id)) continue;
    seen.add(person.id);
    people.push(person);
  }
  sectionMembersCache.set(cacheKey, { at: Date.now(), rows: people });
  return people;
};

export const invalidateSectionMembers = (sectionId) => {
  for (const key of sectionMembersCache.keys()) {
    if (key.split(",").includes(sectionId)) sectionMembersCache.delete(key);
  }
};

/** Shared notes for a book, from the pupils in these classes. */
export const sharedNotesFor = async (accountIds, book) => {
  if (!accountIds.length) return [];
  const rows = await restCall(
    `/notes?shared=is.true&deleted_at=is.null&account_id=in.(${accountIds.map(encodeURIComponent).join(",")})&select=id,account_id,unit,from_word,to_word,quote,body,tag,subtype,created_at,parent_id,thread_id,text_hash,held_at,held_reason&order=created_at.desc&limit=200`,
  );
  return rows.filter((row) => String(row.unit || "").startsWith(`${book}::`));
};

export const createChatMessage = async (row) => call("/chat_messages", { method: "POST", body: row, prefer: "return=minimal" });

export const chatFor = async (sectionIds, book, limit = 60) => {
  if (!sectionIds.length) return [];
  return restCall(
    `/chat_messages?section_id=in.(${sectionIds.map(encodeURIComponent).join(",")})&book=eq.${q(book)}&deleted_at=is.null&select=id,account_id,body,created_at&order=created_at.desc&limit=${limit}`,
  );
};

export const deleteChatMessage = async (id) => restCall(`/chat_messages?id=eq.${q(id)}`, { method: "PATCH", body: { deleted_at: new Date().toISOString() } });

/** Participation: blocks finished, seconds read, notes written, per pupil in these classes. */
export const participationFor = async (accountIds) => {
  if (!accountIds.length) return [];
  const [reading, notes] = await Promise.all([
    restCall(`/reading?account_id=in.(${accountIds.map(encodeURIComponent).join(",")})&select=account_id,seconds,last_beat`),
    restCall(`/notes?account_id=in.(${accountIds.map(encodeURIComponent).join(",")})&deleted_at=is.null&select=account_id`),
  ]);
  const map = new Map();
  for (const id of accountIds) map.set(id, { accountId: id, blocks: 0, seconds: 0, notes: 0, last: "" });
  for (const row of reading) {
    const entry = map.get(row.account_id);
    if (!entry) continue;
    entry.blocks += 1;
    entry.seconds += Number(row.seconds || 0);
    if (row.last_beat && row.last_beat > entry.last) entry.last = row.last_beat;
  }
  for (const row of notes) {
    const entry = map.get(row.account_id);
    if (entry) entry.notes += 1;
  }
  return [...map.values()];
};

/** The sections a pupil belongs to, via their memberships. */
export const sectionsForPupil = async (accountId) => {
  const rows = await restCall(`/section_memberships?account_id=eq.${q(accountId)}&ended_at=is.null&select=section_id`);
  const ids = rows.map((row) => row.section_id);
  if (!ids.length) return [];
  return restCall(`/sections?id=in.(${ids.map(encodeURIComponent).join(",")})&archived_at=is.null&select=*`);
};
/** Every shared note from these pupils, across books, for moderation. */
export const allSharedNotesFor = async (accountIds) => {
  if (!accountIds.length) return [];
  return restCall(
    `/notes?shared=is.true&deleted_at=is.null&account_id=in.(${accountIds.map(encodeURIComponent).join(",")})&select=id,account_id,unit,quote,body,tag,subtype,created_at,paste_meta&order=created_at.desc&limit=80`,
  );
};

/** A reader's shared root annotations, ranked by helpful votes. */
export const topSharedNotesFor = async (accountId, limit = 8) => {
  const rows = await restCall(
    `/notes?shared=is.true&deleted_at=is.null&held_at=is.null&parent_id=is.null&account_id=eq.${encodeURIComponent(accountId)}&select=id,account_id,unit,quote,body,tag,subtype,created_at,from_word,to_word&order=created_at.desc&limit=100`,
  );
  if (!rows.length) return [];
  const voteRows = await restAll(`/votes?note_id=in.(${rows.map((row) => encodeURIComponent(row.id)).join(",")})&value=eq.1&select=note_id&order=id.asc`).catch(() => []);
  const helpful = new Map();
  for (const vote of voteRows) helpful.set(vote.note_id, (helpful.get(vote.note_id) || 0) + 1);
  return rows
    .map((row) => ({ ...row, helpful: helpful.get(row.id) || 0 }))
    .sort((a, b) => b.helpful - a.helpful || String(b.created_at).localeCompare(String(a.created_at)))
    .slice(0, limit);
};

/** Every room message for these classes, for moderation. */
export const allChatFor = async (sectionIds) => {
  if (!sectionIds.length) return [];
  return restCall(
    `/chat_messages?section_id=in.(${sectionIds.map(encodeURIComponent).join(",")})&deleted_at=is.null&select=id,section_id,account_id,book,body,created_at&order=created_at.desc&limit=80`,
  );
};

/** A teacher removing a shared note: by id, not by owner. */
export const deleteNoteById = async (id) => restCall(`/notes?id=eq.${q(id)}`, { method: "DELETE" });
// ---------------------------------------------------------------- intertext links
export const createIntertextLink = async (row) => {
  const result = await restCall("/intertext_links", { method: "POST", body: row, prefer: "return=representation" });
  return Array.isArray(result) ? (result[0] || row) : (result || row);
};

export const intertextLinkById = async (id) =>
  (await restCall(`/intertext_links?id=eq.${q(id)}&status=in.(listed,contested)&select=*&limit=1`))[0] ?? null;

export const intertextLinksForUnit = async (book, unit) => {
  const [outgoing, incoming] = await Promise.all([
    restCall(`/intertext_links?source_book=eq.${q(book)}&source_unit=eq.${q(unit)}&status=in.(listed,contested)&select=*&order=created_at.desc&limit=80`).catch(() => []),
    restCall(`/intertext_links?target_book=eq.${q(book)}&target_unit=eq.${q(unit)}&status=in.(listed,contested)&select=*&order=created_at.desc&limit=80`).catch(() => []),
  ]);
  return [...outgoing, ...incoming];
};
