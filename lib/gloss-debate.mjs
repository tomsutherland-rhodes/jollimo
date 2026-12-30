// GLOSS DEBATES — arguments about what a word means here.
//
// A debate comment is a note tagged gloss-debate:<definition id>. It is kept
// out of the ordinary class field, counted separately, and attached to the
// definition that caused it.
import * as store from "./store.mjs";
import { notify } from "./notifications.mjs";

const enc = encodeURIComponent;
export const DEBATE_PREFIX = "gloss-debate:";

export const isDebateTag = (tag = "") => String(tag).startsWith(DEBATE_PREFIX);

export async function debateFor(definitionId, viewer) {
  const rows = await store.restCall(`/definitions?id=eq.${enc(definitionId)}&active=is.true&select=id,word,language,body,quote,book,chapter,unit,section_id,account_id,created_at&limit=1`).catch(() => []);
  const definition = rows[0];
  if (!definition) return null;
  const viewerSections = viewer?.role === "teacher"
    ? await store.sectionsFor(viewer.id).catch(() => [])
    : await store.sectionsForPupil?.(viewer?.id).catch(() => []) ?? [];
  const allowed = new Set(viewerSections.map((section) => section.id));
  if (definition.section_id && !allowed.has(definition.section_id)) return null;
  const comments = await store.restCall(`/notes?tag=eq.${enc(DEBATE_PREFIX + definition.id)}&deleted_at=is.null&shared=is.true&held_at=is.null&select=id,account_id,body,created_at&order=created_at.asc&limit=100`).catch(() => []);
  const authorIds = [...new Set([definition.account_id, ...comments.map((comment) => comment.account_id)].filter(Boolean))];
  const people = authorIds.length
    ? await store.restCall(`/accounts?id=in.(${authorIds.map(enc).join(",")})&select=id,pen_name&limit=100`).catch(() => [])
    : [];
  const names = new Map(people.map((person) => [person.id, person.pen_name || "a reader"]));
  return {
    definition: { ...definition, penName: names.get(definition.account_id) || "a reader" },
    comments: comments.map((comment) => ({ ...comment, penName: names.get(comment.account_id) || "a reader" })),
  };
}

export async function addDebate(account, { definitionId, body }) {
  if (!account) return { ok: false, error: "Sign in to join the debate." };
  const text = String(body || "").trim().slice(0, 600);
  if (text.length < 8) return { ok: false, error: "Say what the definition gets wrong, or what it misses." };
  const rows = await store.restCall(`/definitions?id=eq.${enc(definitionId)}&active=is.true&select=id,word,unit,section_id,account_id&limit=1`).catch(() => []);
  const definition = rows[0];
  if (!definition) return { ok: false, error: "That definition is not open." };
  const sections = account.role === "teacher"
    ? await store.sectionsFor(account.id).catch(() => [])
    : await store.sectionsForPupil?.(account.id).catch(() => []) ?? [];
  if (definition.section_id && !sections.some((section) => section.id === definition.section_id)) {
    return { ok: false, error: "That definition belongs to another class." };
  }
  const { screenVisibleText } = await import("./review.mjs");
  const safety = await screenVisibleText({ accountId: account.id, text, unit: definition.unit, tag: DEBATE_PREFIX + definition.id });
  if (!safety.ok) return { ok: false, status: safety.status || 400, error: safety.error };
  const id = crypto.randomUUID();
  await store.restCall("/notes", {
    method: "POST",
    body: {
      id,
      account_id: account.id,
      unit: definition.unit,
      from_word: 0,
      to_word: 0,
      quote: definition.word,
      body: text,
      tag: DEBATE_PREFIX + definition.id,
      shared: true,
      parent_id: null,
      thread_id: definition.id,
    },
  });
  if (definition.account_id && definition.account_id !== account.id) {
    await notify({
      accountId: definition.account_id,
      kind: "gloss-debate",
      sectionId: definition.section_id,
      actorId: account.id,
      targetUrl: `/gloss-debate?id=${enc(definition.id)}`,
      preview: `${account.pen_name || "A reader"} is debating your definition of “${definition.word}”.`,
    }).catch(() => {});
  }
  return { ok: true, id };
}
