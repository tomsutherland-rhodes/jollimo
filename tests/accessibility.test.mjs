import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { JSDOM } from "jsdom";

const pages = [
  "rebuild-src/dist/index.html",
];

for (const file of pages) {
  test(`no serious accessibility violations in ${file}`, async () => {
    assert.ok(fs.existsSync(file), `${file} should exist after the fixture build`);
    const dom = new JSDOM(fs.readFileSync(file, "utf8"), {
      url: "https://jollimo.test/",
      runScripts: "outside-only",
    });
    globalThis.window = dom.window;
    globalThis.document = dom.window.document;
    globalThis.Node = dom.window.Node;
    globalThis.Element = dom.window.Element;
    globalThis.HTMLElement = dom.window.HTMLElement;
    const axe = (await import("axe-core")).default;
    const result = await axe.run(dom.window.document, {
      rules: { "color-contrast": { enabled: false } },
    });
    const serious = result.violations.filter((violation) => ["serious", "critical"].includes(violation.impact));
    assert.deepEqual(
      serious.map((violation) => ({ id: violation.id, nodes: violation.nodes.map((node) => node.target) })),
      [],
    );
  });
}
