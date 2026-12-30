// LITERARY CLAIMS — class-scoped, stored on the existing notes table so the
// feature can ship without a schema migration during a live class.
//
// A claim is a root note whose tag is:
//   claim:<section uuid>:<element>
// A challenge is another root note whose tag is:
//   challenge:<section uuid>:<element> and thread_id = claim note id.
// Ordinary note views filter these tags out.
import * as store from "./store.mjs";
import { notify } from "./notifications.mjs";
import { attentionFor } from "./attention.mjs";
import { createHash } from "node:crypto";

export const PLOT_ELEMENTS = ["exposition", "inciting", "rising", "climax", "falling", "resolution"];
export const CRAFT_ELEMENTS = [
  "character", "setting", "conflict", "theme", "symbol", "motif",
  "point_of_view", "tone", "diction", "imagery", "structure", "pacing", "irony", "foreshadowing",
];
export const ELEMENTS = [...PLOT_ELEMENTS, ...CRAFT_ELEMENTS];
export const ELEMENT_LABELS = {
  exposition: "Exposition",
  inciting: "Inciting incident",
  rising: "Rising action",
  climax: "Climax",
  falling: "Falling action",
  resolution: "Resolution",
  character: "Character",
  setting: "Setting",
  conflict: "Conflict",
  theme: "Theme",
  symbol: "Symbol",
  motif: "Motif",
  point_of_view: "Point of view",
  tone: "Tone",
  diction: "Diction",
  imagery: "Imagery",
  structure: "Structure",
  pacing: "Pacing",
  irony: "Irony",
  foreshadowing: "Foreshadowing",
};
export const BOOST = { timezone: "Asia/Shanghai", startMinutes: 19 * 60, durationMinutes: 30 };

const enc = encodeURIComponent;

export const isReservedClaimTag = (tag = "") => /^(claim|challenge|claim-verdict|claim-verdict-quarantine):/.test(String(tag));
export const claimSectionOf = (tag = "") => String(tag).split(":")[1] || "";
export const claimInSection = (note, sectionId, unit) => Boolean(note) && claimSectionOf(note.tag) === sectionId && note.unit === unit;
export const claimSettlementScope = (claim, { sectionId, unit } = {}) =>
  Boolean(claim) && isClaimTag(claim.tag) && claim.tag === claimTag(sectionId, claimElement(claim.tag)) && claim.unit === unit;
export const canChallengeStatus = (status = "") => ["provisional", "super", "challenged"].includes(status);
export const samePassage = (a, b) => Number(a.from_word) === Number(b.from_word) && Number(a.to_word) === Number(b.to_word);

export function claimTag(sectionId, element) {
  return `claim:${sectionId}:${element}`;
}

export function challengeTag(sectionId, element) {
  return `challenge:${sectionId}:${element}`;
}

export function claimElement(tag = "") {
  const parts = String(tag).split(":");
  return parts[0] === "claim" && ELEMENTS.includes(parts[2]) ? parts[2] : null;
}

export function challengeElement(tag = "") {
  const parts = String(tag).split(":");
  return parts[0] === "challenge" && ELEMENTS.includes(parts[2]) ? parts[2] : null;
}

export function isClaimTag(tag = "") {
  return String(tag).startsWith("claim:") || String(tag).startsWith("challenge:");
}

export function elementLabel(element) {
  return ELEMENT_LABELS[element] || element;
}

/** 19:00–19:30 Asia/Shanghai, inclusive of the start and exclusive of the end. */
export function boostActive(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: BOOST.timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === "hour")?.value || 0);
  const minute = Number(parts.find((part) => part.type === "minute")?.value || 0);
  const now = hour * 60 + minute;
  return now >= BOOST.startMinutes && now < BOOST.startMinutes + BOOST.durationMinutes;
}

export function boostLabel() {
  return "19:00–19:30";
}

export async function sectionsForAccount(account) {
  if (!account) return [];
  return account.role === "teacher"
    ? store.sectionsFor(account.id).catch(() => [])
    : (await store.sectionsForPupil(account.id).catch(() => []));
}

export async function sectionForAccount(account, requested) {
  const sections = await sectionsForAccount(account);
  return sections.find((section) => section.id === requested) || sections[0] || null;
}

export async function strictSectionForAccount(account, requested) {
  if (!account || !requested) return null;
  const sections = await sectionsForAccount(account);
  return sections.find((section) => section.id === requested) || null;
}

export async function membersFor(sectionId) {
  return store.accountsInSections([sectionId]).catch(() => []);
}

const votesFor = async (noteIds) => {
  if (!noteIds.length) return new Map();
  const rows = await store.restAll(`/votes?note_id=in.(${noteIds.map(enc).join(",")})&select=note_id,voter_id,value&limit=5000`).catch(() => []);
  const grouped = new Map();
  for (const row of rows) {
    if (!grouped.has(row.note_id)) grouped.set(row.note_id, []);
    grouped.get(row.note_id).push(row);
  }
  return grouped;
};

const awardRowsFor = async ({ accountId, unit }) =>
  store.restCall(`/events?kind=eq.claim-award&account_id=eq.${enc(accountId)}&unit=eq.${enc(unit)}&select=id,at,meta&order=at.asc,id.asc&limit=500`);

const roleRows = (rows, claimId, role) =>
  rows.filter((row) => row.meta?.claim === claimId && (row.meta?.role === role || row.meta?.role === `reversal:${role}`));

const roleNet = (rows, claimId, role) =>
  roleRows(rows, claimId, role).reduce((total, row) => total + Number(row.meta?.points || 0), 0);

export const awardIdFor = ({ accountId, unit, claimId, role }) => {
  const digest = createHash("sha256").update(`${accountId}|${unit}|${claimId}|${role}`).digest();
  let value = 0n;
  for (const byte of digest.subarray(0, 8)) value = (value << 8n) | BigInt(byte);
  value &= 0x1fffffffffffffn;
  return Number(value || 1n);
};

const settlementLocks = new Map();

const award = async ({ accountId, unit, claimId, role, points, noteCreatedAt }) => {
  if (!accountId || !claimId || !points) return false;
  let rows;
  try { rows = await awardRowsFor({ accountId, unit }); } catch { return false; }
  if (roleNet(rows, claimId, role) > 0) return false;
  // A reversed award may be earned again; each cycle gets a distinct id.
  const cycle = roleRows(rows, claimId, role).length + 1;
  const multiplier = boostActive(new Date(noteCreatedAt)) ? 2 : 1;
  try {
    await store.restCall("/events", {
      method: "POST",
      body: {
        id: awardIdFor({ accountId, unit, claimId, role: `${role}:${cycle}` }),
        kind: "claim-award",
        account_id: accountId,
        unit,
        meta: { claim: claimId, role, points: points * multiplier, boost: multiplier > 1 },
      },
      prefer: "resolution=ignore-duplicates,return=minimal",
    });
    return true;
  } catch (error) {
    console.error("claim award insert failed", { unit, claimId, role, error: error?.message || String(error) });
    return false;
  }
};

/** Withdraw the net award for a role by posting an offsetting event at the
 * original award's time, so the week that earned it is the week adjusted. */
const revokeAward = async ({ accountId, unit, claimId, role }) => {
  if (!accountId || !unit || !claimId) return false;
  let rows;
  try { rows = await awardRowsFor({ accountId, unit }); } catch { return false; }
  const net = roleNet(rows, claimId, role);
  if (net <= 0) return false;
  const cycle = roleRows(rows, claimId, role).length + 1;
  const positive = roleRows(rows, claimId, role).filter((row) => row.meta?.role === role && Number(row.meta?.points || 0) > 0).pop();
  try {
    await store.restCall("/events", {
      method: "POST",
      body: {
        id: awardIdFor({ accountId, unit, claimId, role: `reversal:${role}:${cycle}` }),
        kind: "claim-award",
        account_id: accountId,
        unit,
        ...(positive?.at ? { at: positive.at } : {}),
        meta: { claim: claimId, role: `reversal:${role}`, reversalOf: role, points: -net, boost: false },
      },
      prefer: "resolution=ignore-duplicates,return=minimal",
    });
    return true;
  } catch (error) {
    console.error("claim award reversal failed", { unit, claimId, role, error: error?.message || String(error) });
    return false;
  }
};

const statusOf = (claimVotes, challenge, verdict = "") => {
  const score = claimVotes.reduce((sum, vote) => sum + Number(vote.value || 0), 0);
  const voters = claimVotes.length;
  const cScore = challenge ? challenge.votes.reduce((sum, vote) => sum + Number(vote.value || 0), 0) : 0;
  const cVoters = challenge ? challenge.votes.length : 0;
  const challengeState = challenge
    ? { ...challenge, score: cScore, voters: cVoters, open: Date.now() - new Date(challenge.created_at).getTime() < 48 * 60 * 60 * 1000, won: cScore >= 3 && cScore > score }
    : null;
  if (verdict === "confirmed") return { status: "super", score, voters, challenge: challengeState ? { ...challengeState, won: false } : null, verdict };
  if (verdict === "overturned") return { status: "overturned", score, voters, challenge: challengeState ? { ...challengeState, open: false, won: true } : null, verdict };
  if (!challenge) return { status: score >= 3 && voters >= 3 ? "super" : "provisional", score, voters, challenge: null, verdict: verdict || null };
  const open = Date.now() - new Date(challenge.created_at).getTime() < 48 * 60 * 60 * 1000;
  if (open) return { status: "challenged", score, voters, challenge: { ...challengeState, open: true }, verdict: verdict || null };
  const challengeWon = cScore >= 3 && cScore > score;
  return {
    status: challengeWon ? "overturned" : score >= 3 && voters >= 3 ? "super" : "provisional",
    score,
    voters,
    challenge: { ...challengeState, open: false, won: challengeWon },
    verdict: verdict || null,
  };
};

export async function claimsFor({ viewer, sectionId, book, chapter, unit }) {
  if (!viewer || !sectionId) return [];
  const prefix = `claim:${sectionId}:`;
  const claims = await store.restCall(`/notes?unit=eq.${enc(unit)}&tag=like.${enc(prefix)}%25&deleted_at=is.null&shared=is.true&held_at=is.null&select=id,account_id,unit,from_word,to_word,quote,body,tag,created_at&order=created_at.asc&limit=200`).catch(() => []);
  if (!claims.length) return [];
  const members = await membersFor(sectionId);
  const memberIds = new Set(members.map((member) => member.id));
  const visible = claims.filter((claim) => memberIds.has(claim.account_id));
  if (!visible.length) return [];
  const [votes, challenges, people, verdicts, sectionRow] = await Promise.all([
    votesFor(visible.map((claim) => claim.id)),
    store.restCall(`/notes?thread_id=in.(${visible.map((claim) => enc(claim.id)).join(",")})&tag=like.challenge%3A${enc(sectionId)}%3A%25&deleted_at=is.null&shared=is.true&held_at=is.null&select=id,account_id,unit,from_word,to_word,quote,body,tag,thread_id,created_at&order=created_at.asc&limit=200`).catch(() => []),
    store.accountsInSections([sectionId]).catch(() => []),
    store.restCall(`/notes?tag=like.${enc(`claim-verdict:${sectionId}:`)}%25&deleted_at=is.null&select=id,tag,body,shared,account_id,created_at&order=created_at.desc&limit=200`).catch(() => []),
    store.restCall(`/sections?id=eq.${enc(sectionId)}&select=teacher_id&limit=1`).catch(() => []),
  ]);
  const teacherId = sectionRow[0]?.teacher_id || null;
  const verdictsByClaim = new Map();
  for (const row of verdicts) {
    if (!teacherId || row.account_id !== teacherId || row.shared !== false) continue;
    const claimId = String(row.tag).split(":").pop();
    if (!verdictsByClaim.has(claimId)) verdictsByClaim.set(claimId, String(row.body || "").trim());
  }
  const challengeVotes = await votesFor(challenges.map((challenge) => challenge.id));
  const names = new Map(people.map((person) => [person.id, person.pen_name || "a reader"]));
  const challengesByClaim = new Map();
  for (const challenge of challenges) {
    if (!challengesByClaim.has(challenge.thread_id)) challengesByClaim.set(challenge.thread_id, []);
    challengesByClaim.get(challenge.thread_id).push({
      ...challenge,
      element: challengeElement(challenge.tag),
      penName: names.get(challenge.account_id) || "a reader",
      votes: challengeVotes.get(challenge.id) || [],
    });
  }
  return visible.map((claim) => {
    const challenge = (challengesByClaim.get(claim.id) || [])[0] || null;
    const state = statusOf(votes.get(claim.id) || [], challenge, verdictsByClaim.get(claim.id) || "");
    return {
      ...claim,
      element: claimElement(claim.tag),
      penName: names.get(claim.account_id) || "a reader",
      votes: votes.get(claim.id) || [],
      verdict: state.verdict || null,
      ...state,
    };
  });
}

export async function createClaim(account, { sectionId, book, chapter, unit, element, from, to, quote, body }) {
  if (!account || !sectionId) return { ok: false, error: "Choose a class first." };
  if (!ELEMENTS.includes(element)) return { ok: false, error: "Choose a literary element." };
  const text = String(body || "").trim().slice(0, 400);
  const anchor = String(quote || "").trim().slice(0, 240);
  const fromWord = Number(from);
  const toWord = Number(to);
  if (text.length < 15) return { ok: false, error: "Give a one-sentence reason for the claim." };
  if (!anchor) return { ok: false, error: "Choose a word or line to anchor the claim." };
  if (!Number.isInteger(fromWord) || !Number.isInteger(toWord) || fromWord < 0 || toWord < fromWord) {
    return { ok: false, error: "A claim must be anchored to a selected word in the text." };
  }
  const members = await membersFor(sectionId);
  if (!members.some((member) => member.id === account.id)) return { ok: false, error: "That class is not yours." };
  const existing = await claimsFor({ viewer: account, sectionId, book, chapter, unit });
  if (existing.some((claim) => claim.element === element && ["provisional", "super", "challenged"].includes(claim.status))) {
    return { ok: false, error: "That element already has a live claim. Challenge it instead." };
  }
  const { screenVisibleText } = await import("./review.mjs");
  const safety = await screenVisibleText({ accountId: account.id, text, unit, tag: claimTag(sectionId, element) });
  if (!safety.ok) return { ok: false, status: safety.status || 400, error: safety.error };
  const id = crypto.randomUUID();
  const attention = await attentionFor({ sectionId, book, chapter, unit });
  await store.restCall("/notes", {
    method: "POST",
    body: {
      id,
      account_id: account.id,
      unit,
      from_word: Number(from) || 0,
      to_word: Number(to) || Number(from) || 0,
      quote: anchor,
      body: text,
      tag: claimTag(sectionId, element),
      shared: true,
      parent_id: null,
      thread_id: id,
    },
  });
  const target = `/claims?book=${enc(book)}&chapter=${enc(chapter)}&unit=${enc(unit)}&claim=${enc(id)}&section=${enc(sectionId)}`;
  const work = String(unit).split("::").pop() || book;
  await Promise.all(members.filter((member) => member.id !== account.id).map((member) => notify({
    accountId: member.id,
    kind: "claim",
    sectionId,
    actorId: account.id,
    targetUrl: target,
    preview: `${account.pen_name || "A reader"} just claimed the ${elementLabel(element)} of ${work}.`,
  })));
  if (attention?.words) {
    const zone = Math.max(0, Math.min(9, Math.floor(((Number(from) || 0) / attention.words) * 10)));
    if (zone === attention.underRead && (attention.zones[zone]?.claims || 0) === 0) {
      await award({ accountId: account.id, unit, claimId: id, role: "bounty", points: 2, noteCreatedAt: new Date().toISOString() }).catch(() => null);
    }
  }
  return { ok: true, id };
}

export async function settleClaim(account, { claimId, sectionId, unit, outcome }) {
  if (!account || account.role !== "teacher") return { ok: false, error: "Only a steward can settle a claim." };
  if (!["confirmed", "overturned", "open"].includes(outcome)) return { ok: false, error: "Choose confirm, overturn or reopen." };
  if (!unit) return { ok: false, error: "Choose the text this claim belongs to." };
  const rows = await store.restCall(`/notes?id=eq.${enc(claimId)}&deleted_at=is.null&select=id,account_id,unit,quote,from_word,to_word,tag&limit=1`).catch(() => []);
  const claim = rows[0];
  if (!claimSettlementScope(claim, { sectionId, unit })) {
    return { ok: false, error: "That claim is not in this class and text." };
  }
  const sections = await store.sectionsFor(account.id).catch(() => []);
  if (!sections.some((section) => section.id === sectionId)) return { ok: false, error: "That class is not yours." };
  const tag = `claim-verdict:${sectionId}:${claim.id}`;
  const existing = await store.restCall(`/notes?tag=eq.${enc(tag)}&deleted_at=is.null&select=id,account_id,shared&order=created_at.desc&limit=1`).catch(() => []);
  const body = { tag, body: outcome, quote: claim.quote || "", from_word: claim.from_word || 0, to_word: claim.to_word || 0, shared: false };
  const reusable = existing[0]?.account_id === account.id && existing[0]?.shared === false;
  if (reusable) await store.restCall(`/notes?id=eq.${enc(existing[0].id)}`, { method: "PATCH", body: { ...body, account_id: account.id } });
  else await store.restCall("/notes", {
    method: "POST",
    body: { id: crypto.randomUUID(), account_id: account.id, unit: claim.unit, parent_id: null, thread_id: claim.id, ...body },
  });
  const challenge = await store.restCall(`/notes?thread_id=eq.${enc(claim.id)}&tag=like.${enc(`challenge:${sectionId}:`)}%25&deleted_at=is.null&select=account_id&limit=1`).catch(() => []);
  const recipients = new Set([claim.account_id, challenge[0]?.account_id].filter(Boolean));
  if (outcome !== "open") {
    await Promise.all([...recipients].map((accountId) => notify({
      accountId, kind: "claim-verdict", sectionId, actorId: account.id,
      targetUrl: `/claims?book=${enc(claim.unit.split("::")[0])}&chapter=${enc(claim.unit.split("::")[1] || "1")}&unit=${enc(claim.unit)}&claim=${enc(claim.id)}&section=${enc(sectionId)}`,
      preview: outcome === "confirmed" ? "Your steward confirmed the claim." : "Your steward overturned the claim.",
    }).catch(() => {})));
  }
  return { ok: true };
}

export async function voteOnClaim(account, { claimId, sectionId, unit, value }) {
  if (!account || !claimId || ![1, -1].includes(Number(value))) return { ok: false, error: "That vote did not make sense." };
  const rows = await store.restCall(`/notes?id=eq.${enc(claimId)}&deleted_at=is.null&select=id,account_id,tag,unit,parent_id&limit=1`).catch(() => []);
  const note = rows[0];
  if (!note || !isClaimTag(note.tag)) return { ok: false, error: "That claim is not open." };
  if (!claimInSection(note, sectionId, unit)) return { ok: false, error: "That claim is not in this text." };
  if (note.account_id === account.id) return { ok: false, error: "You cannot vote on your own claim." };
  const members = await membersFor(sectionId);
  if (!members.some((member) => member.id === account.id)) return { ok: false, error: "That class is not yours." };
  const existing = await store.restCall(`/votes?note_id=eq.${enc(claimId)}&voter_id=eq.${enc(account.id)}&select=id&limit=1`).catch(() => []);
  const vote = { value: Number(value) > 0 ? 1 : -1, restatement: "claim vote", q: 1, updated_at: new Date().toISOString() };
  if (existing[0]) await store.restCall(`/votes?id=eq.${enc(existing[0].id)}`, { method: "PATCH", body: vote });
  else await store.restCall("/votes", { method: "POST", body: { note_id: claimId, voter_id: account.id, ...vote } });
  return { ok: true };
}

export async function createChallenge(account, { claimId, sectionId, unit, from, to, quote, body }) {
  if (!account || !claimId) return { ok: false, error: "Choose a claim to challenge." };
  const rows = await store.restCall(`/notes?id=eq.${enc(claimId)}&deleted_at=is.null&select=id,account_id,tag,unit,thread_id,from_word,to_word&limit=1`).catch(() => []);
  const claim = rows[0];
  if (!claim || !isClaimTag(claim.tag)) return { ok: false, error: "That claim is not open." };
  const claimSection = claimSectionOf(claim.tag);
  if (!claimInSection(claim, sectionId, unit)) return { ok: false, error: "That claim is not in this text." };
  if (claim.account_id === account.id) return { ok: false, error: "You cannot challenge your own claim." };
  const members = await membersFor(sectionId);
  if (!members.some((member) => member.id === account.id)) return { ok: false, error: "That class is not yours." };
  const text = String(body || "").trim().slice(0, 400);
  const anchor = String(quote || "").trim().slice(0, 240);
  const fromWord = Number(from);
  const toWord = Number(to);
  if (text.length < 15 || !anchor) return { ok: false, error: "Anchor the challenge and give a one-sentence reason." };
  if (!Number.isInteger(fromWord) || !Number.isInteger(toWord) || fromWord < 0 || toWord < fromWord) {
    return { ok: false, error: "A challenge must be anchored to a different selected passage." };
  }
  if (samePassage(claim, { from_word: fromWord, to_word: toWord })) {
    return { ok: false, error: "A challenge must use a different passage from the claim." };
  }
  const [book, chapter] = String(claim.unit).split("::");
  const current = (await claimsFor({ viewer: account, sectionId, book, chapter, unit: claim.unit })).find((row) => row.id === claim.id);
  if (!current || ["confirmed", "overturned"].includes(current.verdict) || !canChallengeStatus(current.status)) {
    return { ok: false, error: "That claim has already been settled." };
  }
  const existing = await store.restCall(`/notes?thread_id=eq.${enc(claim.id)}&tag=like.challenge%3A${enc(claimSection)}%3A%25&deleted_at=is.null&select=id&limit=1`).catch(() => []);
  if (existing[0]) return { ok: false, error: "That claim already has a challenge." };
  const element = claimElement(claim.tag) || "climax";
  const { screenVisibleText } = await import("./review.mjs");
  const safety = await screenVisibleText({ accountId: account.id, text, unit: claim.unit, tag: challengeTag(sectionId, element) });
  if (!safety.ok) return { ok: false, status: safety.status || 400, error: safety.error };
  const id = crypto.randomUUID();
  await store.restCall("/notes", {
    method: "POST",
    body: {
      id,
      account_id: account.id,
      unit: claim.unit,
      from_word: fromWord,
      to_word: toWord,
      quote: anchor,
      body: text,
      tag: challengeTag(sectionId, element),
      shared: true,
      parent_id: null,
      thread_id: claim.id,
    },
  });
  const target = `/claims?book=${enc(claim.unit.split("::")[0])}&chapter=${enc(claim.unit.split("::")[1] || "1")}&unit=${enc(claim.unit)}&claim=${enc(claim.id)}&section=${enc(sectionId)}`;
  await Promise.all(members.filter((member) => member.id !== account.id).map((member) => notify({
    accountId: member.id,
    kind: "claim-challenge",
    sectionId,
    actorId: account.id,
    targetUrl: target,
    preview: `${account.pen_name || "A reader"} challenged the ${elementLabel(element)} claim.`,
  })));
  return { ok: true, id };
}

export async function settleClaimAwards({ sectionId, unit, claim }) {
  if (!claim) return;
  if (settlementLocks.has(claim.id)) return;
  const work = (async () => {
    const allowed = new Map();
    if (claim.status === "super") {
      allowed.set("claim", { accountId: claim.account_id, points: 5, at: claim.created_at });
      if (claim.challenge && claim.challenge.won === false) allowed.set("defense", { accountId: claim.account_id, points: 1, at: claim.created_at });
    }
    if (claim.status === "overturned" && claim.challenge?.won && claim.challenge?.account_id) {
      allowed.set("upheld", { accountId: claim.challenge.account_id, points: 2, at: claim.challenge.created_at });
    }
    for (const [role, slot] of allowed) {
      await award({ accountId: slot.accountId, unit, claimId: claim.id, role, points: slot.points, noteCreatedAt: slot.at });
    }
    // Reverse every net-positive award that is not part of the current allowed
    // set, including awards held by a deleted or replaced challenger.
    const rows = await store.restCall(`/events?kind=eq.claim-award&meta->>claim=eq.${enc(claim.id)}&select=account_id,meta,at,id&order=at.asc,id.asc&limit=500`).catch(() => []);
    const nets = new Map();
    for (const row of rows) {
      const meta = row.meta || {};
      if (!row.account_id || meta.claim !== claim.id) continue;
      const role = String(meta.role || "").startsWith("reversal:") ? (meta.reversalOf || "") : (meta.role || "");
      if (!role) continue;
      const key = `${row.account_id}|${role}`;
      nets.set(key, { accountId: row.account_id, role, net: (nets.get(key)?.net || 0) + Number(meta.points || 0) });
    }
    for (const item of nets.values()) {
      if (item.net <= 0) continue;
      const slot = allowed.get(item.role);
      if (slot && slot.accountId === item.accountId) continue;
      await revokeAward({ accountId: item.accountId, unit, claimId: claim.id, role: item.role });
    }
  })().finally(() => settlementLocks.delete(claim.id));
  settlementLocks.set(claim.id, work);
  await work;
}

export async function awardsFor(accountId, weekStart) {
  const rows = await store.restCall(`/events?kind=eq.claim-award&account_id=eq.${enc(accountId)}&at=gte.${enc(weekStart)}&select=meta&limit=500`).catch(() => []);
  return rows.reduce((total, row) => total + Number(row.meta?.points || 0), 0);
}
