// Reader annotation taxonomy. One shared vocabulary for the reader client and
// the server. This is the annotation/criticism layer only: no marking, marks,
// rubrics, grades or final state.

export const ANNOTATION_FAMILIES = Object.freeze({
  literature: Object.freeze({
    label: "Literature",
    subtypes: Object.freeze([
      "character",
      "setting",
      "plot",
      "conflict",
      "theme",
      "narration",
      "structure_form",
      "foreshadowing",
      "figurative_language",
      "imagery",
      "sound_devices",
      "symbolism",
      "irony",
      "motif",
      "allusion",
      "tone",
      "mood",
      "diction",
      "syntax",
      "lineation",
      "context",
    ]),
  }),
  argument: Object.freeze({
    label: "Argument",
    subtypes: Object.freeze([
      "thesis",
      "commentary",
      "line_of_reasoning",
      "organisation",
      "sophistication",
    ]),
  }),
});

// Hulu's literary/criticism vocabulary, with readable labels for Jollimo's UI.
export const ANNOTATION_SUBTYPE_LABELS = Object.freeze({
  character: "Character",
  setting: "Setting",
  plot: "Plot",
  conflict: "Conflict",
  theme: "Theme",
  narration: "Narration / POV",
  structure_form: "Structure / Form",
  foreshadowing: "Foreshadowing",
  figurative_language: "Figurative language",
  imagery: "Imagery",
  sound_devices: "Sound devices",
  symbolism: "Symbolism",
  irony: "Irony",
  motif: "Motif",
  allusion: "Allusion",
  tone: "Tone",
  mood: "Mood",
  diction: "Diction",
  syntax: "Syntax",
  lineation: "Lineation",
  context: "Context",
  thesis: "Thesis",
  commentary: "Commentary",
  line_of_reasoning: "Line of reasoning",
  organisation: "Organisation",
  sophistication: "Sophistication",
});

// Existing Jollimo lenses stay valid as legacy tags. Where a legacy lens has a
// clear Hulu equivalent, the alias lets new views surface the richer grouping
// without rewriting history.
export const LEGACY_LENS_ALIASES = Object.freeze({
  Character: { tag: "literature", subtype: "character" },
  Setting: { tag: "literature", subtype: "setting" },
  Narration: { tag: "literature", subtype: "narration" },
  Theme: { tag: "literature", subtype: "theme" },
  Conflict: { tag: "literature", subtype: "conflict" },
  Imagery: { tag: "literature", subtype: "imagery" },
  Tone: { tag: "literature", subtype: "tone" },
  "Figurative language": { tag: "literature", subtype: "figurative_language" },
  Sound: { tag: "literature", subtype: "sound_devices" },
  "Rhythm and metre": { tag: "literature", subtype: "sound_devices" },
  "Line break": { tag: "literature", subtype: "lineation" },
  Form: { tag: "literature", subtype: "structure_form" },
  Diction: { tag: "literature", subtype: "diction" },
  "Dramatic irony": { tag: "literature", subtype: "irony" },
  Pacing: { tag: "literature", subtype: "structure_form" },
  Structure: { tag: "literature", subtype: "structure_form" },
  "Speaker note": { tag: "literature", subtype: "narration" },
  Dialogue: { tag: "literature", subtype: "structure_form" },
  Staging: { tag: "literature", subtype: "context" },
  Soliloquy: { tag: "literature", subtype: "structure_form" },
  Turn: { tag: "literature", subtype: "structure_form" },
  Interpretation: { tag: "argument", subtype: "commentary" },
});

export const ANNOTATION_FAMILY_TAGS = Object.freeze(Object.keys(ANNOTATION_FAMILIES));

export function isAnnotationFamily(tag) {
  return Object.prototype.hasOwnProperty.call(ANNOTATION_FAMILIES, String(tag || ""));
}

export function annotationSubtypes(tag) {
  return ANNOTATION_FAMILIES[String(tag || "")]?.subtypes || [];
}

export function isKnownAnnotationSubtype(tag, subtype) {
  const value = String(subtype || "");
  if (!value) return true;
  return annotationSubtypes(tag).includes(value);
}

export function isKnownAnnotationPair(tag, subtype) {
  if (!tag) return false;
  if (isAnnotationFamily(tag)) return isKnownAnnotationSubtype(tag, subtype);
  return !subtype;
}

export function annotationSubtypeLabel(subtype) {
  return ANNOTATION_SUBTYPE_LABELS[String(subtype || "")] || String(subtype || "");
}

export function annotationLabel(tag, subtype) {
  if (isAnnotationFamily(tag)) {
    const family = ANNOTATION_FAMILIES[tag];
    return subtype ? `${family.label} · ${annotationSubtypeLabel(subtype)}` : family.label;
  }
  return String(tag || "");
}

// Serialisable payload for the reader page's dependency-free palette code.
export function annotationTaxonomyClientPayload() {
  return Object.fromEntries(
    Object.entries(ANNOTATION_FAMILIES).map(([id, family]) => [
      id,
      { label: family.label, subtypes: family.subtypes.map((subtype) => ({ id: subtype, label: annotationSubtypeLabel(subtype) })) },
    ]),
  );
}
