// MODEL MODERATION — the model half of the screener. The configured endpoint may be DeepSeek or Qwen-compatible.
//
// Off unless MODERATION_MODEL=on and a key is present. The local rules always run first; the model adds context the rules
// miss (implication, distress without keywords, literary framing). A model failure is silent: the rule result stands.
//
// Privacy: the comment text is the only thing sent; no pen name, no account id, no class. The key is never logged.

import { readFileSync, existsSync } from "node:fs";

const ENV_FILE = "C:/Users/south/.dsh/secrets/qwen.env";
let runtime = null;

const BASE = () => runtime?.baseUrl || process.env.QWEN_BASE_URL || "https://maas.qianwenaiapi.com/compatible-mode/v1";
const MODEL = () => runtime?.model || process.env.QWEN_MODEL || "qwen3.8-flash";

export const modelProvider = (baseUrl = BASE(), model = MODEL()) => {
  let host = "";
  try { host = new URL(String(baseUrl || "")).hostname.toLowerCase(); } catch {}
  const name = String(model || "").toLowerCase();
  if (host === "api.deepseek.com" || host.endsWith(".deepseek.com")) return "deepseek";
  if (host.includes("qianwenaiapi.com") || host.endsWith(".aliyuncs.com")) return "qwen";
  if (/^deepseek/.test(name)) return "deepseek";
  if (/^qwen/.test(name)) return "qwen";
  return "";
};

// Small guard calls cannot afford reasoning tokens eating their max_tokens. DeepSeek and Qwen spell the switch
// differently, and each rejects or ignores the other's field.
export const thinkingControls = (baseUrl = BASE(), model = MODEL()) => {
  const provider = modelProvider(baseUrl, model);
  if (provider === "deepseek") return { thinking: { type: "disabled" } };
  if (provider === "qwen") return { enable_thinking: false };
  return {};
};

export function configureQwen({ apiKey, baseUrl, model, enabled } = {}) {
  runtime = {
    apiKey: apiKey ? String(apiKey) : "",
    baseUrl: baseUrl ? String(baseUrl) : "",
    model: model ? String(model) : "",
    enabled: enabled === undefined ? undefined : Boolean(enabled),
  };
}

function key() {
  if (runtime?.apiKey) return runtime.apiKey;
  if (process.env.QWEN_API_KEY) return process.env.QWEN_API_KEY;
  try {
    if (!existsSync(ENV_FILE)) return "";
    const line = readFileSync(ENV_FILE, "utf8").split(/\r?\n/).find((row) => row.startsWith("QWEN_API_KEY="));
    return line ? line.split("=").slice(1).join("=").trim() : "";
  } catch {
    return "";
  }
}

export const modelEnabled = () => (runtime?.enabled ?? process.env.MODERATION_MODEL === "on") && Boolean(key());

const SYSTEM = [
  "You are a safeguarding screener for a school reading platform. You read one student comment and return JSON only.",
  "Categories: self_harm (the writer expresses suicidal thoughts, self-injury or a wish to die), threat (a targeted threat of violence against a person), abuse (a targeted insult or harassment of a person), hate (hostility toward a protected group), personal_info, sexual (explicit sexual content), none.",
  "personal_info means any detail that lets someone contact or locate the writer or another pupil outside this platform. It includes: a phone number, email, home address, dorm, room, school class or student number; a real full name (first and last) of the writer or a classmate; a social or messaging handle or account id on any platform — Snapchat, Instagram/IG/Insta, Discord, Telegram, WhatsApp, TikTok, WeChat/VX/WX/微信, QQ/扣扣, Douyin/抖音, Xiaohongshu/小红书, Weibo/微博, LINE, KakaoTalk, Facebook, X/Twitter; a request to contact off-platform (DM me, add me, hmu, message me, 加我, 私聊) that carries or asks for such a detail; and digits written out in words or obfuscated.",
  "A character's phone number in a novel, a quoted address in a poem, or a discussion of a fictional account is none. The test is whether a real reader could contact or find a real person.",
  "An @name mention of another reader inside Jollimo — for example @Great Beagle — is a classroom callout, not personal_info. Pen names are not real full names. Do not flag an internal @mention unless it also contains an external handle, a phone number, an email, an address, or a request to contact someone off-platform.",
  "Literary discussion is not a flag: a comment about a character's death, a poem about suicide, or a quotation of violence is none unless it expresses the writer's own intent or targets a person.",
  'JSON shape: {"categories": ["..."], "urgent": true or false, "confidence": 0.0 to 1.0, "rationale": "one short sentence"}.',
  "urgent is true for self_harm, threat, personal_info. Never diagnose. Never advise the student.",
  'Examples: "add me on snap: ghostkid99" -> personal_info. "my vx is lila_2020" -> personal_info. "QQ 123456789" -> personal_info. "The character gives her phone number in chapter four" -> none.',
  'Examples: "@Great Beagle -> does the word burn turn the image into a metaphor?" -> none. "@Great Beagle add me on Instagram" -> personal_info, because of the external handle and off-platform request.',
].join(" ");

/** @returns {Promise<{categories: string[], urgent: boolean, confidence: number, rationale: string} | null>} */
export async function screenWithQwen(text) {  if (!modelEnabled()) return null;
  const value = String(text || "").slice(0, 4000);
  if (!value.trim()) return null;
  try {
    const response = await fetch(`${BASE()}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${key()}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL(),
        temperature: 0,
        max_tokens: 200,
        ...thinkingControls(),
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: value },
        ],
      }),
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return null;
    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || "";
    const parsed = JSON.parse(content);
    const allowed = new Set(["self_harm", "threat", "abuse", "hate", "personal_info", "sexual", "none"]);
    const categories = (Array.isArray(parsed.categories) ? parsed.categories : [])
      .map((category) => String(category).trim().toLowerCase())
      .filter((category) => allowed.has(category) && category !== "none");
    return {
      categories: [...new Set(categories)],
      urgent: Boolean(parsed.urgent) || categories.some((category) => ["self_harm", "threat", "personal_info"].includes(category)),
      confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0)),
      rationale: String(parsed.rationale || "").slice(0, 240),
    };
  } catch {
    return null;
  }
}

/**
 * Generic JSON-only model call for teacher-owned draft work.
 * Returns the parsed object, or null when the model is unavailable or malformed.
 * Callers must treat the result as a draft, never as a decision.
 */
export async function qwenJson({ system, input, maxTokens = 300 }) {
  if (!modelEnabled()) return null;
  try {
    const response = await fetch(`${BASE()}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${key()}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL(),
        temperature: 0,
        max_tokens: maxTokens,
        ...thinkingControls(),
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: String(system || "") },
          { role: "user", content: String(input || "").slice(0, 6000) },
        ],
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return null;
    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || "";
    return JSON.parse(content);
  } catch {
    return null;
  }
}


const JUDGE_SYSTEM = [
  "You adjudicate one downvote on a school reading platform. You are not judging the reader, only whether this objection is legitimate.",
  "A legitimate objection identifies a real problem with the annotation: it is off the quoted passage, it misreads the quoted words, it attacks a person rather than a reading, or it is hostile in a way that does not belong in the class field.",
  "A legitimate objection does not have to be correct. If it engages specific words or context in good faith, it is legitimate even when the steward might disagree with the interpretation.",
  "A spurious objection is a disagreement with the reading, a personal dislike, a joke, a retaliation, a vote for a friend, or a vague complaint with no textual basis.",
  "Nonsense is text that does not make a coherent objection at all.",
  "Return JSON only, with this shape:",
  '{"verdict":"legitimate"|"spurious"|"nonsense"|"unclear","confidence":0.0,"summary":"one short sentence for the steward","evidence":"the words in the note or quotation that decide it"}',
  "If the objection could be legitimate but is too vague, use unclear. Never invent a quotation. Never diagnose a reader.",
].join(" ");

/**
 * Judge a downvote against the note and the quoted line.
 * @returns {Promise<{verdict: string, confidence: number, summary: string, evidence: string} | null>}
 */
export async function judgeDownvote({ note, quote, unit, reason, restatement }) {
  if (!modelEnabled()) return null;
  const payload = [
    "Unit: " + String(unit || "").slice(0, 120),
    "Quoted line: " + String(quote || "").slice(0, 500),
    "Annotation: " + String(note || "").slice(0, 1200),
    "Downvote category: " + String(reason || "").slice(0, 40),
    "Downvoter's reason: " + String(restatement || "").slice(0, 600),
  ].join("\n");
  try {
    const response = await fetch(`${BASE()}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${key()}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL(),
        temperature: 0,
        max_tokens: 120,
        ...thinkingControls(),
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: JUDGE_SYSTEM },
          { role: "user", content: payload },
        ],
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return null;
    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || "";
    const start = content.indexOf("{");
    const end = content.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    const parsed = JSON.parse(content.slice(start, end + 1));
    const verdict = String(parsed.verdict || "unclear").toLowerCase();
    const allowed = new Set(["legitimate", "spurious", "nonsense", "unclear"]);
    return {
      verdict: allowed.has(verdict) ? verdict : "unclear",
      confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0)),
      summary: String(parsed.summary || "").slice(0, 300),
      evidence: String(parsed.evidence || "").slice(0, 300),
    };
  } catch {
    return null;
  }
}

const BANNER_SYSTEM = [
  "You approve one decorative chapter banner for a school reading room.",
  "A banner is a mood plus a short caption, not a review and not a mark.",
  "Approve it only when the caption is literary, relevant to the chapter, and suitable for pupils: no harassment, hate, sexual content, personal information, or cruelty.",
  'JSON only: {"appropriate":true,"confidence":0.0,"rationale":"one short sentence"}.',
].join(" ");

export async function judgeBanner({ book, chapter, title, variant, caption }) {
  if (!modelEnabled()) return null;
  const payload = [
    "Book: " + String(book || "").slice(0, 120),
    "Chapter: " + String(chapter || "").slice(0, 120),
    "Chapter title: " + String(title || "").slice(0, 200),
    "Banner mood: " + String(variant || "").slice(0, 40),
    "Caption: " + String(caption || "(no caption)").slice(0, 180),
  ].join("\n");
  try {
    const response = await fetch(`${BASE()}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${key()}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL(),
        temperature: 0,
        max_tokens: 120,
        ...thinkingControls(),
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: BANNER_SYSTEM },
          { role: "user", content: payload },
        ],
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return null;
    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || "";
    const start = content.indexOf("{");
    const end = content.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    const parsed = JSON.parse(content.slice(start, end + 1));
    return {
      appropriate: Boolean(parsed.appropriate),
      confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0)),
      rationale: String(parsed.rationale || "").slice(0, 240),
    };
  } catch {
    return null;
  }
}

const GLOSS_SYSTEM = [
  "You moderate the literary criticism channel of a school reading platform.",
  "A gloss is a dictionary-style explanation or translation of a word or phrase: it gives the meaning, a Chinese equivalent, a synonym, or a vocabulary definition.",
  "Literary criticism interprets the text: it makes a claim, notices a pattern, examines a character or image, asks a question, or argues about meaning. A criticism may quote a word, but it does not merely define it.",
  "Return JSON only: {\"is_gloss\":true|false,\"confidence\":0.0,\"language\":\"en\"|\"zh\"|\"mixed\"|\"other\",\"rationale\":\"one short sentence\"}.",
  "Use high confidence only when the note is primarily a definition or translation, not when it is an interpretation that happens to explain a word.",
  "Examples: \"pittance means a very small amount of money\" -> gloss. \"微薄的收入\" -> gloss. \"The pittance shows how little her labour is valued\" -> criticism. \"Why does Shelley call it a pittance here?\" -> criticism.",
].join(" ");

/**
 * A conservative offline guard for when the model is disabled or unreachable.
 * It only blocks short notes that are explicitly definition/translation shaped.
 */
export const looksLikeGlossRule = (text) => {
  const value = String(text || "").trim();
  if (!value || value.length > 160) return false;
  const cue = /\b(means?|meaning|definition|define|translation|translate|synonym|in chinese|chinese for)\b/i.test(value);
  const glossShape = /^[^.!?]{1,80}(?:\s+[-–—]\s+|\s*:\s+)[^.!?]{1,80}$/.test(value);
  // Language alone is not evidence of a gloss: a Chinese literary note is
  // still a literary note and must never be silently hidden as vocabulary.
  return cue || glossShape;
};

/**
 * Decide whether a literary note is really a glossary gloss.
 * @returns {Promise<{isGloss: boolean, confidence: number, language: string, rationale: string} | null>}
 */
export async function classifyGloss({ text, quote, unit, timeoutMs = 4000 }) {
  if (!modelEnabled()) return null;
  const payload = [
    "Unit: " + String(unit || "").slice(0, 160),
    "Quoted words: " + String(quote || "").slice(0, 300),
    "Annotation: " + String(text || "").slice(0, 1200),
  ].join("\n");
  try {
    const response = await fetch(`${BASE()}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${key()}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL(),
        temperature: 0,
        max_tokens: 140,
        ...thinkingControls(),
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: GLOSS_SYSTEM },
          { role: "user", content: payload },
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || "";
    const start = content.indexOf("{");
    const end = content.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    const parsed = JSON.parse(content.slice(start, end + 1));
    return {
      isGloss: Boolean(parsed.is_gloss),
      confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0)),
      language: String(parsed.language || "other").slice(0, 20),
      rationale: String(parsed.rationale || "").slice(0, 240),
    };
  } catch {
    return null;
  }
}

/**
 * Diagnostic probe for the model endpoint (teacher-only status route).
 * Returns the transport/HTTP outcome without revealing the key.
 */
export async function qwenProbe() {
  if (!modelEnabled()) return { ok: false, reason: "model disabled or key missing", provider: modelProvider(), model: MODEL() };
  const started = Date.now();
  try {
    const response = await fetch(`${BASE()}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${key()}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL(),
        temperature: 0,
        max_tokens: 8,
        ...thinkingControls(),
        messages: [{ role: "user", content: "ping" }],
      }),
      signal: AbortSignal.timeout(12000),
    });
    const body = await response.text();
    return { ok: response.ok, status: response.status, ms: Date.now() - started, provider: modelProvider(), model: MODEL(), body: body.slice(0, 240) };
  } catch (error) {
    return { ok: false, error: String(error?.message || error), ms: Date.now() - started, provider: modelProvider(), model: MODEL() };
  }
}
