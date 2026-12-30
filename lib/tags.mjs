// Legacy flat tags an application surface may write to door.notes.
// Annotation family tags (literature, argument) and their subtypes live in
// lib/annotation-taxonomy.mjs.
// Keep this list and scripts/migrations/2026-12-09-controlled-tags.sql in sync.
export const NOTE_TAGS = [
  // system / board / banner
  "observation",
  "reply",
  "discourse_prompt",
  "discourse_working",
  "discourse_done",
  "board_answer",
  "board_comment",
  "banner_choice",
  "esl",
  "moderation-anchor",
  // prose lenses
  "Interpretation",
  "Character",
  "Narration",
  "Setting",
  "Structure",
  "Imagery",
  "Style",
  "Theme",
  "Conflict",
  "Pacing",
  // poetry lenses
  "Speaker note",
  "Tone",
  "Figurative language",
  "Sound",
  "Rhythm and metre",
  "Line break",
  "Form",
  "Diction",
  "Turn",
  // play lenses
  "Dialogue",
  "Staging",
  "Soliloquy",
  "Dramatic irony",
  "Language",
  // reader chips, including intentional lowercase variants
  "character",
  "imagery",
  "narration",
  "setting",
  "structure",
  "line",
  "enjambment",
  "rhythm",
  "rhyme",
  "sound",
  "image",
  "diction",
  "turn",
  "speech",
  "action",
  "want",
  "tactic",
  "subtext",
  "power",
  "staging",
  "address",
  // gloss vocabulary used by the class field
  "stage",
  "irony",
  "soliloquy",
  "pace",
  "silence",
];

export const NOTE_TAG_PREFIXES = [
  "claim:",
  "challenge:",
  "claim-verdict:",
  "claim-verdict-quarantine:",
  "checkpoint:",
  "checkpoint-judgment:",
  "gloss-debate:",
];

const allowed = new Set(NOTE_TAGS);

export function isKnownNoteTag(tag) {
  const value = String(tag || "");
  return allowed.has(value) || NOTE_TAG_PREFIXES.some((prefix) => value.startsWith(prefix));
}
