import test from "node:test";
import assert from "node:assert/strict";
import {
  configureQwen,
  thinkingControls,
  modelProvider,
  screenWithQwen,
  qwenJson,
  judgeDownvote,
  judgeBanner,
  classifyGloss,
  qwenProbe,
} from "../lib/moderation-qwen.mjs";

const envelope = (content) => new Response(JSON.stringify({
  choices: [{ message: { content: JSON.stringify(content) } }],
}), { status: 200, headers: { "content-type": "application/json" } });

test("provider thinking controls follow the configured endpoint and model", () => {
  assert.equal(modelProvider("https://api.deepseek.com", "deepseek-flash"), "deepseek");
  assert.equal(modelProvider("https://maas.qianwenaiapi.com/compatible-mode/v1", "qwen3.8-flash"), "qwen");
  assert.equal(modelProvider("https://example.test/v1", "deepseek-v4-pro"), "deepseek");
  assert.equal(modelProvider("https://example.test/v1", "qwen3.8-flash"), "qwen");
  assert.equal(modelProvider("https://maas.qianwenaiapi.com/compatible-mode/v1", "deepseek-flash"), "qwen", "the endpoint host decides the request dialect");
  assert.equal(modelProvider("https://example.test/v1", "custom-model"), "");
  assert.deepEqual(thinkingControls("https://api.deepseek.com", "deepseek-flash"), { thinking: { type: "disabled" } });
  assert.deepEqual(thinkingControls("https://maas.qianwenaiapi.com/compatible-mode/v1", "qwen3.8-flash"), { enable_thinking: false });
  assert.deepEqual(thinkingControls("https://example.test/v1", "custom-model"), {});
});

test("every model call disables thinking in DeepSeek's own field", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  configureQwen({ apiKey: "test-key", baseUrl: "https://api.deepseek.com", model: "deepseek-flash", enabled: true });
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    return envelope({
      categories: [], urgent: false, confidence: 0.9, rationale: "harmless",
      ok: true, verdict: "legitimate", summary: "fine", evidence: "",
      appropriate: true, is_gloss: false, language: "en",
    });
  };
  try {
    await screenWithQwen("A harmless classroom comment.");
    await qwenJson({ system: "Return JSON only.", input: "ping" });
    await judgeDownvote({ note: "n", quote: "q", unit: "u", reason: "r", restatement: "r" });
    await judgeBanner({ book: "b", chapter: "1", title: "t", variant: "v", caption: "c" });
    await classifyGloss({ text: "t", quote: "q", unit: "u" });
    await qwenProbe();
    assert.equal(calls.length, 6);
    for (const call of calls) {
      assert.equal(call.url, "https://api.deepseek.com/chat/completions");
      assert.equal(call.body.model, "deepseek-flash");
      assert.deepEqual(call.body.thinking, { type: "disabled" });
      assert.equal("enable_thinking" in call.body, false, "DeepSeek must not receive Qwen's thinking field");
    }
  } finally {
    globalThis.fetch = originalFetch;
    configureQwen({ apiKey: "", baseUrl: "", model: "", enabled: false });
  }
});

test("the Qwen fallback keeps using enable_thinking", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  configureQwen({ apiKey: "test-key", baseUrl: "https://maas.qianwenaiapi.com/compatible-mode/v1", model: "qwen3.8-flash", enabled: true });
  globalThis.fetch = async (url, init) => {
    calls.push(JSON.parse(init.body));
    return envelope({ categories: [], urgent: false, confidence: 0.9, rationale: "harmless" });
  };
  try {
    await screenWithQwen("A harmless classroom comment.");
    await qwenJson({ system: "Return JSON only.", input: "ping" });
    assert.equal(calls.length, 2);
    for (const call of calls) {
      assert.equal(call.enable_thinking, false);
      assert.equal("thinking" in call, false, "Qwen must not receive DeepSeek's thinking field");
    }
  } finally {
    globalThis.fetch = originalFetch;
    configureQwen({ apiKey: "", baseUrl: "", model: "", enabled: false });
  }
});
