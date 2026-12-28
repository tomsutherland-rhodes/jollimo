// THE OPERATOR — Tom's seat above the stewards. Everything visible, nothing done silently.
import * as store from "./store.mjs";
import { openCode } from "./auth.mjs";
import { createSeat } from "./stewards.mjs";
import { addBan, revokeBan, listBans, openBan } from "./bans.mjs";
import { pendingRequests } from "./data-requests.mjs";

const enc = encodeURIComponent;
const pen = (account) => {
  const name = String(account?.pen_name || "").trim();
  if (name) return name;
  if (account?.identifier) return (account.role === "teacher" ? "steward " : "reader ") + String(account.identifier).slice(0, 6);
  return "a reader";
};

export const isOperator = (account) => Boolean(account) && account.active !== false && account.is_operator === true;

export async function dashboard() {
  const [accounts, sections, memberships, clubs, archivedClubs, clubMembers, notes, flags, requests, reading, events, sessions, scores] = await Promise.all([
    store.restCall("/accounts?select=id,identifier,role,active,provenance,is_operator,pen_name,code_sealed,created_at,archived_at&limit=2000").catch(() => []),
    store.restCall("/sections?select=id,name,teacher_id,created_at,archived_at&limit=1000").catch(() => []),
    store.restCall("/section_memberships?ended_at=is.null&select=section_id,account_id&limit=5000").catch(() => []),
    store.restCall("/clubs?active=is.true&select=id,name,section_id,created_at&limit=1000").catch(() => []),
    store.restCall("/clubs?active=is.false&select=id,name,section_id,created_at&limit=1000").catch(() => []),
    store.restCall("/club_members?select=club_id,account_id,role&limit=5000").catch(() => []),
    store.restCall("/notes?deleted_at=is.null&select=id,account_id,unit,shared,held_at,created_at&limit=2000").catch(() => []),
    store.restCall("/flags?status=eq.open&select=id,note_id,categories,urgent,excerpt,created_at&limit=200&order=urgent.desc,created_at.desc").catch(() => []),
    store.restCall("/steward_requests?status=eq.new&select=id,name,contact,context,message,created_at&limit=200&order=created_at.asc").catch(() => []),
    store.restCall("/reading?select=account_id,seconds,last_beat&limit=5000").catch(() => []),
    store.restCall("/events?select=id,kind,account_id,unit,at,meta&order=at.desc&limit=60").catch(() => []),
    store.restCall("/sessions?select=id,account_id,expires_at&limit=2000").catch(() => []),
    store.restCall("/club_scores?select=club_id,league,position,overall,taken_at&order=taken_at.desc&limit=200").catch(() => []),
  ]);

  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const memberCount = new Map();
  for (const row of memberships) memberCount.set(row.section_id, (memberCount.get(row.section_id) || 0) + 1);
  const clubCount = new Map();
  for (const club of clubs) clubCount.set(club.section_id, (clubCount.get(club.section_id) || 0) + 1);
  const clubReaders = new Map();
  for (const row of clubMembers) clubReaders.set(row.club_id, (clubReaders.get(row.club_id) || 0) + 1);
  const scoreByClub = new Map();
  for (const score of scores) if (!scoreByClub.has(score.club_id)) scoreByClub.set(score.club_id, score);

  const noteById = new Map(notes.map((note) => [note.id, note]));
  const classes = sections.map((section) => {
    const teacher = accountById.get(section.teacher_id);
    return {
      id: section.id,
      name: section.name,
      teacherId: section.teacher_id,
      steward: pen(teacher),
      stewardActive: teacher?.active === true,
      readers: memberCount.get(section.id) || 0,
      clubs: clubCount.get(section.id) || 0,
      flags: flags.filter((flag) => {
        const note = noteById.get(flag.note_id);
        return note && memberships.some((row) => row.section_id === section.id && row.account_id === note.account_id);
      }).length,
      created: section.created_at,
      archived: Boolean(section.archived_at),
    };
  });

  const clubRows = clubs.map((club) => {
    const section = sections.find((row) => row.id === club.section_id);
    const teacher = section ? accountById.get(section.teacher_id) : null;
    const score = scoreByClub.get(club.id);
    return {
      id: club.id,
      name: club.name,
      section: section?.name || "",
      steward: pen(teacher),
      readers: clubReaders.get(club.id) || 0,
      position: score ? `league ${score.league} · ${score.position}` : "unranked",
      created: club.created_at,
    };
  });
  const archivedClubRows = archivedClubs.map((club) => ({
    id: club.id,
    name: club.name,
    section: sections.find((row) => row.id === club.section_id)?.name || "",
    created: club.created_at,
  }));

  const flagRows = flags.map((flag) => {
    const note = noteById.get(flag.note_id);
    const author = note ? accountById.get(note.account_id) : null;
    return {
      id: flag.id,
      categories: flag.categories || [],
      urgent: flag.urgent,
      held: Boolean(note?.held_at),
      excerpt: flag.excerpt,
      author: pen(author),
      unit: note?.unit || "",
      when: flag.created_at,
    };
  });

  const teachers = accounts.filter((account) => account.role === "teacher").map((account) => ({
    id: account.id,
    name: pen(account),
    active: account.active !== false,
    provenance: account.provenance || "",
    operator: account.is_operator === true,
    classes: sections.filter((section) => section.teacher_id === account.id).length,
    created: account.created_at,
  }));

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const secondsToday = reading.reduce((total, row) => (new Date(row.last_beat || 0) >= today ? total + Number(row.seconds || 0) : total), 0);

  return {
    stats: {
      pupils: accounts.filter((account) => account.role === "pupil" && account.active !== false).length,
      teachers: teachers.length,
      stewards: teachers.filter((teacher) => teacher.provenance === "steward" && teacher.active).length,
      operators: accounts.filter((account) => account.is_operator).length,
      classes: sections.length,
      clubs: clubs.length,
      notes: notes.length,
      sharedNotes: notes.filter((note) => note.shared).length,
      flagsOpen: flags.length,
      flagsUrgent: flags.filter((flag) => flag.urgent).length,
      heldNotes: notes.filter((note) => note.held_at).length,
      requests: requests.length,
      activeSessions: sessions.filter((row) => new Date(row.expires_at) > new Date()).length,
      secondsToday,
    },
    operatorId: accounts.find((account) => account.is_operator)?.id || "",
    classes: classes.sort((a, b) => b.readers - a.readers),
    clubs: clubRows.sort((a, b) => b.readers - a.readers),
    archivedClubs: archivedClubRows,
    flags: flagRows,
    requests,
    teachers: teachers.sort((a, b) => Number(b.operator) - Number(a.operator) || Number(b.active) - Number(a.active)),
    people: await people(),
    bans: await listBans(),
    deletionRequests: await pendingRequests(),
    events: events.map((event) => ({
      id: event.id,
      kind: event.kind,
      who: pen(accountById.get(event.account_id)) || "system",
      unit: event.unit || "",
      at: event.at,
    })),
  };
}

/** Operator-only activity view for the non-operator club leads. */
export async function leadActivity({ rangeDays = 30 } = {}) {
  const since = new Date(Date.now() - rangeDays * 86400000).toISOString();
  const accounts = await store.restCall("/accounts?role=eq.teacher&select=id,identifier,role,active,provenance,is_operator,pen_name,code_sealed,email,created_at&limit=1000").catch(() => []);
  const leads = accounts.filter((account) => account.is_operator !== true);
  const ids = leads.map((lead) => lead.id);
  if (!ids.length) return { generatedAt: new Date().toISOString(), rangeDays, leads: [] };
  const list = ids.map(enc).join(",");
  const [sections, memberships, assignments, messages, events, sessions, flags, notes] = await Promise.all([
    store.restCall(`/sections?teacher_id=in.(${list})&select=id,name,teacher_id,created_at&limit=1000`).catch(() => []),
    store.restCall("/section_memberships?ended_at=is.null&select=section_id,account_id&limit=5000").catch(() => []),
    store.restCall(`/assignments?created_by=in.(${list})&created_at=gte.${enc(since)}&select=created_by,created_at,archived&limit=2000`).catch(() => []),
    store.restCall(`/messages?steward_id=in.(${list})&created_at=gte.${enc(since)}&select=steward_id,sender_id,created_at,held,urgent&limit=5000`).catch(() => []),
    store.restCall(`/events?account_id=in.(${list})&at=gte.${enc(since)}&select=kind,account_id,at,unit,meta&order=at.desc&limit=5000`).catch(() => []),
    store.restCall(`/sessions?account_id=in.(${list})&select=account_id,created_at,expires_at&limit=2000`).catch(() => []),
    store.restCall(`/flags?reviewed_by=in.(${list})&reviewed_at=gte.${enc(since)}&select=reviewed_by,reviewed_at&limit=2000`).catch(() => []),
    store.restCall(`/notes?account_id=in.(${list})&deleted_at=is.null&created_at=gte.${enc(since)}&select=account_id,shared&limit=3000`).catch(() => []),
  ]);
  const now = Date.now();
  const leadRows = leads.map((lead) => {
    const mineSections = sections.filter((section) => section.teacher_id === lead.id);
    const sectionIds = new Set(mineSections.map((section) => section.id));
    const roomMembers = memberships.filter((row) => sectionIds.has(row.section_id));
    const mineEvents = events.filter((event) => event.account_id === lead.id);
    const mineMessages = messages.filter((message) => message.steward_id === lead.id);
    const logins = mineEvents.filter((event) => event.kind === "login");
    const lastLogin = logins[0]?.at || "";
    const lastSession = sessions.filter((row) => row.account_id === lead.id).map((row) => row.created_at).sort().reverse()[0] || "";
    const lastActive = mineEvents[0]?.at || lastSession || lead.created_at;
    return {
      id: lead.id,
      name: pen(lead),
      email: lead.email || openCode(lead.code_sealed) || "",
      active: lead.active !== false,
      provenance: lead.provenance || "",
      created: lead.created_at,
      lastLogin,
      lastActive,
      activeSessions: sessions.filter((row) => row.account_id === lead.id && new Date(row.expires_at) > now).length,
      rooms: mineSections.map((section) => ({
        id: section.id,
        name: section.name,
        readers: new Set(roomMembers.filter((row) => row.section_id === section.id).map((row) => row.account_id)).size,
      })),
      readers: new Set(roomMembers.map((row) => row.account_id)).size,
      counts: {
        logins: logins.length,
        assignments: assignments.filter((row) => row.created_by === lead.id).length,
        messagesSent: mineMessages.filter((message) => message.sender_id === lead.id).length,
        messagesReceived: mineMessages.filter((message) => message.sender_id !== lead.id).length,
        heldMessages: mineMessages.filter((message) => message.held).length,
        urgentMessages: mineMessages.filter((message) => message.urgent).length,
        reviews: flags.filter((row) => row.reviewed_by === lead.id).length,
        notes: notes.filter((row) => row.account_id === lead.id).length,
        sharedNotes: notes.filter((row) => row.account_id === lead.id && row.shared).length,
      },
      recent: mineEvents.slice(0, 12).map((event) => ({
        kind: event.kind,
        at: event.at,
        unit: event.unit || "",
      })),
    };
  });
  return {
    generatedAt: new Date().toISOString(),
    rangeDays,
    leads: leadRows.sort((a, b) => Number(b.active) - Number(a.active) || String(b.lastActive || "").localeCompare(String(a.lastActive || ""))),
  };
}

/** Every account, with its group and its state, for the operator's people table. */
export async function people() {
  const [accounts, memberships, sections] = await Promise.all([
    store.restCall("/accounts?select=id,identifier,pen_name,role,active,created_at,banned_at,ban_reason,provenance,is_operator,archived_at&order=created_at.desc&limit=2000").catch(() => []),
    store.restCall("/section_memberships?ended_at=is.null&select=section_id,account_id&limit=5000").catch(() => []),
    store.restCall("/sections?select=id,name&limit=1000").catch(() => []),
  ]);
  const sectionName = new Map(sections.map((section) => [section.id, section.name]));
  const groups = new Map();
  for (const row of memberships) {
    const list = groups.get(row.account_id) || [];
    const name = sectionName.get(row.section_id) || "";
    if (name && !list.includes(name)) list.push(name);
    groups.set(row.account_id, list);
  }
  return accounts.map((account) => ({
    id: account.id,
    name: pen(account),
    named: Boolean(String(account.pen_name || "").trim()),
    role: account.role,
    active: account.active !== false,
    archived: Boolean(account.archived_at),
    operator: account.is_operator === true,
    steward: account.provenance === "steward",
    bannedAt: account.banned_at,
    banReason: account.ban_reason || "",
    groups: (groups.get(account.id) || []).filter(Boolean).join(" · "),
    created: account.created_at,
  }));
}

export async function banAccount(operatorId, accountId, reason) {
  const rows = await store.restCall(`/accounts?id=eq.${enc(accountId)}&select=id,role,is_operator,active,pen_name,code_sealed&limit=1`).catch(() => []);
  const account = rows[0];
  if (!account) return { ok: false, error: "No such account." };
  if (account.is_operator) return { ok: false, error: "The operator cannot be banned." };
  await addBan(account.identifier, reason, operatorId);
  await store.restCall(`/accounts?id=eq.${enc(accountId)}`, { method: "PATCH", body: { active: false, banned_at: new Date().toISOString(), ban_reason: String(reason || "").slice(0, 300), banned_by: operatorId } });
  await store.restCall(`/sessions?account_id=eq.${enc(accountId)}`, { method: "DELETE" }).catch(() => {});
  await store.restCall(`/devices?account_id=eq.${enc(accountId)}`, { method: "DELETE" }).catch(() => {});
  return { ok: true, name: pen(account) };
}

export async function unbanAccount(operatorId, accountId) {
  const rows = await store.restCall(`/accounts?id=eq.${enc(accountId)}&select=id,identifier&limit=1`).catch(() => []);
  if (rows[0]?.identifier) {
    const open = await store.restCall(`/bans?identifier=eq.${enc(rows[0].identifier)}&revoked_at=is.null&select=id`).catch(() => []);
    for (const ban of open) await revokeBan(ban.id, operatorId);
  }
  await store.restCall(`/accounts?id=eq.${enc(accountId)}`, { method: "PATCH", body: { active: true, banned_at: null, ban_reason: null, banned_by: null } });
  return { ok: true };
}

export async function bulkBan(operatorId, accountIds, reason) {
  const ids = Array.isArray(accountIds) ? accountIds : [accountIds];
  const results = [];
  for (const id of ids) results.push(await banAccount(operatorId, id, reason));
  return { ok: true, banned: results.filter((result) => result.ok).length, refused: results.filter((result) => !result.ok).length };
}

export async function deleteAccount(operatorId, accountId, confirmation, alsoBan = false) {
  const rows = await store.restCall(`/accounts?id=eq.${enc(accountId)}&select=id,identifier,role,is_operator,pen_name,code_sealed&limit=1`).catch(() => []);
  const account = rows[0];
  if (!account) return { ok: false, error: "No such account." };
  if (account.is_operator) return { ok: false, error: "The operator cannot be deleted." };
  const name = pen(account);
  if (String(confirmation || "") !== name) return { ok: false, error: "Type the account name exactly to confirm." };
  if (account.role === "teacher") {
    const sections = await store.restCall(`/sections?teacher_id=eq.${enc(accountId)}&select=id`).catch(() => []);
    if (sections.length) return { ok: false, error: "That steward still owns a reading group. Ban them, or move the group first." };
  }
  await store.restCall(`/sessions?account_id=eq.${enc(accountId)}`, { method: "DELETE" }).catch(() => {});
  await store.restCall(`/devices?account_id=eq.${enc(accountId)}`, { method: "DELETE" }).catch(() => {});
  await store.restCall(`/seat_tokens?account_id=eq.${enc(accountId)}`, { method: "DELETE" }).catch(() => {});
  if (alsoBan) await addBan(account.identifier, "deleted and banned by operator", operatorId);
  await store.restCall(`/accounts?id=eq.${enc(accountId)}`, { method: "DELETE" });
  return { ok: true, name };
}

export async function makeSeat({ requestId = null, email = "", name = "", operator = false }) {
  return createSeat({ requestId, email, name, isOperator: operator });
}

export async function deactivateTeacher(teacherId) {
  const rows = await store.restCall(`/accounts?id=eq.${enc(teacherId)}&select=id,role,is_operator,active&limit=1`).catch(() => []);
  if (!rows[0]) return { ok: false, error: "No such account." };
  if (rows[0].is_operator) return { ok: false, error: "The operator seat cannot be deactivated here." };
  await store.restCall(`/accounts?id=eq.${enc(teacherId)}&role=eq.teacher`, { method: "PATCH", body: { active: false } });
  return { ok: true };
}
