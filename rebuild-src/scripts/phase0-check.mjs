// Phase 0 navigation regression check. Run against the local preview only.
const BASE = process.env.BASE_URL || "http://127.0.0.1:4321";
const routes = ["/", "/book/pride-and-prejudice/", "/book/pride-and-prejudice/1", "/poets/emily-dickinson/", "/writers/mary-shelley/"];
const failures = [];
const rows = [];

for (const route of routes) {
  const response = await fetch(BASE + route);
  const html = await response.text();
  const masthead = html.match(/<header class="masthead">([\s\S]*?)<\/header>/)?.[1] || "";
  const bad = masthead.includes("/book/frankenstein/");
  const navLinks = [...masthead.matchAll(/<a [^>]*href="([^"]+)"/g)].map((match) => match[1]);
  rows.push({ route, status: response.status, navLinks: navLinks.join(", "), hardcodedFrankenstein: bad });
  if (!response.ok) failures.push(`${route} returned ${response.status}`);
  if (bad) failures.push(`${route} masthead still hardcodes Frankenstein`);
}

const missing = await fetch(BASE + "/book/does-not-exist/");
rows.push({ route: "/book/does-not-exist/", status: missing.status, navLinks: "—", hardcodedFrankenstein: false });
if (missing.status !== 404) failures.push(`unknown route returned ${missing.status}, expected 404`);

console.table(rows);
if (failures.length) {
  console.error("\nPHASE 0 FAILED");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log("\nPHASE 0 PASS: no global hardcoded book link; expected routes and 404 are intact.");
