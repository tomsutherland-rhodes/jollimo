import { rmSync } from "node:fs";

// Wipes the local file store. Only for running on your own machine.
//
// This cannot touch Supabase. If the data layer is pointed at a database, anything that
// was seeded there is still there, and there is no unseed. Say so rather than implying
// the machine is clean.

rmSync(".data", { recursive: true, force: true });

if (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  console.error(
    [
      "Removed .data, but the data layer is pointed at Supabase:",
      "",
      `  ${url}`,
      "",
      "Nothing was deleted there. If you seeded that database, those example events",
      "are still in it and still visible to anyone using the site. Delete them there.",
      "",
    ].join("\n"),
  );
  process.exit(1);
}

console.log("Local data wiped. Run npm run seed to put the example events back.");