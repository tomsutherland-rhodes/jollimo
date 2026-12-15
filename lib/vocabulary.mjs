const WORD_SHAPE = /^[\p{L}\p{N}][\p{L}\p{N}'’-]*$/u;

export function cleanVocabularyWord(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}']+$/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function isVocabularyWord(value) {
  const word = cleanVocabularyWord(value);
  return Boolean(word) && !/\s/.test(word) && WORD_SHAPE.test(word);
}

// Code-level vocabulary. The approved human map is docs/VOCABULARY.md and
// docs/vocabulary.yaml; this module is the small contract the tests enforce.

export const VOCABULARY = Object.freeze({
  roles: {
    reader: { id: "ROLE_READER", label: "Reader", internal: "pupil" },
    clubLead: { id: "ROLE_CLUB_LEAD", label: "Club Lead", internal: "teacher/steward" },
    operator: { id: "ROLE_OPERATOR", label: "Operator", internal: "operator" },
  },
  places: {
    club: { id: "CLUB", label: "Club", internal: "sections" },
    circle: { id: "CIRCLE", label: "Circle", internal: "clubs" },
    shelf: { id: "SHELF", label: "Shelf" },
  },
  reading: {
    text: { id: "WORK", label: "Text", internal: "books.json/CATALOGUE" },
    part: { id: "UNIT", label: "Part", internal: "book unit" },
    assignment: { id: "ASSIGNMENT", label: "Reading assignment", internal: "assignments" },
    readingPlan: { id: "READING_PLAN", label: "Reading plan" },
    progress: { id: "READING_PROGRESS", label: "Reading progress", internal: "reading rows" },
  },
  annotations: {
    annotation: { id: "ANNOTATION", label: "Annotation", internal: "notes root" },
    reply: { id: "REPLY", label: "Reply", internal: "notes child" },
    shared: { id: "SHARED_FIELD", label: "Shared", internal: "/field" },
    vote: { id: "HELPFUL_VOTE", label: "Helpful vote", internal: "votes.value=1" },
  },
});

export const RETIRED_UI_LABELS = Object.freeze({
  comment: "Use Annotation or Reply",
  notes: "Use Annotations in reader-facing copy",
  room: "Use Club",
  classField: "Use Shared",
  topComments: "Use Top annotations",
  clubSubgroup: "Use Circle",
});
