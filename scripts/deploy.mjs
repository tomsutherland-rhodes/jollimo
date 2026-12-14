import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const ROOT = "C:/Users/south/Documents/40 Tooling/4 Websites/Jollimo/coming-soon";

execFileSync(process.execPath, ["scripts/audit-release.mjs"], { cwd: ROOT, stdio: "inherit" });

let hook = "";
for (const line of readFileSync(`${ROOT}/.env.local`, "utf8").split(/\r?\n/)) {
  if (line.startsWith("VERCEL_DEPLOY_HOOK=")) hook = line.slice("VERCEL_DEPLOY_HOOK=".length).trim().replace(/^"|"$/g, "");
}
if (!hook) throw new Error("VERCEL_DEPLOY_HOOK is missing");

const path = new URL(hook).pathname;
const response = await fetch(`https://vercel.com/api${path}`, { method: "POST" });
if (!response.ok) throw new Error(`deploy hook returned ${response.status}`);
console.log(`release audit passed; deploy hook returned ${response.status}`);
