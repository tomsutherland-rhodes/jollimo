// Phase 1 navigation regression check. Local preview only.
const BASE = process.env.BASE_URL || "http://127.0.0.1:4321";

const checks = [
  { path: "/", crumbs: 0, current: 1, author: null },
  { path: "/book/frankenstein/", crumbs: 3, current: 1, author: "/writers/mary-shelley/" },
  { path: "/book/frankenstein/5", crumbs: 4, current: 1, author: "/writers/mary-shelley/" },
  { path: "/poets/emily-dickinson/", crumbs: 3, current: 1, author: null },
  { path: "/writers/mary-shelley/", crumbs: 3, current: 1, author: null },
];

let failed = 0;
const rows = [];
for (const check of checks) {
  const response = await fetch(BASE + check.path);
  const html = await response.text();
  const crumbBlock = html.match(/<nav class="crumbs"[\s\S]*?<\/nav>/)?.[0] || "";
  const crumbs = (crumbBlock.match(/<li>/g) || []).length;
  const current = (html.match(/aria-current="page"/g) || []).length;
  const authorPresent = check.author ? html.includes(`href="${check.author}"`) : true;
  const masthead = html.match(/<header class="masthead">([\s\S]*?)<\/header>/)?.[1] || "";
  const hardcoded = masthead.includes("/book/frankenstein/");
  const okay = response.ok && crumbs === check.crumbs && current === check.current && authorPresent && !hardcoded;
  if (!okay) failed += 1;
  rows.push({ route: check.path, status: response.status, crumbs, current, authorLink: authorPresent, hardcoded, okay });
}

const missing = await fetch(BASE + "/book/does-not-exist/");
const missingOkay = missing.status === 404;
if (!missingOkay) failed += 1;
rows.push({ route: "/book/does-not-exist/", status: missing.status, crumbs: 0, current: 0, authorLink: true, hardcoded: false, okay: missingOkay });

console.table(rows);
if (failed) {
  console.error(`\nPHASE 1 FAILED: ${failed} route(s) failed.`);
  process.exit(1);
}
console.log("\nPHASE 1 PASS: breadcrumbs, current location, author links and 404 are intact.");
