// render.html: a bare stage at 1:1 that the recorder drives from Node through window.__tallaoStage.
// Nothing here runs a clock: the recorder sets the time, waits for the paint, takes a screenshot.
import { mount, tick } from "svelte";
import { validateScene, type Problem, type Scene } from "../core/scene.ts";
import { actorTypes, type ActorComponent } from "../player/actors/index.ts";
import { loadStageFonts } from "../player/fonts.ts";
import { settled } from "../player/pending.ts";
import Stage from "../player/Stage.svelte";
import { createEncoder, type AudioInput } from "./encoder.ts";

type Encoder = Awaited<ReturnType<typeof createEncoder>>;

const props = $state<{
  scene: Scene;
  time: number;
  fit: boolean;
  base?: string;
  actors?: Record<string, ActorComponent>;
  params?: Record<string, unknown>;
}>({
  scene: null as unknown as Scene,
  time: 0,
  fit: false,
});
let mounted = false;
let encoder: Encoder | null = null;

const nextPaint = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

async function imagesReady() {
  await Promise.all([...document.images].map((img) => (img.complete ? null : img.decode().catch(() => null))));
}

const api = {
  /**
   * Loads a scene (already cut to its variant); returns its problems, empty when it is valid.
   * `base` is the URL relative image paths resolve against; `actorsUrl` a module whose default
   * export maps extra actor types to Svelte components; `params` the settings of a scene with controls.
   */
  async load(input: unknown, base?: string, actorsUrl?: string, params?: Record<string, unknown>, cssUrl?: string): Promise<Problem[]> {
    if (cssUrl && !document.querySelector(`link[data-stage-css]`)) {
      const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: cssUrl });
      link.dataset.stageCss = "";
      await new Promise((ok, no) => {
        link.onload = ok;
        link.onerror = () => no(new Error(`could not load ${cssUrl}`));
        document.head.append(link);
      });
    }
    let actors: Record<string, ActorComponent> | undefined;
    if (actorsUrl) {
      const mod = await import(/* @vite-ignore */ actorsUrl);
      actors = mod.default ?? mod.actors;
    }
    const checked = validateScene(input, actorTypes(actors));
    if (!checked.ok) return checked.problems;
    Object.assign(props, { scene: checked.scene, time: 0, base, actors, params: params ?? {} });
    if (!mounted) {
      mount(Stage, { target: document.getElementById("stage")!, props });
      mounted = true;
    }
    await tick();
    await loadStageFonts();
    await document.fonts.ready;
    await imagesReady();
    await settled(); // three.js, models: async actors finish before the first frame
    await tick();
    await nextPaint();
    return [];
  },

  async seek(t: number) {
    props.time = t;
    await tick();
    await imagesReady();
    await settled();
  },

  async startEncoder(width: number, height: number, fps: number, audio?: AudioInput) {
    encoder = await createEncoder(width, height, fps, audio);
    return encoder.info;
  },

  async addFrame(pngBase64: string, index: number) {
    // the browser's own base64 decoder (a data: URL) is far faster than atob and a byte loop
    const png = await (await fetch(`data:image/png;base64,${pngBase64}`)).blob();
    await encoder!.add(png, index);
  },

  /** Ends the video and hands it back as base64 (page.evaluate can only return JSON). */
  async finish(): Promise<string> {
    const buffer = await encoder!.finish();
    encoder = null;
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  },
};

declare global {
  interface Window {
    __tallaoStage?: typeof api;
  }
}

window.__tallaoStage = api;
