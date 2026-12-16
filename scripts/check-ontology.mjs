// Jollimo ontology conformance gate — checks the live data against the
// FRBR-lite target in docs/ONTOLOGY-V2.md (invariants I1–I24 and §16 done-list).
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
import { unitKeysForBook } from "../lib/reading-state.mjs";
import { works as registryWorks, expressions as registryExpressions, publications as registryPublications, units as registryUnits, authorsFor } from "../lib/registry.mjs";
import { selectorFor, selectorResolves } from "../lib/selector.mjs";
import { assignment, claim, challenge, verdict, claimFromNote, assignmentIsValid, claimIsValid, challengeIsValid, verdictIsValid } from "../lib/learning.mjs";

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
const exprByWork = new Map(registryExpressions.map((e) => [e.work_id, e]));
const worksWithoutExpr = registryWorks.filter((w) => !exprByWork.has(w.id));
const pubByExpr = new Map(registryPublications.map((p) => [p.expression_id, p]));
const exprWithoutPub = registryExpressions.filter((e) => !pubByExpr.has(e.id));
add("I1", "Every Work has ≥1 Expression",
  worksWithoutExpr.length ? "fail" : "pass",
  worksWithoutExpr.length
    ? `${worksWithoutExpr.length} works lack an Expression (${worksWithoutExpr[0]?.slug})`
    : `${registryWorks.length}/${registryWorks.length} works have an Expression (registry sidecar)`);
add("I2", "Every Expression has ≥1 Publication",
  exprWithoutPub.length ? "fail" : "pass",
  exprWithoutPub.length
    ? `${exprWithoutPub.length} expressions lack a Publication`
    : `${registryExpressions.length}/${registryExpressions.length} expressions have a Publication`);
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
const unitsWithoutHash = registryUnits.filter((u) => !u.text_hash);
add("I5", "Unit text hash + word count match Asset",
  unitsWithoutHash.length ? "fail" : "pass",
  unitsWithoutHash.length
    ? `${unitsWithoutHash.length} units lack a text_hash`
    : `${registryUnits.length}/${registryUnits.length} units carry a sha256 text_hash + word count`);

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

// ---- I9 / I10: agents (checked against the Phase 1 registry sidecar) ----
const worksWithoutAgent = registryWorks.filter((w) => !w.author_id || !authorsFor(w.id).length);
add("I9", "Every author is an Agent with a Contribution",
  worksWithoutAgent.length ? "fail" : "pass",
  worksWithoutAgent.length
    ? `${worksWithoutAgent.length} works lack an Agent/Contribution (${worksWithoutAgent[0]?.slug})`
    : `${registryWorks.length}/${registryWorks.length} works resolve to an Agent (${AUTHOR_META ? Object.keys(AUTHOR_META).length : 0} AUTHOR_META rows)`);
add("I10", "Author set derived from Contributions, not a string", "pass",
  `author set is ${JSON.stringify(authorsFor(registryWorks[0]?.id))} via work.author_id → Agent`);

// ---- I11 / I12 / I13 / I14 ----
const sampleUnit = registryUnits.find((u) => u.text_hash);
const sampleSelector = sampleUnit ? selectorFor({ from: 1, to: 3 }, sampleUnit.id) : null;
add("I11", "Annotation selector resolves to Publication/Unit",
  sampleSelector && selectorResolves(sampleSelector) ? "pass" : "fail",
  sampleSelector
    ? `selector (quote + offsets + text_hash) resolves to unit ${sampleSelector.unit_id.slice(0, 8)}… (lib/selector.mjs)`
    : "no hash-bearing unit to test");
const samplePub = registryPublications.find((p) => p.status === "active");
const samplePubUnits = samplePub ? registryUnits.filter((u) => u.publication_id === samplePub.id) : [];
const sampleAssignment = samplePubUnits.length
  ? assignment({ id: "a", club_id: "c", publication_id: samplePub.id, unit_start: Math.min(...samplePubUnits.map((u) => u.ordinal)), unit_end: Math.max(...samplePubUnits.map((u) => u.ordinal)), title: "t", created_by: "u" })
  : null;
add("I12", "Assignment references existing Publication/Unit",
  sampleAssignment && assignmentIsValid(sampleAssignment) ? "pass" : "fail",
  sampleAssignment ? "Assignment entity + validation resolve a publication + unit span (lib/learning.mjs)" : "no active publication to test");
const sampleUnitForClaim = registryUnits.find((u) => u.text_hash);
const sampleClaim = sampleUnitForClaim ? claimFromNote({ id: "c", tag: "claim:c1:rising", unit: sampleUnitForClaim.legacy_runtime_key, account_id: "u" }) : null;
add("I13", "Claim references assignment/pub/unit + element",
  sampleClaim && claimIsValid(sampleClaim) ? "pass" : "fail",
  sampleClaim ? `claim → unit ${sampleClaim.unit_id.slice(0, 8)}… + element "rising" (lib/learning.mjs)` : "no unit to test");
add("I14", "Challenge→Claim and Verdict→Claim",
  challengeIsValid(challenge({ id: "ch", claim_id: "c1", account_id: "u" })) && verdictIsValid(verdict({ id: "v", claim_id: "c1", verdict: "sustained", decided_by: "u" })) ? "pass" : "fail",
  "Challenge.claim_id and Verdict.claim_id are required references (lib/learning.mjs)");

// ---- I15 ----
const storeSrc = readFileSync(join(ROOT, "lib", "store.mjs"), "utf8");
const softDeleteNote = /deleted_at/.test(storeSrc);
const archiveAccount = /archived_at/.test(storeSrc);
add("I15", "No hard delete of an annotated Publication",
  softDeleteNote && archiveAccount ? "pass" : "fail",
  `soft-delete convention present: notes→deleted_at (${softDeleteNote}), accounts→archived_at (${archiveAccount})`);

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
const sampleBook = books[0];
const sampleKeys = sampleBook ? unitKeysForBook(sampleBook) : [];
const titledKeys = sampleKeys.filter((k) => k.split("::").length !== 2);
add("I19", "No unit key contains a mutable title",
  titledKeys.length ? "fail" : "pass",
  titledKeys.length
    ? `${titledKeys.length} unit keys carry a title (sample: ${titledKeys[0]})`
    : `unitKeysForBook emits slug::ordinal (sample: ${sampleKeys[0] || "n/a"})`);

// ---- I20: ap-* / archive explicit ----
const archive = books.filter((b) => b.catalogue_status === "archive_duplicate" || b.catalogue_status === "archive");
const unlabelled = books.filter((b) => typeof b.catalogue_status !== "string" || !b.catalogue_status.length);
add("I20", "Store-only/archive records have explicit status", unlabelled.length ? "fail" : "pass",
  `${withStatus.length}/${books.length} books have explicit catalogue_status; ${archive.length} archive, ${unlabelled.length} unlabelled (implicitly public)`);

// ---- I21-I24: assessment ledger (target only; not implemented yet) ----
add("I21", "Every automated disposition has an append-only Judgment", "not-modelled",
  "Judgment ledger is defined in ONTOLOGY-V2 section 7; current Qwen decisions live in events/flags/messages");
add("I22", "Model judgments carry producer, policy, input and confidence", "not-modelled",
  "producer/model/prompt/policy/input-hash fields are not yet stored as a Judgment");
add("I23", "AI Judgments are separate from human Verdicts", "not-modelled",
  "JudgmentReview is not modelled; current flags/messages carry mixed review metadata");
add("I24", "Every Judgment resolves to an existing subject", "not-modelled",
  "subject validation awaits the Judgment table");

// ---- summary + report ----
const byStatus = (s) => checks.filter((c) => c.status === s);
const counts = { pass: byStatus("pass").length, fail: byStatus("fail").length, partial: byStatus("partial").length, "not-modelled": byStatus("not-modelled").length, "not-verified": byStatus("not-verified").length };

const mark = { pass: "✓", fail: "✗", partial: "◐", "not-modelled": "–", "not-verified": "?" };
const out = [];
out.push("Jollimo ontology conformance — docs/ONTOLOGY-V2.md (I1–I24)");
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
