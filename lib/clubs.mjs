// CLUBS — a set of readers who choose each other.
//
// A club is created by a member of a class, joins and leaves by row, and carries a shelf it opens by quorum. It cannot see
// private notes and it does not pool standing. The teacher is the sponsor: can see every club in their classes, is not a
// member, and does not count toward quorum.

import * as store from "./store.mjs";

const enc = encodeURIComponent;
const QUORUM = 3;
const SEASON_DAYS = 28;

// Never fall back to the sign-in code: it is a credential other readers must
// not see. A named reader keeps their pen name; everyone else is anonymous.
const penName = (account) => account.pen_name || "a reader";

async function membersWithNames(clubId) {
  const rows = await store.restCall(`/club_members?club_id=eq.${enc(clubId)}&select=account_id,role,joined_at&order=joined_at.asc`).catch(() => []);
  if (!rows.length) return [];
  const accounts = await store.restCall(`/accounts?id=in.(${rows.map((row) => row.account_id).join(",")})&select=id,pen_name,code_sealed,role`).catch(() => []);
  const byId = new Map(accounts.map((account) => [account.id, account]));
  return rows.map((row) => {
    const account = byId.get(row.account_id);
    return { accountId: row.account_id, name: account ? penName(account) : "a reader", role: row.role, joined: row.joined_at, isTeacher: account?.role === "teacher" };
  });
}

async function activeSteward(sectionId) {
  const sections = await store.restCall(`/sections?id=eq.${enc(sectionId)}&select=teacher_id&limit=1`).catch(() => []);
  if (!sections[0]?.teacher_id) return null;
  const teachers = await store.restCall(`/accounts?id=eq.${enc(sections[0].teacher_id)}&role=eq.teacher&active=is.true&select=id&limit=1`).catch(() => []);
  return teachers[0] || null;
}

async function clubRow(clubId) {
  const rows = await store.restCall(`/clubs?id=eq.${enc(clubId)}&active=is.true&select=*&limit=1`).catch(() => []);
  return rows[0] || null;
}

function seasonOf(club) {
  const start = new Date(club.created_at).getTime();
  const day = Math.floor((Date.now() - start) / 86400000);
  return { week: Math.max(1, Math.min(4, Math.floor(day / 7) + 1)), ends: new Date(start + SEASON_DAYS * 86400000) };
}

export async function clubsFor(account, sectionIds) {
  if (!sectionIds.length) return [];
  const clubs = await store.restCall(`/clubs?section_id=in.(${sectionIds.join(",")})&active=is.true&select=*&order=created_at.desc`).catch(() => []);
  if (!clubs.length) return [];
  const stewardBySection = new Map();
  for (const sectionId of [...new Set(clubs.map((club) => club.section_id))]) stewardBySection.set(sectionId, await activeSteward(sectionId));
  const live = clubs.filter((club) => stewardBySection.get(club.section_id));
  if (!live.length) return [];
  const members = await store.restCall(`/club_members?club_id=in.(${live.map((club) => club.id).join(",")})&select=club_id,account_id,role`).catch(() => []);
  const mine = new Set(members.filter((row) => row.account_id === account.id).map((row) => row.club_id));
  const counts = new Map();
  for (const row of members) counts.set(row.club_id, (counts.get(row.club_id) || 0) + 1);
  return live.map((club) => ({ ...club, members: counts.get(club.id) || 0, joined: mine.has(club.id), season: seasonOf(club) }));
}

export async function createClub(account, sectionIds, sectionId, name, charter) {
  if (account.role !== "pupil") return { ok: false, error: "Clubs are made by readers. A steward can see every club but does not create or host one." };
  if (!sectionIds.includes(sectionId)) return { ok: false, error: "That class is not yours." };
  if (!(await activeSteward(sectionId))) return { ok: false, error: "A club needs an active steward before it can exist." };
  const clean = String(name || "").trim().slice(0, 40);
  if (clean.length < 2) return { ok: false, error: "Give the club a name." };
  const clubs = await store.restCall(`/clubs?section_id=eq.${enc(sectionId)}&active=is.true&name=eq.${enc(clean)}&select=id`).catch(() => []);
  if (clubs.length) return { ok: false, error: "A club with that name already exists here." };
  const created = await store.restCall("/clubs", {
    method: "POST",
    body: { section_id: sectionId, name: clean, charter: String(charter || "").trim().slice(0, 400), created_by: account.id },
    prefer: "return=representation",
  });
  const club = created[0];
  await store.restCall("/club_members", { method: "POST", body: { club_id: club.id, account_id: account.id, role: "host" } });
  return { ok: true, club };
}

export async function joinClub(account, sectionIds, clubId) {
  if (account.role !== "pupil") return { ok: false, error: "A steward does not sit in a club." };
  const club = await clubRow(clubId);
  if (!club || !sectionIds.includes(club.section_id)) return { ok: false, error: "That club is not in your class." };
  const existing = await store.restCall(`/club_members?club_id=eq.${enc(clubId)}&account_id=eq.${enc(account.id)}&select=club_id`).catch(() => []);
  if (existing.length) return { ok: true };
  await store.restCall("/club_members", { method: "POST", body: { club_id: clubId, account_id: account.id, role: "member" } });
  return { ok: true, club };
}

export async function leaveClub(account, sectionIds, clubId) {
  const club = await clubRow(clubId);
  if (!club || !sectionIds.includes(club.section_id)) return { ok: false, error: "That club is not in your class." };
  const members = await membersWithNames(clubId);
  const me = members.find((member) => member.accountId === account.id);
  if (!me) return { ok: false, error: "You are not in that club." };
  if (me.role === "host") {
    const heir = members.find((member) => member.accountId !== account.id);
    if (heir) await store.restCall(`/club_members?club_id=eq.${enc(clubId)}&account_id=eq.${enc(heir.accountId)}`, { method: "PATCH", body: { role: "host" } });
  }
  await store.restCall(`/club_members?club_id=eq.${enc(clubId)}&account_id=eq.${enc(account.id)}`, { method: "DELETE" });
  const left = await store.restCall(`/club_members?club_id=eq.${enc(clubId)}&select=account_id`).catch(() => []);
  if (!left.length) await store.restCall(`/clubs?id=eq.${enc(clubId)}`, { method: "PATCH", body: { active: false } });
  return { ok: true };
}

export async function openText(account, sectionIds, clubId, book) {
  const club = await clubRow(clubId);
  if (!club || !sectionIds.includes(club.section_id)) return { ok: false, error: "That club is not in your class." };
  const members = await membersWithNames(clubId);
  const me = members.find((member) => member.accountId === account.id);
  if (!me) return { ok: false, error: "Join the club before opening a text." };
  const readers = members.filter((member) => !member.isTeacher).length;
  if (me.role !== "host" && readers < QUORUM) return { ok: false, error: `The club needs ${QUORUM} readers before it can open a text.` };
  const { CATALOGUE } = await import("./catalogue.mjs");
  if (!CATALOGUE.some((entry) => entry.slug === book)) return { ok: false, error: "That text is not on the shelf." };
  await store.restCall("/club_texts?on_conflict=club_id,book", {
    method: "POST",
    body: { club_id: clubId, book, added_by: account.id },
    prefer: "resolution=merge-duplicates,return=minimal",
  });
  return { ok: true };
}

/** The club's common reads: threads lifted by two or more of its members. */
async function commonReads(clubId, members) {
  const ids = members.filter((member) => !member.isTeacher).map((member) => member.accountId);
  if (ids.length < 2) return [];
  const lifts = await store.restCall(`/lifts?account_id=in.(${ids.join(",")})&select=note_id,account_id,reason&limit=200`).catch(() => []);
  const byNote = new Map();
  for (const lift of lifts) {
    const set = byNote.get(lift.note_id) || new Map();
    if (!set.has(lift.account_id)) set.set(lift.account_id, lift.reason || "");
    byNote.set(lift.note_id, set);
  }
  const common = [...byNote.entries()].filter(([, readers]) => readers.size >= 2).sort((a, b) => b[1].size - a[1].size).slice(0, 8);
  if (!common.length) return [];
  const notes = await store.restCall(`/notes?id=in.(${common.map(([id]) => id).join(",")})&shared=is.true&deleted_at=is.null&held_at=is.null&select=id,account_id,unit,body,quote`).catch(() => []);
  const accounts = await store.restCall(`/accounts?id=in.(${[...new Set(notes.map((note) => note.account_id))].join(",")})&select=id,pen_name,code_sealed`).catch(() => []);
  const pen = new Map(accounts.map((account) => [account.id, penName(account)]));
  const noteById = new Map(notes.map((note) => [note.id, note]));
  const { CATALOGUE } = await import("./catalogue.mjs");
  const catalogueBySlug = new Map(CATALOGUE.map((entry) => [entry.slug, entry]));
  return common.map(([noteId, readers]) => {
    const note = noteById.get(noteId);
    if (!note) return null;
    const [book, second, third] = String(note.unit || "").split("::");
    let chapter = /^\d+$/.test(second || "") ? Number(second) : null;
    if (!chapter) {
      const title = third || second || "";
      const work = catalogueBySlug.get(book);
      const index = work ? work.units.findIndex((unit) => unit.title === title) : -1;
      chapter = index >= 0 ? Number(work.units[index].index || index + 1) : 1;
    }
    return {
      noteId,
      body: note.body,
      quote: note.quote,
      author: pen.get(note.account_id) || "a reader",
      readers: readers.size,
      reasons: [...readers.values()].slice(0, 2),
      href: `/book/${encodeURIComponent(book || "")}/${chapter || 1}/`,
    };
  }).filter(Boolean);
}

export async function clubView(account, sectionIds, clubId) {
  const club = await clubRow(clubId);
  if (!club || !sectionIds.includes(club.section_id)) return null;
  if (!(await activeSteward(club.section_id))) return null;
  const members = await membersWithNames(clubId);
  const mine = members.find((member) => member.accountId === account.id);
  const isTeacher = account.role === "teacher";
  const texts = await store.restCall(`/club_texts?club_id=eq.${enc(clubId)}&select=book,added_at&order=added_at.desc`).catch(() => []);
  const { CATALOGUE } = await import("./catalogue.mjs");
  const bySlug = new Map(CATALOGUE.map((entry) => [entry.slug, entry]));
  const books = texts.map((row) => ({ slug: row.book, title: bySlug.get(row.book)?.title || row.book, author: bySlug.get(row.book)?.author || "" }));
  return {
    club,
    season: seasonOf(club),
    members,
    joined: Boolean(mine),
    isHost: mine?.role === "host",
    isTeacher,
    readers: members.filter((member) => !member.isTeacher).length,
    quorum: QUORUM,
    texts: books,
    common: await commonReads(clubId, members),
    available: CATALOGUE.map((entry) => ({ slug: entry.slug, title: entry.title, author: entry.author })),
  };
}
