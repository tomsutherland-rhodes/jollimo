#!/usr/bin/env node
/* ==========================================================================
   NEW TRIP
   ==========================================================================
   node scripts/new-trip.mjs "Kyoto in Spring"
   npm run new-trip -- "Kyoto in Spring"

   Copies the template into trips/<slug>/, sets the slug and the name inside it,
   registers it in trips/index.ts, and then runs the pack checks.

   It deliberately does NOT touch: the dates, the people list, or the days. Those
   are the trip, and a scaffolder that guesses them is a scaffolder that writes
   something plausible and wrong. The name and the slug are mechanical; the rest
   is yours, and the script prints exactly what is left.

   Options:
     --slug=kyoto-in-spring   override the slug it derives from the name
     --no-check               skip running the pack checks afterwards
   ========================================================================== */

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..");
const TRIPS = path.join(ROOT, "trips");
const TEMPLATE = path.join(TRIPS, "_template", "trip.ts");
const REGISTRY = path.join(TRIPS, "index.ts");

/* ---------------------------------------------------------------- arguments */

const argv = process.argv.slice(2);
const flags = argv.filter((a) => a.startsWith("--"));
const words = argv.filter((a) => !a.startsWith("--"));
const name = words.join(" ").trim();

const slugFlag = flags.find((f) => f.startsWith("--slug="));
const explicitSlug = slugFlag ? slugFlag.slice("--slug=".length) : null;
const check = !flags.includes("--no-check");

if (!name) {
  fail('Give the trip a name:  npm run new-trip -- "Kyoto in Spring"');
}

/**
 * "Kyoto in Spring" -> "kyoto-in-spring". Accents are folded rather than dropped,
 * so "Belém" becomes "belem" and not "belm", and the result is always something
 * that can live in a url and a folder at once.
 */
function slugify(s) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

const slug = explicitSlug ? slugify(explicitSlug) : slugify(name);

if (!slug) {
  fail(`"${name}" does not contain anything that can be a slug. Use --slug=something.`);
}
if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
  fail(`"${slug}" is not usable in a url. Lower case letters, numbers and dashes only.`);
}

const dir = path.join(TRIPS, slug);
const packFile = path.join(dir, "trip.ts");

if (existsSync(dir)) fail(`trips/${slug}/ already exists. Nothing has been changed.`);

const registry = readFileSync(REGISTRY, "utf8");
if (registry.includes(`./${slug}/trip`)) {
  fail(`trips/index.ts already imports ./${slug}/trip. Nothing has been changed.`);
}
if (!existsSync(TEMPLATE)) fail(`The template is missing: ${TEMPLATE}`);

/* ------------------------------------------------------------ the pack file */

/** A single-quoted TypeScript string, escaped, on one line. */
function tsString(s) {
  return "'" + s.replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\r?\n/g, " ") + "'";
}

const identifier = slug.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());

let pack = readFileSync(TEMPLATE, "utf8");

if (!pack.includes("slug: 'my-trip'") || !pack.includes("name: 'My Trip'")) {
  fail(
    "The template no longer has the slug and name this script expects to replace. " +
      "Fix scripts/new-trip.mjs or the template — nothing has been changed.",
  );
}

pack = pack
  .replace("slug: 'my-trip'", `slug: ${tsString(slug)}`)
  .replace("name: 'My Trip'", `name: ${tsString(name)}`)
  // The template's own instructions are for somebody copying it by hand. This is
  // not that, and leaving them in reads like a job that was not finished.
  .replace(
    /   Copy this folder to trips\/<your-slug>\/ , rename the slug below, then import it in\r?\n   trips\/index\.ts\./,
    "   Created by `npm run new-trip`. The contract is checked by `npm test`; the\n   date, the people and the days below are the trip and are yours to write.",
  );

/* -------------------------------------------------------------- the registry */

const importLine = `import ${identifier} from "./${slug}/trip";`;

const importMatches = [...registry.matchAll(/^import .* from "\.\/[^"]+";$/gm)];
if (!importMatches.length) {
  fail("trips/index.ts has no imports this script recognises. Nothing has been changed.");
}
const lastImport = importMatches[importMatches.length - 1];
const withImport =
  registry.slice(0, lastImport.index + lastImport[0].length) +
  "\n" +
  importLine +
  registry.slice(lastImport.index + lastImport[0].length);

const packsRe = /export const PACKS: TripPack\[\] = \[([^\]]*)\];/;
const packsMatch = withImport.match(packsRe);
if (!packsMatch) {
  fail("Could not find `export const PACKS: TripPack[] = [...];` in trips/index.ts. Nothing has been changed.");
}
const inner = packsMatch[1].trim();
const withEntry = withImport.replace(
  packsRe,
  `export const PACKS: TripPack[] = [${inner ? `${inner}, ${identifier}` : identifier}];`,
);

/* ------------------------------------------------------------------- write it */

// Both edits are decided before either file is written, so a registry this script
// cannot read never leaves a half-made trip on disk.
mkdirSync(dir, { recursive: true });
writeFileSync(packFile, pack);
writeFileSync(REGISTRY, withEntry);

console.log(`\nCreated trips/${slug}/trip.ts`);
console.log(`Registered it in trips/index.ts as ${identifier}\n`);

/* ------------------------------------------------------------- what is left */

console.log("Now edit the pack — these are the trip, not boilerplate:");
console.log(`  1. people:   the emails that can see it. Left as you@example.com,`);
console.log("               NOBODY can open it, including you. This is the one that catches people.");
console.log("  2. year, startMonth, startDay:  the default is 1 January of a year that has passed.");
console.log("  3. days:     at least one, each with at least one item. The trip's length comes from this.");
console.log("  4. currency: if it is not euros, and friends/you: how many are travelling.");
console.log(`\n  ${path.relative(ROOT, packFile)}\n`);

/* -------------------------------------------------------------------- check */

if (check) {
  const entry = path.join(ROOT, "node_modules", "vitest", "vitest.mjs");
  if (!existsSync(entry)) {
    console.log("Could not find the test runner. Run `npm test` yourself to check the pack.\n");
  } else {
    console.log("Checking the pack against the contract...\n");
    // The runner's own entry point, run by node — not the node_modules/.bin shim, which is a shell
    // script, and a shell script at a path with a space in it is a command line that gets split.
    const run = spawnSync(process.execPath, [entry, "run", "tests/planner-pack.test.ts"], {
      cwd: ROOT,
      stdio: "inherit",
    });

    if (run.error) {
      // A runner that would not start is not a pack that failed, and saying so would send somebody
      // looking for a mistake in a file that has nothing wrong with it.
      console.log(`\nCould not start the test runner (${run.error.message}). Run \`npm test\` yourself.\n`);
    } else if (run.status !== 0) {
      // The folder is left in place on purpose: the failures name what is wrong, and deleting
      // somebody's file for them is worse than a red test.
      console.log("\nThe pack does not pass yet — the failures above say why.");
      console.log("It is fine to leave it here while you fill it in; /planner only shows what a pack names.");
      process.exit(run.status ?? 1);
    } else {
      console.log("\nPassed. Commit it and it is live after the deploy.");
    }
  }
}

/* -------------------------------------------------------------------- helpers */

function fail(message) {
  console.error(`\nnew-trip: ${message}\n`);
  // Nothing is written before every edit is known to be possible, so there is
  // nothing to clean up here — but say so, because the caller cannot know that.
  process.exit(1);
}
