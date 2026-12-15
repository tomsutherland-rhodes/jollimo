// Jollimo ontology conformance gate — checks the live data against the
// FRBR-lite target in docs/ONTOLOGY-V2.md (invariants I1–I20 and §15 done-list).
//
// A check resolves to one of:
//   pass         the invariant already holds on live data
//   fail         the invariant is violated by live data
//   partial      partially held (counted), needs backfill
//   not-modelled the target entity does not exist yet (expected migration gap)
//   not-verified needs a runtime/DB probe this static scan cannot do
//
// Exit code is 1 when any `fail` exists, so CI can gate on it.

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { CATALOGUE } from "../lib/catalogue.mjs";
import { ATLAS_WORKS } from "../lib/atlas-data.mjs";
import { WORK_DATES, AUTHOR_META } from "../lib/catalogue-meta.mjs";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const ROOT = here("../");
const readJson = (p) => JSON.parse(readFileSync(here(p), "utf8"));

const books = readJson("../rebuild-src/src/data/books.json");
const search = readJson("../search-index.json");

const checks = [];
const add = (id, label, status, detail) => checks.push({ id, label, status, detail });

const publicBooks = books.filter((b) => (b.catalogue_status ?? "public") !== "archive_duplicate");
const withStatus = books.filter((b) => typeof b.catalogue_status === "string" && b.catalogue_status.length);
const withRights = books.filter((b) => typeof b.rights === "string" && b.rights.trim());
const withCollection = books.filter((b) => b.collection);
const withRegion = books.filter((b) => b.region);
const dated = new Set(Object.keys(WORK_DATES));

// ---- I1 / I2 / I3: Work → Expression → Publication → Unit ----
add("I1", "Every Work has ≥1 Expression", "not-modelled", "no Expression entity exists");
add("I2", "Every Expression has ≥1 Publication", "not-modelled", "no Expression/Publication split exists");
const booksWithoutUnits = books.filter((b) => !(b.units || []).length);
add("I3", "Every Publication has ≥1 Unit", booksWithoutUnits.length ? "fail" : "pass",
  booksWithoutUnits.length ? `${booksWithoutUnits.length} books have zero units` : `${books.length}/${books.length} books have ≥1 unit (book≈publication today)`);

// ---- I4: unit ordinal unique within publication ----
let ordinalDups = 0;
for (const b of books) {
  const idx = (b.units || []).map((u) => u.index);
  if (new Set(idx).size !== idx.length) ordinalDups++;
}
add("I4", "Unit ordinal unique within Publication", ordinalDups ? "fail" : "pass",
  ordinalDups ? `${ordinalDups} books have duplicate unit ordinals` : "0 books have duplicate unit ordinals");

// ---- I5: text hash + word count matching asset ----
add("I5", "Unit text hash + word count match Asset", "not-modelled", "no text_hash or Asset entity on units");

// ---- I6: public work → page, unit → page ----
const bookDirs = readdirSync(join(ROOT, "book")).filter((d) => !d.startsWith("."));
let pageGaps = 0;
let unitsWithPage = 0;
for (const b of publicBooks) {
  if (!bookDirs.includes(b.slug)) { pageGaps++; continue; }
  const base = join(ROOT, "book", b.slug);
  if (!existsSync(base)) { pageGaps++; continue; }
  for (const u of b.units || []) {
    if (existsSync(join(base, String(u.index), "index.html"))) unitsWithPage++;
  }
}
const publicUnits = publicBooks.reduce((n, b) => n + (b.units || []).length, 0);
add("I6", "Public work → page, unit → page",
  pageGaps === 0 && unitsWithPage === publicUnits ? "pass" : (pageGaps ? "fail" : "partial"),
  `${unitsWithPage}/${publicUnits} public units have a page; ${pageGaps} public books missing a page directory`);

// ---- I7: rights statement ----
add("I7", "Every public Work has a RightsStatement",
  withRights.length >= publicBooks.length ? "pass" : "fail",
  `${withRights.length}/${books.length} books carry rights; ${books.length - withRights.length} unlabelled (and rights is free text, not a RightsStatement row)`);

// ---- I8: date status ----
const undated = publicBooks.filter((b) => !dated.has(b.slug));
add("I8", "Every public Work has a known date status",
  undated.length === 0 ? "pass" : "partial",
  `${dated.size}/${publicBooks.length} public works have a first-publication event (WORK_DATES); ${undated.length} lack one (explicit unknown is the fallback)`);

// ---- I9 / I10: agents ----
add("I9", "Every author is an Agent with a Contribution", "not-modelled", "no Agent/Contribution table; AUTHOR_META has " + Object.keys(AUTHOR_META).length + " rows");
add("I10", "Author set derived from Contributions, not a string", "fail", "books/catalogue still store `author` as a free string");

// ---- I11 / I12 / I13 / I14 ----
add("I11", "Annotation selector resolves to Publication/Unit", "not-modelled", "notes are word-offset only; no quote/prefix/suffix/text_hash selector");
add("I12", "Assignment references existing Publication/Unit", "not-modelled", "no Assignment entity");
add("I13", "Claim references assignment/pub/unit + element", "not-modelled", "claims are note tags, no lifecycle row");
add("I14", "Challenge→Claim and Verdict→Claim", "not-modelled", "no Challenge/Verdict rows");

// ---- I15 ----
add("I15", "No hard delete of an annotated Publication", "not-verified", "runtime rule; needs a DB soft-delete probe");

// ---- I16: search = active public units ----
const searchHrefs = search.filter((r) => r && r.href && r.href.startsWith("/book/"));
add("I16", "Search contains exactly the active public Units",
  searchHrefs.length === publicUnits ? "pass" : "fail",
  `search has ${searchHrefs.length} book entries; active public units = ${publicUnits}`);

// ---- I17: atlas = public works ----
add("I17", "Atlas contains exactly the public Works",
  ATLAS_WORKS.length === CATALOGUE.length ? "pass" : "fail",
  `atlas has ${ATLAS_WORKS.length} works; catalogue has ${CATALOGUE.length}`);

// ---- I18: no slug reuse ----
const slugs = books.map((b) => b.slug);
const dupSlugs = slugs.filter((s, i) => slugs.indexOf(s) !== i);
add("I18", "No slug reused across entity types", dupSlugs.length ? "fail" : "pass",
  dupSlugs.length ? `duplicate slugs: ${[...new Set(dupSlugs)].join(", ")}` : "0 duplicate slugs in book store");

// ---- I19: no mutable title in unit key ----
add("I19", "No unit key contains a mutable title", "fail",
  "unitKeysForBook emits `${slug}::${index}::${title}` (lib/reading-state.mjs)");

// ---- I20: ap-* / archive explicit ----
const archive = books.filter((b) => b.catalogue_status === "archive_duplicate" || b.catalogue_status === "archive");
const unlabelled = books.filter((b) => typeof b.catalogue_status !== "string" || !b.catalogue_status.length);
add("I20", "Store-only/archive records have explicit status", unlabelled.length ? "fail" : "pass",
  `${withStatus.length}/${books.length} books have explicit catalogue_status; ${archive.length} archive, ${unlabelled.length} unlabelled (implicitly public)`);

// ---- summary + report ----
const byStatus = (s) => checks.filter((c) => c.status === s);
const counts = { pass: byStatus("pass").length, fail: byStatus("fail").length, partial: byStatus("partial").length, "not-modelled": byStatus("not-modelled").length, "not-verified": byStatus("not-verified").length };

const mark = { pass: "✓", fail: "✗", partial: "◐", "not-modelled": "–", "not-verified": "?" };
const out = [];
out.push("Jollimo ontology conformance — docs/ONTOLOGY-V2.md (I1–I20)");
out.push("");
for (const c of checks) out.push(`${mark[c.status]} ${c.id.padEnd(3)} ${c.label.padEnd(46)} ${c.status.padEnd(13)} ${c.detail}`);
out.push("");
out.push(`summary: ${counts.pass} pass · ${counts.fail} fail · ${counts.partial} partial · ${counts["not-modelled"]} not-modelled · ${counts["not-verified"]} not-verified`);
out.push(`data: ${books.length} books · ${publicUnits} public units · ${CATALOGUE.length} catalogue works · ${search.length} search rows`);
out.push("");
out.push("fail = violates the target today; not-modelled = expected gap needing a new entity; partial = backfill in progress.");

console.log(out.join("\n"));

const reportPath = join(ROOT, "reports", `ontology-check-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
try { require("node:fs").mkdirSync(join(ROOT, "reports"), { recursive: true }); } catch {}
try { require("node:fs").writeFileSync(reportPath, JSON.stringify({ generatedAt: new Date().toISOString(), counts, checks }, null, 2)); } catch {}

process.exitCode = counts.fail > 0 ? 1 : 0;
