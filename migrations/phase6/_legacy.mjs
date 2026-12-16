// Legacy identities retained as withdrawn catalogue works.
//
// Araby was removed as a standalone catalogue entry after its text was folded
// into Dubliners, but live annotations, definitions, reading progress, claims
// and verdicts still reference `araby::1::Araby`. The target keeps those
// referents via a withdrawn Work/Publication/Unit rather than silently
// dropping the rows. It is deliberately not part of the public shelf/catalogue
// view.

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deterministicUlid, sha256 } from "./_util.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const arabySource = JSON.parse(readFileSync(join(ROOT, "rebuild-src/src/data/araby-book.json"), "utf8"));
const arabyText = arabySource.units?.[0]?.text || "";
const arabyTextHash = arabySource.units?.[0]?.text_hash || sha256(arabyText);

const workId = deterministicUlid("legacy-work:araby");
const expressionId = deterministicUlid("legacy-expression:araby");
const publicationId = deterministicUlid("legacy-publication:araby");
const rightsId = deterministicUlid("legacy-rights:araby");
const assetId = deterministicUlid("legacy-asset:araby:1");
const unitId = deterministicUlid("legacy-unit:araby:1");
const contributionId = deterministicUlid("legacy-contribution:araby");
const eventId = deterministicUlid("legacy-publication-event:araby");

export const LEGACY_ARABY = {
  slug: "araby",
  title: arabySource.title || "Araby",
  authorId: "01M9WSC1BD7XNTP0S0XCGBMDAV", // James Joyce in the frozen phase 0 registry
  year: 1914,
  source: "rebuild-src/src/data/araby-book.json",
  workId,
  expressionId,
  publicationId,
  rightsId,
  assetId,
  unitId,
  contributionId,
  eventId,
  text: arabyText,
  textHash: arabyTextHash,
  bytes: Buffer.byteLength(arabyText, "utf8"),
  words: arabySource.units?.[0]?.words || Number.NaN,
  unit: {
    id: unitId,
    work_id: workId,
    publication_id: publicationId,
    ordinal: 1,
    title: arabySource.units?.[0]?.title || "Araby",
    words: arabySource.units?.[0]?.words || 0,
    text_hash: arabyTextHash,
    legacy_key: "araby::1",
    legacy_runtime_key: "araby::1::Araby",
    runtime_aliases: ["araby::Araby"],
    source: "legacy-withdrawn",
  },
  publication: {
    id: publicationId,
    work_id: workId,
    expression_id: expressionId,
    slug: "araby",
    title: arabySource.title || "Araby",
    year: 1914,
    status: "withdrawn",
  },
};

export const LEGACY_UNITS = [LEGACY_ARABY.unit];
export const LEGACY_PUBLICATIONS = [LEGACY_ARABY.publication];
