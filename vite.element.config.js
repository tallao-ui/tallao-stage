import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

// dist/element/tallao-stage.js: <tallao-stage> in one ES module, with its CSS injected by the
// components and the two fonts inlined, so a page needs nothing else.
export default defineConfig({
  plugins: [svelte({ compilerOptions: { css: "injected" } })],
  build: {
    outDir: "dist/element",
    emptyOutDir: true,
    assetsInlineLimit: 200_000,
    lib: {
      entry: "src/element.svelte.ts",
      formats: ["es"],
      fileName: () => "tallao-stage.js",
    },
  },
});
