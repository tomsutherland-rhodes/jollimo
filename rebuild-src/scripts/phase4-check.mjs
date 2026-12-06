// Phase 4 collection regression check. Local preview only.
const BASE = process.env.BASE_URL || "http://127.0.0.1:4321";
const checks = [
  { path: "/poets/emily-dickinson/", minItems: 400, expectSearch: true, expectAlphabet: true, expectPager: true },
  { path: "/writers/mary-shelley/", minItems: 1, expectSearch: true, expectAlphabet: false, expectPager: false },
  { path: "/writers/oscar-wilde/", minItems: 1, expectSearch: true, expectAlphabet: false, expectPager: false },
];
let failed = 0;
const rows = [];
for (const check of checks) {
  const response = await fetch(BASE + check.path);
  const html = await response.text();
  const items = (html.match(/<li\s+data-title=/g) || []).length;
  const search = (html.match(/id="collection-search"/g) || []).length;
  const alphabet = (html.match(/class="alphabet"/g) || []).length;
  const pagerBlock = html.match(/<nav class="collection-pager"[\s\S]*?<\/nav>/)?.[0] || "";
  const pager = pagerBlock && !/\shidden(?:\s|>)/.test(pagerBlock) ? 1 : 0;
  const primary = (html.match(/class="collection-nav"/g) || []).length;
  const ok = response.ok && items >= check.minItems && Boolean(search) === check.expectSearch && Boolean(alphabet) === check.expectAlphabet && Boolean(pager) === check.expectPager && primary === 1;
  if (!ok) failed += 1;
  rows.push({ route: check.path, status: response.status, items, search, alphabet, pager, collectionNav: primary, ok });
}
console.table(rows);
if (failed) {
  console.error(`\nPHASE 4 FAILED: ${failed} collection(s).`);
  process.exit(1);
}
console.log("\nPHASE 4 PASS: search is present, large collections paginate and alphabetise, small collections do not.");
