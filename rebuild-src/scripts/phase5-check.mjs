// Phase 5 field-health regression check. Local preview only.
const BASE = process.env.BASE_URL || "http://127.0.0.1:4321";
const response = await fetch(BASE + "/book/frankenstein/5");
const html = await response.text();
const lens = /<select[^>]*id="local-lens"/.test(html);
const optional = /Lens — optional/.test(html);
const explicitInterpretation = /<option value="interpretation">Interpretation<\/option>/.test(html);
const observationDefault = /option value="observation"/.test(html);
const threadHint = (html.match(/Open thread ↗/g) || []).length;
const lift = /id="thread-lift"/.test(html);
const row = { status: response.status, lens, optional, explicitInterpretation, observationDefault, threadHints: threadHint, lift };
console.table([row]);
if (!response.ok || !lens || !optional || !explicitInterpretation || observationDefault || threadHint < 6 || !lift) {
  console.error("\nPHASE 5 FAILED: commentary defaults are not explicit.");
  process.exit(1);
}
console.log("\nPHASE 5 PASS: lens is explicit, optional, and observation is no longer a default.");
