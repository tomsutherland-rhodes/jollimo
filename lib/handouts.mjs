// HANDOUTS — a steward's custom reading. Private to one group, optionally offered to one club.
import * as store from "./store.mjs";

const enc = encodeURIComponent;
const wordsIn = (text) => (String(text || "").trim().match(/\S+/g) || []).length;

export const handoutsForSection = (sectionId) =>
  store.restCall(`/handouts?section_id=eq.${enc(sectionId)}&archived_at=is.null&select=*&order=created_at.desc&limit=100`).catch(() => []);

export const handoutsForClub = (clubId) =>
  store.restCall(`/handouts?club_id=eq.${enc(clubId)}&archived_at=is.null&select=*&order=created_at.desc&limit=100`).catch(() => []);

export async function handoutById(id) {
  const rows = await store.restCall(`/handouts?id=eq.${enc(id)}&archived_at=is.null&select=*&limit=1`).catch(() => []);
  return rows[0] || null;
}

export async function createHandout({ sectionId, clubId = null, createdBy, title, source, body, permission }) {
  const cleanTitle = String(title || "").trim().slice(0, 120);
  const cleanBody = String(body || "").trim().slice(0, 40000);
  if (cleanTitle.length < 2) return { ok: false, error: "Give the reading a title." };
  if (cleanBody.length < 40) return { ok: false, error: "That is too short to read together." };
  if (!permission) return { ok: false, error: "Confirm you may share this text." };
  const rows = await store.restCall("/handouts", {
    method: "POST",
    body: {
      section_id: sectionId,
      club_id: clubId || null,
      created_by: createdBy,
      title: cleanTitle,
      source: String(source || "").trim().slice(0, 200),
      body: cleanBody,
      words: wordsIn(cleanBody),
      permission: true,
    },
    prefer: "return=representation",
  });
  return { ok: true, handout: rows[0] };
}

export async function acceptHandout(id, clubId, accountId) {
  const handout = await handoutById(id);
  if (!handout || handout.club_id !== clubId) return { ok: false, error: "That handout is not offered to this club." };
  const host = await store.restCall(`/club_members?club_id=eq.${enc(clubId)}&account_id=eq.${enc(accountId)}&role=eq.host&select=club_id&limit=1`).catch(() => []);
  if (!host.length) return { ok: false, error: "Only the host can accept a reading for the club." };
  await store.restCall(`/handouts?id=eq.${enc(id)}`, { method: "PATCH", body: { accepted_at: new Date().toISOString() } });
  return { ok: true, handout };
}

export async function archiveHandout(id, sectionId) {
  await store.restCall(`/handouts?id=eq.${enc(id)}&section_id=eq.${enc(sectionId)}`, { method: "PATCH", body: { archived_at: new Date().toISOString() } });
}

export async function handoutsForReader(accountId) {
  const memberships = await store.restCall(`/section_memberships?account_id=eq.${enc(accountId)}&ended_at=is.null&select=section_id`).catch(() => []);
  const sectionIds = memberships.map((row) => row.section_id).filter(Boolean);
  const clubs = await store.restCall(`/club_members?account_id=eq.${enc(accountId)}&select=club_id`).catch(() => []);
  const clubIds = clubs.map((row) => row.club_id).filter(Boolean);
  const rows = [];
  if (sectionIds.length) {
    const groupRows = await store.restCall(`/handouts?section_id=in.(${sectionIds.join(",")})&club_id=is.null&archived_at=is.null&select=*&order=created_at.desc&limit=50`).catch(() => []);
    rows.push(...groupRows);
  }
  if (clubIds.length) {
    const clubRows = await store.restCall(`/handouts?club_id=in.(${clubIds.join(",")})&accepted_at=not.is.null&archived_at=is.null&select=*&order=created_at.desc&limit=50`).catch(() => []);
    rows.push(...clubRows);
  }
  const seen = new Set();
  return rows.filter((row) => (seen.has(row.id) ? false : (seen.add(row.id), true)));
}

export const paragraphs = (body) => String(body || "").split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
