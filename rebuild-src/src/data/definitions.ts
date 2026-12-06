export type Definition = {
  word: string;
  level: "C1" | "C2";
  body: string;
  example: string;
};

// A small reviewed starter set. ESL is a separate layer from literary commentary:
// these are lexical supports anchored to words in the unit, not class-field notes.
export const definitions: Record<string, Definition[]> = {
  "frankenstein:5": [
    {
      word: "pittance",
      level: "C2",
      body: "a very small amount of money; an amount too small to live on comfortably",
      example: "a pittance of their former fortune",
    },
    {
      word: "syndics",
      level: "C2",
      body: "public officials in a city or republic who manage its government and finances",
      example: "counsellors and syndics of the republic",
    },
    {
      word: "indefatigable",
      level: "C1",
      body: "never becoming tired; continuing with unbroken energy",
      example: "his indefatigable attention to public business",
    },
    {
      word: "oblivion",
      level: "C1",
      body: "the state of being completely forgotten, or of no longer existing",
      example: "poverty and oblivion",
    },
    {
      word: "magnificence",
      level: "C1",
      body: "impressive beauty, scale or splendour",
      example: "his former rank and magnificence",
    },
  ],
};
