// Client-reported paste-origin metadata for annotations and comments.
// We record only counts and timestamps. Clipboard contents are never sent or stored.

const MAX_EVENTS = 100;
const MAX_CHARS = 50000;

const asCount = (value, max = MAX_CHARS) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(max, Math.floor(number))) : 0;
};

const asIso = (value) => {
  if (!value) return null;
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return null;
  // Reject obviously future times; client clocks can be wrong, so do not trust them for enforcement.
  if (date.getTime() > Date.now() + 86400000) return null;
  return date.toISOString();
};

export function parsePasteOrigin(form = {}) {
  const fields = ["paste_count", "paste_chars", "typed_after_paste_chars", "deleted_after_paste_chars", "first_paste_at", "last_paste_at"];
  if (!form) return null;
  if (!fields.some((field) => Object.prototype.hasOwnProperty.call(form, field))) {
    // Older readers only sent a character total under `pasted`. Preserve that signal, without inventing edit data.
    const legacyChars = asCount(form.pasted);
    if (!legacyChars) return null;
    return { version: 1, pasteCount: 1, pasteChars: legacyChars, typedAfterPasteChars: 0, deletedAfterPasteChars: 0, firstPasteAt: null, lastPasteAt: null, legacy: true };
  }
  const pasteChars = asCount(form.paste_chars);
  const pasteCount = pasteChars > 0 ? Math.max(1, asCount(form.paste_count, MAX_EVENTS)) : 0;
  let firstPasteAt = asIso(form.first_paste_at);
  let lastPasteAt = asIso(form.last_paste_at);
  if (firstPasteAt && lastPasteAt && new Date(lastPasteAt) < new Date(firstPasteAt)) [firstPasteAt, lastPasteAt] = [lastPasteAt, firstPasteAt];
  return {
    version: 1,
    pasteCount,
    pasteChars,
    typedAfterPasteChars: asCount(form.typed_after_paste_chars),
    deletedAfterPasteChars: asCount(form.deleted_after_paste_chars),
    firstPasteAt,
    lastPasteAt,
  };
}

/** A neutral teacher-only cue. Returns null when no paste was reported. */
export function pasteCue(meta) {
  if (!meta || typeof meta !== "object") return null;
  const pasteCount = asCount(meta.pasteCount, MAX_EVENTS);
  const pasteChars = asCount(meta.pasteChars);
  if (!pasteCount || !pasteChars) return null;
  const typed = asCount(meta.typedAfterPasteChars);
  const deleted = asCount(meta.deletedAfterPasteChars);
  const pieces = [meta.legacy ? `${pasteChars.toLocaleString("en-GB")} chars reported as pasted` : `${pasteChars.toLocaleString("en-GB")} chars pasted in ${pasteCount} ${pasteCount === 1 ? "paste" : "pastes"}`];
  if (typed) pieces.push(`${typed.toLocaleString("en-GB")} typed after`);
  if (deleted) pieces.push(`${deleted.toLocaleString("en-GB")} deleted after`);
  const last = meta.lastPasteAt ? new Date(meta.lastPasteAt) : null;
  const time = last && !Number.isNaN(last.getTime())
    ? last.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Shanghai" })
    : "";
  return {
    label: "Paste signal",
    text: pieces.join(" · "),
    detail: ["Client-reported from the composer", time ? `last paste ${time}` : "", meta.legacy ? "legacy composer, character total only" : "", "clipboard contents are not recorded"].filter(Boolean).join(" · "),
  };
}

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]));

export function pasteCueHtml(cue) {
  if (!cue) return "";
  return `<p class="paste-cue" title="${esc(cue.detail || "")}"><strong>${esc(cue.label || "Paste signal")}</strong> ${esc(cue.text || "")}</p>`;
}
