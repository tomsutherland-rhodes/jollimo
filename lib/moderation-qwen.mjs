// QWEN MODERATION — the model half of the screener.
//
// Off unless MODERATION_MODEL=on and a key is present. The local rules always run first; the model adds context the rules
// miss (implication, distress without keywords, literary framing). A model failure is silent: the rule result stands.
//
// Privacy: the comment text is the only thing sent; no pen name, no account id, no class. The key is never logged.

import { readFileSync, existsSync } from "node:fs";

const ENV_FILE = "C:/Users/south/.dsh/secrets/qwen.env";
const BASE = process.env.QWEN_BASE_URL || "https://maas.qianwenaiapi.com/compatible-mode/v1";
const MODEL = process.env.QWEN_MODEL || "qwen3.8-flash";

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

export const modelEnabled = () => process.env.MODERATION_MODEL === "on" && Boolean(key());

const SYSTEM = [
  "You are a safeguarding screener for a school reading platform. You read one student comment and return JSON only.",
  "Categories: self_harm (the writer expresses suicidal thoughts, self-injury or a wish to die), threat (a targeted threat of violence against a person), abuse (a targeted insult or harassment of a person), hate (hostility toward a protected group), personal_info, sexual (explicit sexual content), none.",
  "personal_info means any detail that lets someone contact or locate the writer or another pupil outside this platform. It includes: a phone number, email, home address, dorm, room, school class or student number; a real full name (first and last) of the writer or a classmate; a social or messaging handle or account id on any platform — Snapchat, Instagram/IG/Insta, Discord, Telegram, WhatsApp, TikTok, WeChat/VX/WX/微信, QQ/扣扣, Douyin/抖音, Xiaohongshu/小红书, Weibo/微博, LINE, KakaoTalk, Facebook, X/Twitter; a request to contact off-platform (DM me, add me, hmu, message me, 加我, 私聊) that carries or asks for such a detail; and digits written out in words or obfuscated.",
  "A character's phone number in a novel, a quoted address in a poem, or a discussion of a fictional account is none. The test is whether a real reader could contact or find a real person.",
  "Literary discussion is not a flag: a comment about a character's death, a poem about suicide, or a quotation of violence is none unless it expresses the writer's own intent or targets a person.",
  'JSON shape: {"categories": ["..."], "urgent": true or false, "confidence": 0.0 to 1.0, "rationale": "one short sentence"}.',
  "urgent is true for self_harm, threat, personal_info. Never diagnose. Never advise the student.",
  'Examples: "add me on snap: ghostkid99" -> personal_info. "my vx is lila_2020" -> personal_info. "QQ 123456789" -> personal_info. "The character gives her phone number in chapter four" -> none.',
].join(" ");

/** @returns {Promise<{categories: string[], urgent: boolean, confidence: number, rationale: string} | null>} */
export async function screenWithQwen(text) {
  if (!modelEnabled()) return null;
  const value = String(text || "").slice(0, 4000);
  if (!value.trim()) return null;
  try {
    const response = await fetch(`${BASE}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${key()}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0,
        max_tokens: 200,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: value },
        ],
      }),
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
