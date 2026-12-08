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
