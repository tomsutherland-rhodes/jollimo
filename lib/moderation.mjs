// VETTING — A SCREENER, NOT A JUDGE.
//
// This reads shared writing and raises flags for a teacher. It never hides, deletes, marks or messages a pupil, and it never
// decides that something is abuse or a crisis: it says "a human should look at this". On a corpus that includes Macbeth and
// Dickinson, literary violence and death are expected, so every flag carries the excerpt and the context, and the teacher's
// judgement is the only judgement.
//
// The rules are deliberately few and legible. A model adapter can replace screen() later, behind the same interface and
// behind the same rule: flag, inform the teacher, never act.

const RULES = [
  {
    category: "self_harm",
    urgent: true,
    weight: 0.9,
    pattern: /\b(kill myself|suicide|suicidal|end my life|end it all|want to die|wanna die|better off dead|cut myself|self[- ]harm|no reason to live|don'?t want to be here)\b/i,
  },
  {
    category: "threat",
    urgent: true,
    weight: 0.8,
    pattern: /\b(i('| wi)ll (kill|hurt|beat|stab|shoot) you|you'?re dead|watch your back)\b/i,
  },
  {
    category: "abuse",
    urgent: false,
    weight: 0.5,
    pattern: /\b(you are (stupid|ugly|worthless|pathetic|a loser|fat)|nobody likes you|shut up|kill yourself)\b/i,
  },
  {
    category: "personal_info",
    urgent: true,
    weight: 0.7,
    pattern: /(\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b|[\w.+-]+@[\w-]+\.[\w.]{2,}|\b\d{1,5}\s+[A-Z][a-z]+\s+(street|road|avenue|lane)\b)/,
  },
];

const GUIDANCE = {
  self_harm: "Follow the school's safeguarding procedure now. Do not leave the child alone, do not confront them through the platform, and do not treat this flag as a diagnosis.",
  threat: "Treat as a possible safeguarding incident. Read the thread's context before acting; quotations of a text are not threats.",
  abuse: "Read the thread. If it is targeted, follow the school's anti-bullying procedure; if it is literary discussion, no action.",
  personal_info: "Consider hiding the note and telling the pupil why, so a classmate's details are not published.",
};

/** @returns {{categories: string[], score: number, urgent: boolean, excerpt: string, guidance: string[]}} */
export function screen(text) {
  const value = String(text || "").slice(0, 4000);
  const categories = [];
  let score = 0;
  let urgent = false;
  for (const rule of RULES) {
    if (rule.pattern.test(value)) {
      categories.push(rule.category);
      score = Math.max(score, rule.weight);
      urgent = urgent || rule.urgent;
    }
  }
  const excerpt = value.replace(/\s+/g, " ").trim().slice(0, 240);
  return { categories, score, urgent, excerpt, guidance: categories.map((category) => GUIDANCE[category]).filter(Boolean) };
}
