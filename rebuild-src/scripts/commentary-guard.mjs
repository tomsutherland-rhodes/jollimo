// Commentary guard: the commentary field is not an ESL glossary.
// Rules run first; Qwen handles paraphrases and ambiguous cases.
// Privacy: only the submitted text and its quotation are sent, never a pen name or account id.

import { readFileSync, existsSync } from "node:fs";

const ENV_FILE = "C:/Users/south/.dsh/secrets/qwen.env";
const BASE = process.env.QWEN_BASE_URL || "https://maas.qianwenaiapi.com/compatible-mode/v1";
const MODEL = process.env.QWEN_MODEL || "qwen3.8-flash";
const CEFR = JSON.parse(readFileSync("src/data/cefr.json", "utf8")).words;

function key() {
  if (process.env.QWEN_API_KEY) return process.env.QWEN_API_KEY;
  try {
    if (!existsSync(ENV_FILE)) return "";
    const line = readFileSync(ENV_FILE, "utf8").split(/\r?\n/).find((row) => row.startsWith("QWEN_API_KEY="));
    return line ? line.split("=").slice(1).join("=").trim() : "";
  } catch {
    return "";
  }
}

const qwenEnabled = () => process.env.LOCAL_QWEN !== "off" && Boolean(key());

const RULE_PATTERNS = [
  /^[\w'’-]+\s*[:=]\s*\S+/i,
  /\b(means?|meaning|defined as|definition|translate|translation|synonym|antonym|pronunciation|part of speech|vocabulary|glossary)\b/i,
  /\b(in (chinese|spanish|french|korean|japanese)|中文|英文|翻译|意思|词典)\b/i,
  /^\s*(noun|verb|adjective|adverb|pronoun|preposition)\s*[:\-]/i,
];

const RULE_MESSAGE = "That reads like ESL support. Definitions belong in the ESL support tab, not the literary commentary.";

const normalizeWord = (value) => String(value || "").toLowerCase().replace(/[’]/g, "'").replace(/^[^a-z]+|[^a-z]+$/g, "");

export function screenByRules(text) {
  const value = String(text || "").trim();
  if (!value) return null;
  if (RULE_PATTERNS.some((pattern) => pattern.test(value))) {
    return { verdict: "esl_support", confidence: 0.98, source: "rules", reason: RULE_MESSAGE };
  }
  const definition = value.match(/^["'“‘]?([A-Za-z][A-Za-z'’-]*)["'”’]?\s+(is|are|refers to|describes|means|denotes)\s+(a|an|the|when|someone|something|what)\b/i);
  if (definition && CEFR[normalizeWord(definition[1])]) {
    return { verdict: "esl_support", confidence: 0.9, source: "rules", reason: RULE_MESSAGE };
  }
  return null;
}

const SYSTEM = [
  "You screen one submission for the literary commentary field of a school reading platform.",
  "Return JSON only: {\"verdict\":\"commentary\"|\"esl_support\"|\"unclear\",\"confidence\":0.0,\"reason\":\"one short sentence\"}.",
  "classify as esl_support when the main act is explaining a word: a definition, translation, pronunciation, grammar explanation, synonym/antonym list, glossary gloss, or an answer to what a word means. A correct definition is still esl_support.",
  "classify as commentary when the writer interprets, analyses, questions, notices structure, character, image, theme, or connects the quotation to an idea. A quotation plus an interpretive claim is commentary, even when it discusses a difficult word's effect.",
  "classify as unclear only when the text could genuinely be either; do not use unclear to avoid a decision.",
  "Never judge the reader. Never correct the writing. Do not invent a quotation.",
].join(" ");

export async function screenWithQwen(text, quote = "") {
  if (!qwenEnabled()) return null;
  const value = String(text || "").slice(0, 1200);
  const context = String(quote || "").slice(0, 500);
  let lastError = "";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(`${BASE}/chat/completions`, {
        method: "POST",
        headers: { authorization: `Bearer ${key()}`, "content-type": "application/json" },
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({
          model: MODEL,
          temperature: 0,
          max_tokens: 160,
          enable_thinking: false,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: SYSTEM },
            { role: "user", content: `Quotation:\n${context}\n\nSubmission:\n${value}` },
          ],
        }),
      });
      if (!response.ok) {
        lastError = `Qwen returned ${response.status}.`;
        continue;
      }
      const data = await response.json();
      const content = data.choices?.[0]?.message?.content || "";
      const start = content.indexOf("{");
      const end = content.lastIndexOf("}");
      if (start < 0 || end <= start) {
        lastError = "Qwen returned no JSON.";
        continue;
      }
      const parsed = JSON.parse(content.slice(start, end + 1));
      const verdict = String(parsed.verdict || "unclear").toLowerCase();
      return {
        verdict: ["commentary", "esl_support", "unclear"].includes(verdict) ? verdict : "guard_error",
        confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0)),
        source: "qwen",
        reason: String(parsed.reason || "").slice(0, 240),
      };
    } catch (error) {
      lastError = String(error.cause?.message || error.message || "Qwen unavailable").slice(0, 200);
    }
  }
  return { verdict: "guard_error", confidence: 0, source: "qwen", reason: lastError };
}

/**
 * @returns {Promise<{verdict:string, confidence:number, source:string, reason:string}>}
 */
export async function screenCommentary(text, quote = "") {
  const rule = screenByRules(text);
  if (rule) return rule;
  const model = await screenWithQwen(text, quote);
  if (model) return model;
  // No model configured: rule pass only. The local prototype must remain usable offline.
  return { verdict: "commentary", confidence: 0, source: "rules", reason: "No definition-shaped language found." };
}

export const commentaryGuardEnabled = () => qwenEnabled();
