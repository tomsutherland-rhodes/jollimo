#!/usr/bin/env node
// Phase 6 domain migration (reading, learning, assessment) from a door snapshot
// into the target schemas from 001_target_schema.sql + 002_support_schema.sql.
//
// The catalog must already be seeded by 003_seed_catalog.mjs.
//
// Dry-run (default):
//   node migrations/phase6/005_migrate_domain.mjs --snapshot <snapshot.json>
//
// Apply to a SHADOW database only:
//   PHASE6_DATABASE_URL=postgresql://... node migrations/phase6/005_migrate_domain.mjs \
//     --snapshot <snapshot.json> --apply
//
// Unresolvable source rows are reported, not guessed. They are never silently
// dropped: the report lists every skipped table and reason.

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  publicationBySlug as registryPublicationBySlug,
  resolveUnit,
  unitById as registryUnitById,
  units as registryUnits,
} from "../../lib/registry.mjs";
import { deterministicUlid, deterministicUuid, insertRows, sha256 } from "./_util.mjs";
import { LEGACY_PUBLICATIONS, LEGACY_UNITS } from "./_legacy.mjs";

const FILE = fileURLToPath(import.meta.url);
const publicationBySlug = new Map([...registryPublicationBySlug, ...LEGACY_PUBLICATIONS.map((publication) => [publication.slug, publication])]);
const unitById = new Map([...registryUnitById, ...LEGACY_UNITS.map((unit) => [unit.id, unit])]);
const units = [...registryUnits, ...LEGACY_UNITS];
const BOOK_ALIASES = {
  "ap-prufrock-and-other-observations": "prufrock-and-other-observations",
};
for (const [alias, target] of Object.entries(BOOK_ALIASES)) {
  const publication = publicationBySlug.get(target);
  if (publication) publicationBySlug.set(alias, publication);
}

function arg(name, fallback = null) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] ?? fallback : fallback;
}

function titleCandidates(predicate) {
  return units.filter(predicate);
}

function resolveUnitRef(ref) {
  if (!ref) return null;
  for (const unit of LEGACY_UNITS) {
    if ([unit.id, unit.legacy_key, unit.legacy_runtime_key, ...(unit.runtime_aliases || [])].includes(ref)) return unit;
  }
  const direct = resolveUnit(ref);
  if (direct) return unitById.get(direct) || null;
  const normalized = String(ref).replace(/::::/g, "::");
  for (const unit of LEGACY_UNITS) {
    if ([unit.id, unit.legacy_key, unit.legacy_runtime_key, ...(unit.runtime_aliases || [])].includes(normalized)) return unit;
  }
  const again = resolveUnit(normalized);
  if (again) return unitById.get(again) || null;
  const parts = normalized.split("::");
  if (parts.length >= 2) {
    if (/^\d+$/.test(parts[1])) {
      const byOrdinal = resolveUnit(`${parts[0]}::${parts[1]}`);
      if (byOrdinal) return unitById.get(byOrdinal) || null;
    }
    const title = parts[parts.length - 1];
    const matches = titleCandidates((unit) => unit.title === title);
    if (matches.length === 1) return matches[0];
  }
  const bareTitle = normalized.includes("::") ? normalized.split("::").pop() : normalized;
  const titleOnly = titleCandidates((unit) => unit.title === bareTitle);
  if (titleOnly.length === 1) return titleOnly[0];
  return null;
}

function resolveInPublication(bookSlug, ref) {
  const publication = publicationBySlug.get(bookSlug);
  if (!publication) return null;
  const direct = resolveUnitRef(ref);
  if (direct && direct.publication_id === publication.id) return direct;
  const title = String(ref || "").includes("::") ? String(ref).split("::").pop() : String(ref || "");
  const matches = titleCandidates((unit) => unit.publication_id === publication.id && unit.title === title);
  return matches.length === 1 ? matches[0] : null;
}

function resolveLeafRequirementGroup(ref, groupRows) {
  const normalized = String(ref || "").replace(/::::/g, "::");
  const parts = normalized.split("::");
  const title = parts[parts.length - 1];
  const publication = parts.length >= 2 ? publicationBySlug.get(parts[0]) : null;
  const titleLower = String(title || "").toLowerCase();
  let candidates = publication
    ? units.filter((unit) => unit.publication_id === publication.id
      && (unit.title.toLowerCase() === titleLower || unit.title.toLowerCase().endsWith(` ${titleLower}`)))
    : units.filter((unit) => unit.title.toLowerCase() === titleLower);
  if (!candidates.length && publication) {
    candidates = units.filter((unit) => unit.publication_id === publication.id
      && unit.title.toLowerCase().startsWith(`${titleLower},`));
  }
  if (candidates.length === 1) return candidates[0];
  const totalWords = groupRows.reduce((sum, row) => sum + Number(row.words || 0), 0);
  const close = candidates
    .map((unit) => ({ unit, diff: Math.abs(Number(unit.words || 0) - totalWords) }))
    .filter(({ unit, diff }) => diff <= Math.max(2, Math.ceil(Number(unit.words || 0) * 0.002)))
    .sort((a, b) => a.diff - b.diff);
  if (close.length && (close.length === 1 || close[0].diff < close[1].diff)) return close[0].unit;
  return null;
}

function resolveAssignmentSpan(bookSlug, ref) {
  const direct = resolveInPublication(bookSlug, ref);
  if (direct) return { start: direct.ordinal, end: direct.ordinal, title: direct.title };
  const publication = publicationBySlug.get(bookSlug);
  const title = String(ref || "").trim();
  if (!publication || !title) return null;
  const lower = title.toLowerCase();
  const matches = units.filter((unit) => unit.publication_id === publication.id
    && (unit.title.toLowerCase() === lower
      || unit.title.toLowerCase().startsWith(`${lower},`)
      || unit.title.toLowerCase().startsWith(`${lower} `)))
    .sort((a, b) => a.ordinal - b.ordinal);
  if (!matches.length) return null;
  return { start: matches[0].ordinal, end: matches.at(-1).ordinal, title: matches.length === 1 ? matches[0].title : title };
}

function makeReport() {
  const report = {
    counts: {},
    skipped: {},
    not_migrated: [
      "events: non-reading operational kinds remain infrastructure audit",
      "club_scores",
      "infrastructure tables",
    ],
  };
  report.bump = (table, key, n = 1) => {
    report.counts[table] ??= 0;
    report.counts[table] += n;
  };
  report.skip = (table, reason, row = null) => {
    const key = `${table}:${reason}`;
    report.skipped[key] ??= 0;
    report.skipped[key] += 1;
    if (row && !report.skipped[`${key}:samples`]) {
      report.skipped[`${key}:samples`] = [];
    }
    if (row && report.skipped[`${key}:samples`].length < 4) {
      report.skipped[`${key}:samples`].push(row.id ?? row.account_id ?? null);
    }
  };
  return report;
}

const mapList = (rows, fn) => rows.map(fn);

export function buildDomainPlan(snapshot) {
  const src = snapshot.tables || {};
  const report = makeReport();
  const accounts = src.accounts || [];
  const sections = src.sections || [];
  const memberships = src.section_memberships || [];
  const clubs = src.clubs || [];
  const clubMembers = src.club_members || [];
  const assignments = src.assignments || [];
  const claims = src.claims || [];
  const challenges = src.challenges || [];
  const verdicts = src.verdicts || [];
  const notes = src.notes || [];
  const reading = src.reading || [];
  const flags = src.flags || [];
  const reviews = src.reviews || [];
  const notifications = src.notifications || [];
  const messages = src.messages || [];
  const chatMessages = src.chat_messages || [];
  const handouts = src.handouts || [];
  const clubTexts = src.club_texts || [];
  const gameContent = src.game_content || [];
  const leafRequirements = src.leaf_requirements || [];
  const intertextLinks = src.intertext_links || [];
  const atlasAttention = src.atlas_attention || [];
  const atlasClearances = src.atlas_clearances || [];
  const definitions = src.definitions || [];
  const definitionVotes = src.definition_votes || [];
  const votes = src.votes || [];
  const lifts = src.lifts || [];
  const traces = src.traces || [];
  const structureMarks = src.structure_marks || [];
  const standing = src.standing || [];
  const events = src.events || [];

  const accountIds = new Set(accounts.map((row) => row.id));
  const sectionIds = new Set(sections.map((row) => row.id));
  const clubIds = new Set(clubs.map((row) => row.id));
  const accountById = new Map(accounts.map((row) => [row.id, row]));
  const noteById = new Map(notes.map((row) => [row.id, row]));
  const sectionById = new Map(sections.map((row) => [row.id, row]));

  const rows = {
    account: [],
    club: [],
    membership: [],
    membership_history: [],
    circle: [],
    circle_membership: [],
    assignment: [],
    claim: [],
    challenge: [],
    verdict: [],
    conversation: [],
    conversation_participant: [],
    message: [],
    message_vote: [],
    circle_text: [],
    handout: [],
    definition: [],
    definition_vote: [],
    annotation: [],
    selector: [],
    checkpoint_response: [],
    annotation_vote: [],
    annotation_vote_review: [],
    annotation_lift: [],
    annotation_trace: [],
    structure_mark: [],
    standing: [],
    leaf_requirement: [],
    leaf_state: [],
    game_content: [],
    intertext_link: [],
    notification: [],
    attention_event: [],
    atlas_clearance: [],
    judgment: [],
    judgment_review: [],
    definition_by_id: new Map(),
    annotation_by_id: new Map(),
    checkpoint_by_id: new Map(),
    message_by_source: new Map(),
    assignment_by_id: new Map(),
    claim_by_id: new Map(),
    reading_event: [],
  };

  // ---- identity -----------------------------------------------------------
  for (const account of accounts) {
    if (!["pupil", "teacher"].includes(account.role)) {
      report.skip("account", "invalid_role", account);
      continue;
    }
    rows.account.push({
      id: account.id,
      identifier: account.identifier,
      role: account.role,
      pen_name: account.pen_name ?? null,
      provenance: account.provenance,
      active: account.active,
      archived_at: account.archived_at ?? null,
      archived_by: accountIds.has(account.archived_by) ? account.archived_by : null,
      consent_by: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(account.outside_consent_by || "")) && accountIds.has(account.outside_consent_by)
        ? account.outside_consent_by : null,
      consent_mode: account.outside_consent_by === "self" ? "self" : null,
      created_at: account.created_at,
      is_operator: Boolean(account.is_operator),
      banned_at: account.banned_at ?? null,
      ban_reason: account.ban_reason ?? null,
      banned_by: accountIds.has(account.banned_by) ? account.banned_by : null,
    });
  }
  report.bump("account", "rows", rows.account.length);

  // ---- reading events -----------------------------------------------------
  const eventKindMap = {
    beat: "heartbeat",
    note: "annotate",
    open: "open",
    complete: "complete",
  };
  for (const event of events) {
    const kind = eventKindMap[event.kind];
    if (!kind) {
      report.skip("reading_event", `kind:${event.kind}`, event);
      continue;
    }
    if (!accountIds.has(event.account_id) || !event.at) {
      report.skip("reading_event", "missing_account_or_time", event);
      continue;
    }
    const unit = resolveUnitRef(event.unit);
    if (!unit) {
      report.skip("reading_event", "unit_not_resolved", event);
      continue;
    }
    rows.reading_event.push({
      id: deterministicUlid(`event:${event.id}`),
      account_id: event.account_id,
      publication_id: unit.publication_id,
      unit_id: unit.id,
      kind,
      seconds: Math.max(0, Math.round(Number(event.seconds) || 0)),
      position: event.leaf === null || event.leaf === undefined ? null : JSON.stringify({ leaf: Number(event.leaf) }),
      occurred_at: event.at,
      client: null,
      idempotency_key: `event:${event.id}`,
    });
  }
  report.bump("reading_event", "rows", rows.reading_event.length);

  // ---- learning: clubs, memberships, circles ------------------------------
  for (const section of sections) {
    if (!accountIds.has(section.teacher_id)) {
      report.skip("club", "missing_owner", section);
      continue;
    }
    rows.club.push({
      id: section.id,
      name: section.name,
      owner_account_id: section.teacher_id,
      status: section.archived_at ? "archived" : "active",
      archived_at: section.archived_at ?? null,
      archived_by: accountIds.has(section.archived_by) ? section.archived_by : null,
      created_at: section.created_at,
    });
  }
  report.bump("club", "rows", rows.club.length);

  // One target Membership per (club, account). The current schema keeps history
  // as multiple rows, but the target has UNIQUE(club_id, account_id).
  const membershipsByPair = new Map();
  for (const membership of memberships) {
    if (!sectionIds.has(membership.section_id) || !accountIds.has(membership.account_id)) {
      report.skip("membership", "missing_club_or_account", membership);
      continue;
    }
    const key = `${membership.section_id}|${membership.account_id}`;
    const previous = membershipsByPair.get(key);
    const previousActive = previous && !previous.ended_at;
    const currentActive = !membership.ended_at;
    if (!previous || (currentActive && !previousActive) || (currentActive === previousActive && String(membership.started_at) > String(previous.started_at))) {
      membershipsByPair.set(key, membership);
    }
  }
  for (const membership of membershipsByPair.values()) {
    const account = accountById.get(membership.account_id);
    rows.membership.push({
      id: deterministicUuid(`membership:${membership.section_id}:${membership.account_id}`),
      club_id: membership.section_id,
      account_id: membership.account_id,
      role: account?.role === "teacher" ? "club_lead" : "reader",
      status: membership.ended_at ? "left" : "active",
      joined_at: membership.started_at,
      left_at: membership.ended_at ?? null,
    });
  }
  report.bump("membership", "rows", rows.membership.length);

  const membershipHistorySeen = new Set();
  for (const membership of memberships) {
    if (!sectionIds.has(membership.section_id) || !accountIds.has(membership.account_id)) continue;
    const key = `${membership.section_id}|${membership.account_id}|${membership.started_at}`;
    if (membershipHistorySeen.has(key)) continue;
    membershipHistorySeen.add(key);
    const account = accountById.get(membership.account_id);
    rows.membership_history.push({
      id: deterministicUuid(`membership-history:${key}`),
      club_id: membership.section_id,
      account_id: membership.account_id,
      role: account?.role === "teacher" ? "club_lead" : "reader",
      joined_at: membership.started_at,
      left_at: membership.ended_at ?? null,
    });
  }
  report.bump("membership_history", "rows", rows.membership_history.length);

  for (const club of clubs) {
    if (!sectionIds.has(club.section_id)) {
      report.skip("circle", "missing_club", club);
      continue;
    }
    rows.circle.push({
      id: club.id,
      club_id: club.section_id,
      name: club.name,
      charter: club.charter ?? null,
      status: club.archived_at || club.active === false ? "archived" : "active",
      archived_at: club.archived_at ?? null,
      archived_by: accountIds.has(club.archived_by) ? club.archived_by : null,
      created_at: club.created_at,
    });
  }
  report.bump("circle", "rows", rows.circle.length);

  for (const member of clubMembers) {
    if (!clubIds.has(member.club_id) || !accountIds.has(member.account_id)) {
      report.skip("circle_membership", "missing_circle_or_account", member);
      continue;
    }
    rows.circle_membership.push({
      circle_id: member.club_id,
      account_id: member.account_id,
      role: member.role === "host" ? "host" : "member",
      joined_at: member.joined_at,
      left_at: null,
    });
  }
  report.bump("circle_membership", "rows", rows.circle_membership.length);

  // ---- definitions --------------------------------------------------------
  for (const definition of definitions) {
    const publication = publicationBySlug.get(definition.book);
    if (!publication) {
      report.skip("definition", "missing_publication", definition);
      continue;
    }
    const unit = resolveInPublication(definition.book, definition.unit);
    if (!unit) report.skip("definition", "unit_not_resolved", definition);
    rows.definition.push({
      id: definition.id,
      publication_id: publication.id,
      unit_id: unit?.id ?? null,
      club_id: sectionIds.has(definition.section_id) ? definition.section_id : null,
      word: definition.word,
      language: definition.language,
      cefr: definition.cefr ?? null,
      body: definition.body,
      example: definition.example ?? null,
      quote: definition.quote ?? null,
      contributor_account_id: accountIds.has(definition.account_id) ? definition.account_id : null,
      active: Boolean(definition.active),
      created_at: definition.created_at,
    });
    rows.definition_by_id.set(definition.id, publication);
  }
  report.bump("definition", "rows", rows.definition.length);

  for (const vote of definitionVotes) {
    if (!rows.definition_by_id.has(vote.definition_id) || !accountIds.has(vote.account_id)) {
      report.skip("definition_vote", "missing_definition_or_account", vote);
      continue;
    }
    if (![-1, 0, 1].includes(Number(vote.value))) {
      report.skip("definition_vote", "invalid_value", vote);
      continue;
    }
    rows.definition_vote.push({
      id: vote.id,
      definition_id: vote.definition_id,
      account_id: vote.account_id,
      value: Number(vote.value),
      created_at: vote.created_at,
    });
  }
  report.bump("definition_vote", "rows", rows.definition_vote.length);

  // ---- annotations and checkpoints ---------------------------------------
  const notePlan = [];
  for (const note of notes) {
    const tag = String(note.tag || "");
    if (tag.startsWith("checkpoint:")) {
      notePlan.push({ note, route: "checkpoint" });
      continue;
    }
    if (["discourse_prompt", "discourse_working", "discourse_done", "board_answer", "board_comment"].includes(tag)) {
      notePlan.push({ note, route: "discourse" });
      continue;
    }
    const unit = resolveUnitRef(note.unit);
    if (!unit) {
      notePlan.push({ note, route: "orphan" });
      report.skip("annotation", "unit_not_resolved", note);
      continue;
    }
    notePlan.push({ note, route: "annotation", unit });
  }

  for (const item of notePlan) {
    if (item.route !== "annotation") continue;
    const { note, unit } = item;
    const id = deterministicUlid(`note:${note.id}`);
    rows.annotation.push({
      id,
      account_id: note.account_id,
      publication_id: unit.publication_id,
      unit_id: unit.id,
      body: note.body,
      visibility: note.shared ? "club" : "private",
      tag: note.tag || "observation",
      subtype: note.subtype ?? null,
      thread_id: null,
      parent_id: null,
      held_at: note.held_at ?? null,
      held_reason: note.held_reason ?? null,
      created_at: note.created_at,
      deleted_at: note.deleted_at ?? null,
    });
    rows.annotation_by_id.set(note.id, { id, unit, accountId: note.account_id });
    rows.selector.push({
      annotation_id: id,
      quote: note.quote ?? "",
      prefix: note.prefix ?? "",
      suffix: note.suffix ?? "",
      start_offset: Math.max(0, Math.min(Number(note.from_word) || 0, Number(note.to_word) || 0)),
      end_offset: Math.max(Number(note.from_word) || 0, Number(note.to_word) || 0),
      text_hash: note.text_hash || unit.text_hash,
    });
  }
  for (const item of notePlan) {
    if (item.route !== "annotation") continue;
    const note = item.note;
    const row = rows.annotation.find((entry) => entry.id === rows.annotation_by_id.get(note.id)?.id);
    row.thread_id = note.thread_id ? rows.annotation_by_id.get(note.thread_id)?.id ?? null : null;
    row.parent_id = note.parent_id ? rows.annotation_by_id.get(note.parent_id)?.id ?? null : null;
  }
  report.bump("annotation", "rows", rows.annotation.length);

  // CheckpointResponse keeps checkpoint notes out of Annotation. The prompt text
  // is not stored separately in the current schema; the prompt key is preserved
  // and the current tag is used as the prompt placeholder.
  const checkpointSeen = new Map();
  for (const item of notePlan) {
    if (item.route !== "checkpoint") continue;
    const note = item.note;
    const unit = resolveUnitRef(note.unit);
    if (!unit) {
      report.skip("checkpoint_response", "unit_not_resolved", note);
      continue;
    }
    const promptKey = String(note.tag).slice("checkpoint:".length);
    const key = `${note.account_id}|${unit.id}|${promptKey}`;
    if (checkpointSeen.has(key)) {
      report.skip("checkpoint_response", "duplicate_prompt_key", note);
      continue;
    }
    checkpointSeen.set(key, note);
    const checkpointId = deterministicUlid(`checkpoint:${note.id}`);
    rows.checkpoint_by_id.set(note.id, checkpointId);
    rows.checkpoint_response.push({
      id: checkpointId,
      account_id: note.account_id,
      publication_id: unit.publication_id,
      unit_id: unit.id,
      prompt_key: promptKey,
      prompt: promptKey,
      response: note.body,
      created_at: note.created_at,
      updated_at: note.created_at,
      deleted_at: note.deleted_at ?? null,
    });
  }
  report.bump("checkpoint_response", "rows", rows.checkpoint_response.length);

  // ---- annotation votes / lifts / traces / structure marks ----------------
  for (const vote of votes) {
    const annotation = rows.annotation_by_id.get(vote.note_id);
    const sourceNote = noteById.get(vote.note_id);
    const isDiscourseMessage = sourceNote
      && ["discourse_prompt", "discourse_working", "discourse_done", "board_answer", "board_comment"].includes(sourceNote.tag);
    if (!annotation && isDiscourseMessage) {
      if (!accountIds.has(vote.voter_id)) {
        report.skip("message_vote", "missing_voter", vote);
        continue;
      }
      if (![-1, 0, 1].includes(Number(vote.value))) {
        report.skip("message_vote", "invalid_value", vote);
        continue;
      }
      rows.message_vote.push({
        id: vote.id,
        message_id: deterministicUlid(`message:note:${sourceNote.id}`),
        account_id: vote.voter_id,
        value: Number(vote.value),
        reason: vote.reason ?? null,
        restatement: vote.restatement ?? "",
        q: vote.q === null || vote.q === undefined ? null : Number(vote.q),
        created_at: vote.created_at,
        updated_at: vote.updated_at,
      });
      continue;
    }
    if (!annotation) {
      report.skip("annotation_vote", "annotation_not_migrated", vote);
      continue;
    }
    if (!accountIds.has(vote.voter_id)) {
      report.skip("annotation_vote", "missing_voter", vote);
      continue;
    }
    if (![-1, 0, 1].includes(Number(vote.value))) {
      report.skip("annotation_vote", "invalid_value", vote);
      continue;
    }
    rows.annotation_vote.push({
      id: vote.id,
      annotation_id: annotation.id,
      account_id: vote.voter_id,
      value: Number(vote.value),
      reason: vote.reason ?? null,
      restatement: vote.restatement ?? "",
      q: vote.q === null || vote.q === undefined ? null : Number(vote.q),
      created_at: vote.created_at,
      updated_at: vote.updated_at,
    });
  }
  report.bump("annotation_vote", "rows", rows.annotation_vote.length);
  report.bump("message_vote", "rows", rows.message_vote.length);

  for (const review of reviews) {
    if (!rows.annotation_vote.some((entry) => entry.id === review.vote_id)) {
      report.skip("annotation_vote_review", "annotation_vote_not_migrated", review);
      continue;
    }
    if (!accountIds.has(review.reviewed_by)) {
      report.skip("annotation_vote_review", "missing_reviewer", review);
      continue;
    }
    if (!["upheld", "failed"].includes(review.outcome)) {
      report.skip("annotation_vote_review", "invalid_outcome", review);
      continue;
    }
    rows.annotation_vote_review.push({
      id: review.id,
      annotation_vote_id: review.vote_id,
      outcome: review.outcome,
      note: review.note ?? null,
      reviewed_by: review.reviewed_by,
      created_at: review.created_at,
    });
  }
  report.bump("annotation_vote_review", "rows", rows.annotation_vote_review.length);

  for (const lift of lifts) {
    const annotation = rows.annotation_by_id.get(lift.note_id);
    if (!annotation || !accountIds.has(lift.account_id)) {
      report.skip("annotation_lift", "missing_annotation_or_account", lift);
      continue;
    }
    rows.annotation_lift.push({
      id: lift.id,
      annotation_id: annotation.id,
      account_id: lift.account_id,
      reason: lift.reason,
      created_at: lift.created_at,
    });
  }
  report.bump("annotation_lift", "rows", rows.annotation_lift.length);

  for (const trace of traces) {
    const annotation = rows.annotation_by_id.get(trace.source_note_id);
    const publication = publicationBySlug.get(trace.target_book);
    const unit = resolveInPublication(trace.target_book, trace.target_unit);
    if (!annotation || !publication || !accountIds.has(trace.account_id)) {
      report.skip("annotation_trace", "missing_annotation_target_or_account", trace);
      continue;
    }
    rows.annotation_trace.push({
      id: trace.id,
      account_id: trace.account_id,
      source_annotation_id: annotation.id,
      target_publication_id: publication.id,
      target_unit_id: unit?.id ?? null,
      relation: trace.relation,
      evidence: trace.evidence ?? null,
      status: trace.status,
      created_at: trace.created_at,
    });
  }
  report.bump("annotation_trace", "rows", rows.annotation_trace.length);

  for (const mark of structureMarks) {
    const publication = publicationBySlug.get(mark.book);
    const unit = resolveInPublication(mark.book, mark.unit);
    if (!publication || !unit) {
      report.skip("structure_mark", "unit_not_resolved", mark);
      continue;
    }
    rows.structure_mark.push({
      id: mark.id,
      publication_id: publication.id,
      unit_id: unit.id,
      kind: mark.kind,
      from_word: Math.min(Number(mark.from_word) || 0, Number(mark.to_word) || 0),
      to_word: Math.max(Number(mark.from_word) || 0, Number(mark.to_word) || 0),
      quote: mark.quote ?? null,
      label: mark.label ?? null,
      account_id: accountIds.has(mark.account_id) ? mark.account_id : null,
      created_at: mark.created_at,
      active: Boolean(mark.active),
    });
  }
  report.bump("structure_mark", "rows", rows.structure_mark.length);

  // Field-local standing is a decaying demonstration projection. Preserve the
  // current rows as a target read model; club_scores remains recompute-on-read.
  for (const row of standing) {
    const unit = resolveUnitRef(row.field_key);
    if (!unit || !accountIds.has(row.account_id)) {
      report.skip("standing", "unit_or_account_not_resolved", row);
      continue;
    }
    rows.standing.push({
      account_id: row.account_id,
      unit_id: unit.id,
      field_key: row.field_key,
      value: row.value,
      updated_at: row.updated_at,
    });
  }
  report.bump("standing", "rows", rows.standing.length);

  // ---- reading progress ---------------------------------------------------
  const leafStateByKey = new Map();
  for (const row of reading) {
    const unit = resolveUnitRef(row.unit);
    if (!unit || !accountIds.has(row.account_id)) {
      report.skip("leaf_state", "unit_not_resolved_or_missing_account", row);
      continue;
    }
    const key = `${row.account_id}|${unit.id}|${row.leaf}`;
    const candidate = {
      account_id: row.account_id,
      unit_id: unit.id,
      leaf: Number(row.leaf),
      seconds: Math.round(Number(row.seconds) || 0),
      last_beat: row.last_beat ?? null,
    };
    const previous = leafStateByKey.get(key);
    if (previous) {
      report.skip("leaf_state", "duplicate_leaf_row", row);
      const newer = String(candidate.last_beat || "") > String(previous.last_beat || "")
        || (String(candidate.last_beat || "") === String(previous.last_beat || "") && candidate.seconds > previous.seconds);
      if (newer) leafStateByKey.set(key, candidate);
    } else {
      leafStateByKey.set(key, candidate);
    }
  }
  rows.leaf_state = [...leafStateByKey.values()];
  report.bump("leaf_state", "rows", rows.leaf_state.length);

  const leafRequirementSeen = new Set();
  const leafRequirementGroups = new Map();
  for (const requirement of leafRequirements) {
    const key = String(requirement.unit || "");
    if (!leafRequirementGroups.has(key)) leafRequirementGroups.set(key, []);
    leafRequirementGroups.get(key).push(requirement);
  }
  const leafRequirementUnits = new Map();
  for (const [ref, groupRows] of leafRequirementGroups) {
    const unit = resolveUnitRef(ref) || resolveLeafRequirementGroup(ref, groupRows);
    if (unit) leafRequirementUnits.set(ref, unit);
  }
  for (const requirement of leafRequirements) {
    const unit = leafRequirementUnits.get(String(requirement.unit || ""));
    if (!unit) {
      report.skip("leaf_requirement", "unit_not_resolved", requirement);
      continue;
    }
    const key = `${unit.id}|${requirement.leaf}`;
    if (leafRequirementSeen.has(key)) {
      report.skip("leaf_requirement", "duplicate_unit_leaf", requirement);
      continue;
    }
    leafRequirementSeen.add(key);
    rows.leaf_requirement.push({
      unit_id: unit.id,
      leaf: Number(requirement.leaf),
      words: Number(requirement.words),
      need: Number(requirement.need),
    });
  }
  report.bump("leaf_requirement", "rows", rows.leaf_requirement.length);

  // ---- reading content / social ------------------------------------------
  for (const content of gameContent) {
    const publication = publicationBySlug.get(content.book);
    const unit = resolveInPublication(content.book, content.unit);
    if (!publication || !unit) {
      report.skip("game_content", "unit_not_resolved", content);
      continue;
    }
    rows.game_content.push({
      id: content.id,
      kind: content.kind,
      publication_id: publication.id,
      unit_id: unit.id,
      slug: content.slug,
      body: JSON.stringify(content.body ?? {}),
      published: Boolean(content.published),
      version: Number(content.version) || 1,
      updated_at: content.updated_at,
    });
  }
  report.bump("game_content", "rows", rows.game_content.length);

  for (const link of intertextLinks) {
    const fromPublication = publicationBySlug.get(link.source_book);
    const toPublication = publicationBySlug.get(link.target_book);
    if (!fromPublication || !toPublication || !accountIds.has(link.account_id)) {
      report.skip("intertext_link", "publication_or_account_not_resolved", link);
      continue;
    }
    rows.intertext_link.push({
      id: deterministicUlid(`intertext:${link.id}`),
      from_publication_id: fromPublication.id,
      from_unit_id: resolveInPublication(link.source_book, link.source_unit)?.id ?? null,
      to_work_id: toPublication.work_id,
      to_unit_id: resolveInPublication(link.target_book, link.target_unit)?.id ?? null,
      created_by: link.account_id,
      note: link.evidence ?? null,
      status: link.status,
      created_at: link.created_at,
      relation: link.relation,
      evidence: link.evidence ?? null,
      from_quote: link.source_quote ?? null,
      from_start: Number(link.source_from),
      from_end: Number(link.source_to),
      to_quote: link.target_quote ?? null,
      to_start: Number(link.target_from),
      to_end: Number(link.target_to),
    });
  }
  report.bump("intertext_link", "rows", rows.intertext_link.length);

  for (const notification of notifications) {
    if (!accountIds.has(notification.account_id)) {
      report.skip("notification", "missing_account", notification);
      continue;
    }
    rows.notification.push({
      id: deterministicUlid(`notification:${notification.id}`),
      account_id: notification.account_id,
      kind: notification.kind,
      object_type: null,
      object_id: null,
      read_at: notification.read_at ?? null,
      created_at: notification.created_at,
      club_id: sectionIds.has(notification.section_id) ? notification.section_id : null,
      actor_id: accountIds.has(notification.actor_id) ? notification.actor_id : null,
      target_url: notification.target_url ?? null,
      preview: notification.preview ?? null,
      dismissed_at: notification.dismissed_at ?? null,
    });
  }
  report.bump("notification", "rows", rows.notification.length);

  for (const attention of atlasAttention) {
    const publication = publicationBySlug.get(attention.book);
    const unit = resolveInPublication(attention.book, attention.unit);
    if (!publication || !unit || !accountIds.has(attention.account_id)) {
      report.skip("attention_event", "unit_not_resolved_or_missing_account", attention);
      continue;
    }
    rows.attention_event.push({
      id: deterministicUlid(`attention:${attention.account_id}:${attention.book}:${attention.unit}:${attention.last_beat}`),
      account_id: attention.account_id,
      publication_id: publication.id,
      unit_id: unit.id,
      seconds: Math.round(Number(attention.seconds) || 0),
      occurred_at: attention.last_beat,
    });
  }
  report.bump("attention_event", "rows", rows.attention_event.length);

  for (const clearance of atlasClearances) {
    const gateway = publicationBySlug.get(clearance.gateway_book);
    if (!gateway || !accountIds.has(clearance.account_id)) {
      report.skip("atlas_clearance", "missing_gateway_or_account", clearance);
      continue;
    }
    rows.atlas_clearance.push({
      id: deterministicUlid(`clearance:${clearance.account_id}:${clearance.box}:${clearance.gateway_book}`),
      account_id: clearance.account_id,
      lens_id: null,
      gateway_work_id: gateway.work_id,
      attention_seconds: Math.round(Number(clearance.attention_seconds) || 0),
      created_at: clearance.cleared_at,
    });
  }
  report.bump("atlas_clearance", "rows", rows.atlas_clearance.length);

  // ---- learning content ---------------------------------------------------
  for (const assignment of assignments) {
    if (!sectionIds.has(assignment.section_id) || !accountIds.has(assignment.created_by)) {
      report.skip("assignment", "missing_club_or_creator", assignment);
      continue;
    }
    const publication = publicationBySlug.get(assignment.book);
    const span = resolveAssignmentSpan(assignment.book, assignment.unit);
    if (!publication || !span) {
      report.skip("assignment", "unit_not_resolved", assignment);
      continue;
    }
    const id = deterministicUlid(`assignment:${assignment.id}`);
    rows.assignment_by_id.set(assignment.id, id);
    rows.assignment.push({
      id,
      club_id: assignment.section_id,
      publication_id: publication.id,
      unit_start: span.start,
      unit_end: span.end,
      title: span.title,
      instructions: assignment.note ?? null,
      opens_at: null,
      due_at: assignment.due_on ?? null,
      created_by: assignment.created_by,
      status: assignment.archived ? "archived" : "open",
      created_at: assignment.created_at,
    });
  }
  report.bump("assignment", "rows", rows.assignment.length);

  for (const handout of handouts) {
    if (!sectionIds.has(handout.section_id)) {
      report.skip("handout", "missing_club", handout);
      continue;
    }
    rows.handout.push({
      id: handout.id,
      club_id: handout.section_id,
      circle_id: clubIds.has(handout.club_id) ? handout.club_id : null,
      created_by: accountIds.has(handout.created_by) ? handout.created_by : null,
      title: handout.title,
      source: handout.source,
      body: handout.body,
      words: Number(handout.words),
      permission: Boolean(handout.permission),
      accepted_at: handout.accepted_at ?? null,
      created_at: handout.created_at,
      archived_at: handout.archived_at ?? null,
    });
  }
  report.bump("handout", "rows", rows.handout.length);

  for (const text of clubTexts) {
    if (!clubIds.has(text.club_id)) {
      report.skip("circle_text", "missing_circle", text);
      continue;
    }
    const publication = publicationBySlug.get(text.book);
    if (!publication) {
      report.skip("circle_text", "missing_publication", text);
      continue;
    }
    rows.circle_text.push({
      circle_id: text.club_id,
      publication_id: publication.id,
      added_by: accountIds.has(text.added_by) ? text.added_by : null,
      added_at: text.added_at,
    });
  }
  report.bump("circle_text", "rows", rows.circle_text.length);

  for (const claim of claims) {
    const annotation = rows.annotation_by_id.get(claim.annotation_id);
    if (!annotation) {
      report.skip("claim", "annotation_not_migrated", claim);
      continue;
    }
    if (!sectionIds.has(claim.club_id) || !accountIds.has(claim.created_by)) {
      report.skip("claim", "missing_club_or_creator", claim);
      continue;
    }
    const publication = publicationBySlug.get(annotation.unit.source ?? null);
    const targetPublicationId = annotation.unit.publication_id;
    const targetUnitId = annotation.unit.id;
    const id = deterministicUlid(`claim:${claim.id}`);
    rows.claim_by_id.set(claim.id, id);
    const status = ["provisional", "challenged", "settled", "withdrawn"].includes(claim.status) ? claim.status : "provisional";
    rows.claim.push({
      id,
      club_id: claim.club_id,
      assignment_id: rows.assignment_by_id.get(claim.assignment_id) ?? null,
      publication_id: targetPublicationId,
      unit_id: targetUnitId,
      annotation_id: annotation.id,
      element: claim.element,
      status,
      created_by: claim.created_by,
      created_at: claim.created_at,
      settled_at: claim.settled_at ?? null,
    });
  }
  report.bump("claim", "rows", rows.claim.length);

  for (const challenge of challenges) {
    const claimId = rows.claim_by_id.get(challenge.claim_id);
    if (!claimId || !accountIds.has(challenge.account_id)) {
      report.skip("challenge", "claim_or_account_not_migrated", challenge);
      continue;
    }
    const status = ["open", "upheld", "rejected"].includes(challenge.status) ? challenge.status : "open";
    rows.challenge.push({
      id: deterministicUlid(`challenge:${challenge.id}`),
      claim_id: claimId,
      account_id: challenge.account_id,
      argument: challenge.argument ?? "",
      evidence_id: challenge.evidence_id ? rows.annotation_by_id.get(challenge.evidence_id)?.id ?? null : null,
      status,
      created_at: challenge.created_at,
    });
  }
  report.bump("challenge", "rows", rows.challenge.length);

  for (const verdict of verdicts) {
    const claimId = rows.claim_by_id.get(verdict.claim_id);
    if (!claimId || !accountIds.has(verdict.decided_by)) {
      report.skip("verdict", "claim_or_decider_not_migrated", verdict);
      continue;
    }
    const outcome = ["sustained", "revised", "rejected"].includes(verdict.verdict) ? verdict.verdict : "rejected";
    rows.verdict.push({
      id: deterministicUlid(`verdict:${verdict.id}`),
      claim_id: claimId,
      verdict: outcome,
      rationale: verdict.rationale ?? "",
      decided_by: verdict.decided_by,
      decided_at: verdict.decided_at,
    });
  }
  report.bump("verdict", "rows", rows.verdict.length);

  // ---- conversations, messages, and message safety judgments -------------
  const messageAudit = [];
  const conversationRows = new Map();
  const participantRows = new Map();

  const addParticipant = (conversationId, accountId, role) => {
    if (!accountIds.has(accountId)) return;
    participantRows.set(`${conversationId}|${accountId}`, {
      conversation_id: conversationId,
      account_id: accountId,
      role,
    });
  };

  const privateThreads = new Map();
  for (const message of messages) {
    const key = `${message.section_id}|${message.reader_id}|${message.steward_id}`;
    if (!privateThreads.has(key)) privateThreads.set(key, []);
    privateThreads.get(key).push(message);
  }
  for (const [key, thread] of privateThreads.entries()) {
    const [sectionId, readerId, stewardId] = key.split("|");
    if (!sectionIds.has(sectionId) || !accountIds.has(readerId) || !accountIds.has(stewardId)) {
      for (const message of thread) report.skip("conversation", "missing_thread_participant", message);
      continue;
    }
    const conversationId = deterministicUlid(`conversation:private:${key}`);
    const first = thread[0];
    const firstNote = first.note_id ? rows.annotation_by_id.get(first.note_id) : null;
    conversationRows.set(conversationId, {
      id: conversationId,
      club_id: sectionId,
      publication_id: null,
      unit_id: null,
      visibility: "private",
      created_by: readerId,
      created_at: first.created_at,
      kind: "private",
      context_annotation_id: firstNote?.id ?? null,
      context_quote: first.quote ?? null,
    });
    addParticipant(conversationId, readerId, "reader");
    addParticipant(conversationId, stewardId, "steward");
    for (const message of thread) {
      const messageId = deterministicUlid(`message:${message.id}`);
      rows.message_by_source.set(`message:${message.id}`, messageId);
      rows.message.push({
        id: messageId,
        conversation_id: conversationId,
        account_id: message.sender_id,
        body: message.body,
        created_at: message.created_at,
        deleted_at: null,
        read_at: message.read_at ?? null,
        held: Boolean(message.held),
        kind: "private_message",
        state: null,
      });
      if (message.audit !== null && message.audit !== undefined) {
        messageAudit.push({ message, messageId });
      }
    }
  }

  const chatThreads = new Map();
  for (const message of chatMessages) {
    const key = `${message.section_id}|${message.book}`;
    if (!chatThreads.has(key)) chatThreads.set(key, []);
    chatThreads.get(key).push(message);
  }
  for (const [key, thread] of chatThreads.entries()) {
    const [sectionId, book] = key.split("|");
    if (!sectionIds.has(sectionId)) {
      for (const message of thread) report.skip("conversation", "missing_section", message);
      continue;
    }
    const first = thread[0];
    const publication = book === "class" ? null : publicationBySlug.get(book);
    const conversationId = deterministicUlid(`conversation:chat:${key}`);
    conversationRows.set(conversationId, {
      id: conversationId,
      club_id: sectionId,
      publication_id: publication?.id ?? null,
      unit_id: null,
      visibility: "club",
      created_by: first.account_id,
      created_at: first.created_at,
      kind: "class_chat",
      context_annotation_id: null,
      context_quote: null,
    });
    for (const membership of rows.membership.filter((row) => row.club_id === sectionId && row.status === "active")) {
      addParticipant(conversationId, membership.account_id, "member");
    }
    for (const message of thread) {
      const messageId = deterministicUlid(`message:${message.id}`);
      rows.message_by_source.set(`message:${message.id}`, messageId);
      rows.message.push({
        id: messageId,
        conversation_id: conversationId,
        account_id: message.account_id,
        body: message.body,
        created_at: message.created_at,
        deleted_at: message.deleted_at ?? null,
        read_at: null,
        held: false,
        kind: "class_chat",
        state: null,
      });
    }
  }

  // Discourse notes are private long-form prompt/response threads. The current
  // schema stores them as notes with a `discourse::<club>::<prompt>` unit;
  // Conversation/Message keeps them in Learning without pretending they are
  // passage annotations.
  const discourseThreads = new Map();
  for (const note of notes) {
    const tag = String(note.tag || "");
    if (!["discourse_prompt", "discourse_working", "discourse_done", "board_answer", "board_comment"].includes(tag)) continue;
    const [scheme, sectionId, promptId] = String(note.unit || "").split("::");
    if (scheme !== "discourse" || !sectionId || !promptId) {
      report.skip("conversation", "invalid_discourse_unit", note);
      continue;
    }
    if (!sectionIds.has(sectionId) || !accountIds.has(note.account_id)) {
      report.skip("conversation", "missing_discourse_club_or_account", note);
      continue;
    }
    const key = `${sectionId}|${promptId}`;
    if (!discourseThreads.has(key)) discourseThreads.set(key, []);
    discourseThreads.get(key).push(note);
  }
  for (const [key, thread] of discourseThreads.entries()) {
    const [sectionId, promptId] = key.split("|");
    const prompt = thread.find((note) => note.tag === "discourse_prompt") || thread[0];
    const conversationId = deterministicUlid(`conversation:discourse:${key}`);
    conversationRows.set(conversationId, {
      id: conversationId,
      club_id: sectionId,
      publication_id: null,
      unit_id: null,
      visibility: "private",
      created_by: prompt.account_id,
      created_at: prompt.created_at,
      kind: "discourse",
      context_annotation_id: null,
      context_quote: null,
    });
    for (const note of thread) {
      addParticipant(conversationId, note.account_id, note.tag === "discourse_prompt" ? "steward" : "reader");
      const messageId = deterministicUlid(`message:note:${note.id}`);
      rows.message.push({
        id: messageId,
        conversation_id: conversationId,
        account_id: note.account_id,
        body: note.body,
        created_at: note.created_at,
        deleted_at: note.deleted_at ?? null,
        read_at: null,
        held: false,
        kind: note.tag === "discourse_prompt" ? "discourse_prompt"
          : note.tag === "discourse_done" || note.tag === "discourse_working" ? "discourse_response"
            : note.tag,
        state: note.tag === "discourse_done" ? "done" : note.tag === "discourse_working" ? "working" : null,
      });
    }
  }
  rows.conversation = [...conversationRows.values()];
  rows.conversation_participant = [...participantRows.values()];
  report.bump("conversation", "rows", rows.conversation.length);
  report.bump("conversation_participant", "rows", rows.conversation_participant.length);
  report.bump("message", "rows", rows.message.length);

  // ---- assessment: message safety judgments ------------------------------
  const producerKind = (source) => {
    const text = String(source || "");
    if (/qwen/i.test(text) && /rules/i.test(text)) return "hybrid";
    if (/qwen/i.test(text)) return "model";
    if (/rules/i.test(text)) return "rule";
    return "unknown";
  };
  for (const { message, messageId } of messageAudit) {
    const audit = message.audit || {};
    const score = Number(audit.score);
    rows.judgment.push({
      id: deterministicUlid(`judgment:message:${message.id}`),
      subject_type: "message",
      subject_id: messageId,
      kind: "message_safety",
      producer_kind: producerKind(message.audit_source),
      provider: /qwen/i.test(String(message.audit_source || "")) ? "qwen" : null,
      model: null,
      model_version: null,
      prompt_version: null,
      prompt_hash: null,
      rule_version: null,
      policy_version: "legacy-unknown",
      input_hash: sha256(message.body),
      output: JSON.stringify({
        audit: message.audit,
        categories: message.categories ?? [],
        urgent: Boolean(message.urgent),
        audit_source: message.audit_source ?? null,
      }),
      output_schema_version: "legacy-message-audit",
      confidence: Number.isFinite(score) && score >= 0 && score <= 1 ? score : null,
      disposition: message.held ? "held" : "published",
      held_reason: message.held ? "legacy-held" : null,
      fallback: false,
      latency_ms: null,
      error_code: null,
      occurred_at: message.created_at,
      created_at: message.created_at,
      supersedes: null,
    });
  }
  for (const flag of flags) {
    const annotation = rows.annotation_by_id.get(flag.note_id);
    if (!annotation) {
      report.skip("judgment", "flag_annotation_not_migrated", flag);
      continue;
    }
    const score = Number(flag.score);
    const status = String(flag.status || "");
    const disposition = ["published", "held", "flagged", "proposed", "no_action", "error"].includes(status)
      ? status : (["dismissed", "cleared"].includes(status) ? "no_action" : "proposed");
    rows.judgment.push({
      id: deterministicUlid(`judgment:flag:${flag.id}`),
      subject_type: "annotation",
      subject_id: annotation.id,
      kind: "safety_flag",
      producer_kind: producerKind(flag.source),
      provider: /qwen/i.test(String(flag.source || "")) ? "qwen" : null,
      model: null,
      model_version: null,
      prompt_version: null,
      prompt_hash: null,
      rule_version: null,
      policy_version: "legacy-unknown",
      input_hash: sha256(flag.excerpt ?? ""),
      output: JSON.stringify({
        categories: flag.categories ?? [],
        score: flag.score,
        urgent: Boolean(flag.urgent),
        excerpt: flag.excerpt ?? null,
        source: flag.source ?? null,
      }),
      output_schema_version: "legacy-flag",
      confidence: Number.isFinite(score) && score >= 0 && score <= 1 ? score : null,
      disposition,
      held_reason: disposition === "held" ? (flag.categories || []).join(",") || null : null,
      fallback: false,
      latency_ms: null,
      error_code: null,
      occurred_at: flag.created_at,
      created_at: flag.created_at,
      supersedes: null,
    });
    if (flag.reviewed_by && accountIds.has(flag.reviewed_by)) {
      rows.judgment_review.push({
        id: deterministicUlid(`judgment-review:flag:${flag.id}`),
        judgment_id: deterministicUlid(`judgment:flag:${flag.id}`),
        reviewer_id: flag.reviewed_by,
        decision: status === "published" ? "accept" : status === "dismissed" ? "reject" : "override",
        note: null,
        created_at: flag.reviewed_at || flag.created_at,
      });
    }
  }

  // AI/review event proposals are evidence, not authoritative state. Keep them
  // in the judgment ledger when their subject migrated; leave operational event
  // kinds (logins, views, chat typing, housekeeping) in the infrastructure audit.
  const annotationVoteIds = new Set(rows.annotation_vote.map((row) => row.id));
  const eventJudgment = (event, fields) => ({
    id: deterministicUlid(`judgment:event:${event.id}`),
    subject_type: fields.subject_type,
    subject_id: fields.subject_id,
    kind: fields.kind,
    producer_kind: fields.producer_kind ?? "unknown",
    provider: fields.provider ?? null,
    model: null,
    model_version: null,
    prompt_version: null,
    prompt_hash: null,
    rule_version: null,
    policy_version: "legacy-unknown",
    input_hash: sha256(JSON.stringify(event.meta ?? {})),
    output: JSON.stringify(event.meta ?? {}),
    output_schema_version: fields.output_schema_version ?? "legacy-event",
    confidence: fields.confidence ?? null,
    disposition: fields.disposition ?? "proposed",
    held_reason: fields.held_reason ?? null,
    fallback: false,
    latency_ms: null,
    error_code: null,
    occurred_at: event.at,
    created_at: event.at,
    supersedes: null,
  });
  for (const event of events) {
    const meta = event.meta || {};
    if (event.kind === "qwen-review") {
      if (!annotationVoteIds.has(meta.vote)) {
        report.skip("judgment", "qwen_review_vote_not_migrated", event);
        continue;
      }
      rows.judgment.push(eventJudgment(event, {
        subject_type: "annotation_vote",
        subject_id: meta.vote,
        kind: "annotation_vote_review",
        producer_kind: "model",
        provider: "qwen",
        output_schema_version: "legacy-qwen-review",
        disposition: "proposed",
      }));
      continue;
    }
    if (event.kind === "note-review") {
      const annotation = rows.annotation_by_id.get(meta.note);
      if (!annotation) {
        report.skip("judgment", "note_review_annotation_not_migrated", event);
        continue;
      }
      const state = String(meta.state || "");
      const disposition = state === "published"
        ? "published"
        : ["held", "gloss", "blocked", "error"].includes(state) ? "held" : "proposed";
      rows.judgment.push(eventJudgment(event, {
        subject_type: "annotation",
        subject_id: annotation.id,
        kind: "note_review",
        producer_kind: producerKind(meta.source),
        provider: /qwen/i.test(String(meta.source || "")) ? "qwen" : null,
        output_schema_version: "legacy-note-review",
        disposition,
        held_reason: disposition === "held" ? (state || null) : null,
      }));
      continue;
    }
    if (event.kind === "checkpoint-draft") {
      const checkpointId = rows.checkpoint_by_id.get(meta.checkpoint);
      if (!checkpointId) {
        report.skip("judgment", "checkpoint_draft_not_migrated", event);
        continue;
      }
      const confidence = Number(meta.confidence);
      rows.judgment.push(eventJudgment(event, {
        subject_type: "checkpoint",
        subject_id: checkpointId,
        kind: "checkpoint_draft",
        producer_kind: String(meta.provider || "").toLowerCase() === "qwen" ? "model" : "unknown",
        provider: meta.provider ?? null,
        output_schema_version: "legacy-checkpoint-draft",
        disposition: "proposed",
        confidence: Number.isFinite(confidence) && confidence >= 0 && confidence <= 1 ? confidence : null,
      }));
      continue;
    }
    if (event.kind === "flag_raised") {
      const annotation = rows.annotation_by_id.get(meta.note);
      if (!annotation) {
        report.skip("judgment", "flag_event_annotation_not_migrated", event);
        continue;
      }
      const held = Boolean(meta.held);
      rows.judgment.push(eventJudgment(event, {
        subject_type: "annotation",
        subject_id: annotation.id,
        kind: "safety_flag",
        producer_kind: "unknown",
        output_schema_version: "legacy-flag-raised",
        disposition: held ? "held" : "flagged",
        held_reason: held ? (String(meta.categories || "") || null) : null,
      }));
      continue;
    }
  }
  report.bump("judgment", "rows", rows.judgment.length);
  report.bump("judgment_review", "rows", rows.judgment_review.length);

  // Reviews without reviewed_by were Qwen proposals. The live data currently has
  // no such rows; if one appears, it is not silently treated as a human review.
  for (const review of reviews) {
    if (!review.reviewed_by) {
      report.skip("judgment", "legacy_qwen_proposal_unreviewed", review);
    }
  }

  return { rows, report };
}

export async function seedDomain(client, plan) {
  const order = [
    ["reading", "account"],
    ["reading", "reading_event"],
    ["learning", "club"],
    ["learning", "membership"],
    ["learning", "membership_history"],
    ["learning", "circle"],
    ["learning", "circle_membership"],
    ["reading", "definition"],
    ["reading", "definition_vote"],
    ["reading", "annotation"],
    ["reading", "selector"],
    ["reading", "checkpoint_response"],
    ["reading", "annotation_vote"],
    ["reading", "annotation_vote_review"],
    ["reading", "annotation_lift"],
    ["reading", "annotation_trace"],
    ["reading", "structure_mark"],
    ["reading", "standing"],
    ["reading", "leaf_requirement"],
    ["reading", "leaf_state"],
    ["reading", "game_content"],
    ["reading", "intertext_link"],
    ["reading", "notification"],
    ["reading", "attention_event"],
    ["reading", "atlas_clearance"],
    ["learning", "assignment"],
    ["learning", "claim"],
    ["learning", "challenge"],
    ["learning", "verdict"],
    ["learning", "conversation"],
    ["learning", "circle_text"],
    ["learning", "handout"],
    ["learning", "conversation_participant"],
    ["learning", "message"],
    ["learning", "message_vote"],
    ["assessment", "judgment"],
    ["assessment", "judgment_review"],
  ];
  for (const [schema, name] of order) {
    if (schema === "reading" && name === "annotation") {
      // Self-referencing thread/parent links may point at a row in a later
      // insert batch, so insert the tree unlinked and attach it afterwards.
      const unlinked = plan.rows.annotation.map((row) => ({ ...row, thread_id: null, parent_id: null }));
      await insertRows(client, "reading.annotation", unlinked);
      for (const row of plan.rows.annotation) {
        if (!row.thread_id && !row.parent_id) continue;
        await client.query(
          "UPDATE reading.annotation SET thread_id = $1, parent_id = $2 WHERE id = $3",
          [row.thread_id ?? null, row.parent_id ?? null, row.id],
        );
      }
      continue;
    }
    await insertRows(client, `${schema}.${name}`, plan.rows[name] || []);
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(FILE);
if (isMain) {
  const snapshotPath = arg("--snapshot");
  if (!snapshotPath) throw new Error("--snapshot <path> is required");
  const snapshot = JSON.parse(readFileSync(snapshotPath, "utf8"));
  const plan = buildDomainPlan(snapshot);
  const summary = {
    mode: process.argv.includes("--apply") ? "apply" : "dry-run",
    counts: plan.report.counts,
    skipped: plan.report.skipped,
    not_migrated: plan.report.not_migrated,
  };
  if (!process.argv.includes("--apply")) {
    console.log(JSON.stringify(summary, null, 2));
    if (arg("--report")) writeFileSync(resolve(arg("--report")), JSON.stringify(plan.report, null, 2));
  } else {
    const url = process.env.PHASE6_DATABASE_URL;
    if (!url) throw new Error("PHASE6_DATABASE_URL is required for --apply; point it at the shadow database, never production.");
    const { default: pg } = await import("pg");
    const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 20000, ssl: { rejectUnauthorized: false } });
    await client.connect();
    try {
      await client.query("BEGIN");
      await seedDomain(client, plan);
      await client.query("COMMIT");
      console.log(JSON.stringify({ ...summary, mode: "applied" }, null, 2));
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      await client.end();
    }
  }
}
