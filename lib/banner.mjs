// CHAPTER BANNERS — a weekly leader sets the mood plate for a chapter.
// A banner is a curated visual variant plus a short caption. Qwen must approve
// the caption before it is stored. No DDL: the choice is a private note.

import * as store from "./store.mjs";
import { randomUUID } from "node:crypto";
import { weeklyStanding } from "./reputation.mjs";

const enc = encodeURIComponent;
export const VARIANTS = ["midnight", "ember", "moor", "dawn", "storm", "garden"];
const DEFAULT_VARIANT = (book, chapter) => {
  let hash = 0;
  for (const char of `${book}::${chapter}`) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return VARIANTS[hash % VARIANTS.length];
};

/** The highest-rated reader in any section this reader belongs to. */
export async function weeklyLeader(account) {
  if (!account || account.role !== "pupil") return null;
  const sections = await store.sectionsForPupil(account.id).catch(() => []);
  let best = null;
  let own = null;
  for (const section of sections) {
    const people = (await store.accountsInSections([section.id]).catch(() => [])).filter((person) => person.role === "pupil");
    if (!people.length) continue;
    const rows = await weeklyStanding(people.map((person) => person.id));
    const top = rows[0];
    if (!top || Number(top.rating) <= 0) continue;
    const names = new Map(people.map((person) => [person.id, person.pen_name || "a reader"]));
    const leader = { id: top.id, name: names.get(top.id) || "a reader", rating: top.rating, section: section.name, sectionId: section.id, isLeader: top.id === account.id };
    if (!best || leader.rating > best.rating) best = leader;
    if (leader.isLeader) own = leader;
  }
  return own || best;
}

const bannerUnit = (book, chapter) => `banner::${book}::${chapter}`;

export async function bannerState(account, book, chapter) {
  const unit = bannerUnit(book, chapter);
  const rows = await store.restCall(
    `/notes?unit=eq.${enc(unit)}&tag=eq.banner_choice&deleted_at=is.null&select=id,account_id,body,quote,created_at&order=created_at.desc&limit=1`,
  ).catch(() => []);
  const chosen = rows[0] || null;
  const leader = await weeklyLeader(account);
  return {
    variant: chosen && VARIANTS.includes(chosen.body) ? chosen.body : DEFAULT_VARIANT(book, chapter),
    caption: chosen?.quote || "",
    by: chosen?.account_id || null,
    chosen: Boolean(chosen),
    isLeader: Boolean(leader?.isLeader),
    leaderName: leader?.name || "",
    leaderId: leader?.id || "",
    section: leader?.section || "",
  };
}

export async function saveBanner({ account, book, chapter, title, variant, caption, judgment }) {
  if (!VARIANTS.includes(variant)) return { ok: false, status: 400, error: "Choose one of the six banner moods." };
  const leader = await weeklyLeader(account);
  if (!leader?.isLeader) return { ok: false, status: 403, error: "Only this week's leader can set a banner." };
  const text = String(caption || "").trim().slice(0, 90);
  if (!judgment || !judgment.appropriate) return { ok: false, status: 400, error: "Qwen did not approve that banner. Try a quieter caption." };
  const unit = bannerUnit(book, chapter);
  const existing = await store.restCall(`/notes?unit=eq.${enc(unit)}&tag=eq.banner_choice&deleted_at=is.null&select=id&limit=1`).catch(() => []);
  if (existing[0]) {
    await store.restCall(`/notes?id=eq.${enc(existing[0].id)}`, { method: "PATCH", body: { body: variant, quote: text } });
  } else {
    await store.createNote({
      id: randomUUID(),
      account_id: account.id,
      unit,
      from_word: 0,
      to_word: 0,
      quote: text,
      body: variant,
      tag: "banner_choice",
      shared: false,
    });
  }
  return { ok: true, variant, caption: text, title: String(title || "").slice(0, 160) };
}
