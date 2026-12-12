import { defineConfig } from "astro/config";

const outDir = process.env.ASTRO_OUT_DIR;

export default defineConfig({
  ...(outDir ? { outDir } : {}),
  server: { port: 4321, host: true },
  preview: { port: 4321, host: true },
  devToolbar: { enabled: false },
});
