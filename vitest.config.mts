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
  // tsconfig keeps jsx as "preserve" because Next requires it, so the transform has to be told to
  // compile JSX itself. Vitest 5 transforms with oxc rather than esbuild, hence the option name.
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    environment: "node",
  },
});
