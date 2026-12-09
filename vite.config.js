import { cp } from "node:fs/promises";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

// the scenes' own files (voice, images) next to the built playground, as in dev
const sceneFiles = {
  name: "scene-files",
  apply: "build",
  async closeBundle() {
    await cp("scenes", "dist/scenes", { recursive: true });
    await cp("llms.txt", "dist/llms.txt");
  },
};

// index.html is the playground; render.html is the bare page the recorder drives. Relative `base`,
// so the built site works under any path (GitHub Pages serves it at /tallao-stage/).
export default defineConfig({
  base: "./",
  plugins: [svelte(), sceneFiles],
  build: {
    rollupOptions: {
      input: { index: "index.html", playground: "playground.html", render: "render.html", element: "element.html" },
    },
  },
});
