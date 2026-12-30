import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const git = (args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();

function assertReleaseTree() {
  const branch = git(["rev-parse", "--abbrev-ref", "HEAD"]);
  if (branch !== "shelf") throw new Error(`Production deploys must come from shelf, not ${branch}.`);
  const dirty = git(["status", "--porcelain", "--untracked-files=no"]);
  if (dirty) throw new Error(`Uncommitted tracked changes must be committed before deploying:\n${dirty}`);
  const head = git(["rev-parse", "HEAD"]);
  let remote;
  try {
    remote = git(["rev-parse", "--verify", "origin/shelf"]);
  } catch {
    throw new Error("Remote-tracking ref origin/shelf is missing. Push the branch before deploying.");
  }
  if (head !== remote) throw new Error(`HEAD ${head} has not been pushed to origin/shelf (${remote}). Push before deploying.`);
}

assertReleaseTree();
execFileSync(process.execPath, ["scripts/audit-release.mjs"], { cwd: ROOT, stdio: "inherit" });
execFileSync(process.execPath, ["scripts/build-reader.mjs", "--check"], { cwd: ROOT, stdio: "inherit" });

let hook = "";
for (const line of readFileSync(`${ROOT}/.env.local`, "utf8").split(/\r?\n/)) {
  if (line.startsWith("VERCEL_DEPLOY_HOOK=")) hook = line.slice("VERCEL_DEPLOY_HOOK=".length).trim().replace(/^"|"$/g, "");
}
if (!hook) throw new Error("VERCEL_DEPLOY_HOOK is missing");

const path = new URL(hook).pathname;
const response = await fetch(`https://vercel.com/api${path}`, { method: "POST" });
if (!response.ok) throw new Error(`deploy hook returned ${response.status}`);
console.log(`release audit passed; deploy hook returned ${response.status}`);

// A 201 from the hook only means the build was queued. Verify the production
// deployment is actually serving the commit that was audited and pushed.
const head = git(["rev-parse", "HEAD"]);
const base = (process.env.JOLLIMO_BASE || "https://jollimo.com").replace(/\/+$/, "");
const deadline = Date.now() + 6 * 60 * 1000;
let seen = "";
while (Date.now() < deadline) {
  try {
    const health = await fetch(`${base}/health`, { headers: { "cache-control": "no-cache" } });
    if (health.ok) {
      const data = await health.json();
      seen = String(data?.sha || "");
      if (seen && (seen === head || seen.startsWith(head))) {
        console.log(`deployed SHA verified: ${seen}`);
        process.exit(0);
      }
    }
  } catch {
    // Deployment may still be propagating; poll again.
  }
  await new Promise((resolve) => setTimeout(resolve, 5000));
}
throw new Error(`deploy hook accepted but production did not report ${head} (last seen: ${seen || "none"}).`);
