import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const here = fileURLToPath(new URL(".", import.meta.url));

// The two aliases in tsconfig, repeated here because vitest resolves modules itself.
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(here, "src"),
      "@trips": path.resolve(here, "trips"),
    },
  },
  test: {
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    environment: "node",
  },
});
