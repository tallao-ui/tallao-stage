// <tallao-stage>: the player as a custom element, for pages that are not Svelte (Astro, the
// Kitsuden docs, Inti, plain HTML). One script, styles and fonts included.
//
//   <tallao-stage src="/scenes/rls.json"></tallao-stage>
//   <tallao-stage variant="portrait" autoplay loop start="3.5" controls="false"></tallao-stage>
//   <tallao-stage><script type="application/json">{ ...scene... }</script></tallao-stage>
//   <tallao-stage src="/scenes/cache.json" params='{"traffic": 800, "cache": true}'></tallao-stage>
//   <tallao-stage src="/scenes/cache.json" progress-key="learn/cache" quiz="false"></tallao-stage>
//   <tallao-stage src="/scenes/rls.json" shadow deeplink><img src="/scenes/rls.png" alt="…"></tallao-stage>
//
// Children are shown until the scene loads, so an <img> inside is the poster for readers without
// JavaScript and for link previews. `shadow` draws the player inside a shadow root, out of reach of
// the page's CSS. `deeplink` reads #t=42 / #chapter=2 from the address.
//
// src is fetched with the page's own credentials rules (same-origin cookies only); relative image
// paths in the scene resolve against the scene's URL. A scene that does not validate shows its
// first problem instead of a broken stage.
import { mount, tick, unmount } from "svelte";
import { applyVariant, validateScene, type Scene } from "./core/scene.ts";
import { actorTypes } from "./player/actors/index.ts";
import { loadStageFonts } from "./player/fonts.ts";
import { settled } from "./player/pending.ts";
import Player from "./player/Player.svelte";
import { bindHyperFrames } from "./adapters/hyperframes.ts";

const MAX_BYTES = 2_000_000;

type PlayerApi = { play(): void; pause(): void; seek(t: number): void };

class TallaoStageElement extends HTMLElement {
  static observedAttributes = ["src", "variant", "params", "time"];
  #app: (ReturnType<typeof mount> & PlayerApi) | null = null;
  #token = 0;
  #scene: unknown = undefined;
  #loaded: Scene | null = null;
  #ready!: Promise<void>;
  #settle!: { ok: () => void; no: (e: Error) => void };
  #done = false;
  #unbind: (() => void) | null = null;

  constructor() {
    super();
    this.#reset();
  }

  #reset() {
    this.#done = false;
    this.#ready = new Promise<void>((ok, no) => {
      this.#settle = {
        ok: () => ((this.#done = true), ok()),
        no: (e) => ((this.#done = true), no(e)),
      };
    });
    this.#ready.catch(() => {}); // nobody has to listen; the error is also shown in place
  }

  /**
   * Resolves once the scene is drawn with its fonts, images and async actors (three.js) ready;
   * rejects when the scene cannot load. Video tools wait on it before the first frame.
   */
  get ready(): Promise<void> {
    return this.#ready;
  }

  /** The scene's length in seconds, once loaded. */
  get duration(): number {
    return this.#loaded?.duration ?? 0;
  }

  /** The scene as an object instead of `src` (what the Remotion wrapper passes). */
  get scene(): unknown {
    return this.#scene;
  }
  set scene(value: unknown) {
    this.#scene = value;
    if (this.isConnected) void this.#load();
  }

  /**
   * Shows second `t`, paused, and resolves when that frame is final. Frame-by-frame tools (Remotion,
   * HyperFrames, your own) drive the element with this.
   */
  async seek(t: number): Promise<void> {
    await this.#ready;
    const app = this.#app;
    if (!app || !Number.isFinite(t)) return;
    app.pause();
    app.seek(t);
    await tick();
    await settled();
  }

  connectedCallback() {
    void this.#load();
    if (this.hasAttribute("hyperframes")) this.#unbind = bindHyperFrames(this);
  }

  disconnectedCallback() {
    this.#teardown();
    this.#unbind?.();
    this.#unbind = null;
  }

  attributeChangedCallback(name: string, before: string | null, after: string | null) {
    if (before === after || !this.isConnected || !this.#app) return;
    // `time` is a controlled position (seconds): move there instead of reloading
    if (name === "time") void this.seek(Number(after));
    else void this.#load();
  }

  #teardown() {
    if (this.#app) unmount(this.#app);
    this.#app = null;
  }

  #flag(name: string, fallback: boolean) {
    const v = this.getAttribute(name);
    return v === null ? fallback : v !== "false";
  }

  // start values for a scene with controls; anything but a JSON object is ignored
  #params(): Record<string, unknown> {
    try {
      const v: unknown = JSON.parse(this.getAttribute("params") ?? "{}");
      return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }

  async #load() {
    const token = ++this.#token;
    // a new load is a new `ready`, unless the last one is still pending (callers keep waiting on it)
    if (this.#done) this.#reset();
    this.#loaded = null;
    // created by script (React, Remotion) with the scene still to come: wait for it quietly
    if (this.#scene === undefined && !this.hasAttribute("src") && !this.querySelector(':scope > script[type="application/json"]')) return;
    let base = document.baseURI;
    let scene: Scene;
    try {
      const inline = this.querySelector<HTMLScriptElement>(':scope > script[type="application/json"]');
      let data: unknown;
      if (this.#scene !== undefined) data = this.#scene;
      else if (inline) data = JSON.parse(inline.textContent ?? "");
      else {
        const src = this.getAttribute("src");
        if (!src) throw new Error("set src or put the scene in a <script type=\"application/json\">");
        const url = new URL(src, document.baseURI);
        if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("src must be an http(s) URL");
        const res = await fetch(url, { credentials: "same-origin" });
        if (!res.ok) throw new Error(`could not load ${url.pathname} (${res.status})`);
        // refuse a declared oversize body before reading it; the length check below covers the rest
        if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) throw new Error("scene is larger than 2 MB");
        const text = await res.text();
        if (text.length > MAX_BYTES) throw new Error("scene is larger than 2 MB");
        data = JSON.parse(text);
        // after a redirect, images resolve against where the scene really came from
        base = res.url || url.href;
      }
      const checked = validateScene(data, actorTypes());
      if (!checked.ok) {
        const p = checked.problems[0]!;
        throw new Error(`${p.path || "scene"}: ${p.message}`);
      }
      const variant = this.getAttribute("variant");
      scene = variant ? applyVariant(checked.scene, variant) : checked.scene;
    } catch (e) {
      if (token !== this.#token) return;
      this.#teardown();
      const note = document.createElement("p");
      note.setAttribute("role", "alert");
      note.style.cssText = "margin:0;padding:12px;border:1px dashed currentColor;border-radius:8px;font:14px/1.4 system-ui;opacity:.8";
      note.textContent = `tallao-stage: ${(e as Error).message}`;
      // with a shadow root the light children are no longer drawn: the note goes inside it
      (this.shadowRoot ?? this).replaceChildren(note);
      this.#settle.no(e as Error);
      return;
    }
    if (token !== this.#token) return;

    this.#teardown();
    const host = document.createElement("div");
    if (this.hasAttribute("shadow")) {
      // the components inject their styles into the root they are mounted in, so they come along
      const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
      root.replaceChildren(host);
      this.replaceChildren();
    } else this.replaceChildren(host);
    const start = Number(this.getAttribute("time") ?? this.getAttribute("start") ?? 0);
    this.#app = mount(Player, {
      target: host,
      props: {
        scene,
        base,
        autoplay: this.#flag("autoplay", false),
        loop: this.#flag("loop", false),
        controls: this.#flag("controls", true),
        transcript: this.#flag("transcript", true),
        time: Number.isFinite(start) ? Math.min(Math.max(start, 0), scene.duration) : 0,
        label: this.getAttribute("label") ?? undefined,
        params: this.#params(),
        quiz: this.#flag("quiz", true),
        progressKey: this.getAttribute("progress-key") ?? undefined,
        deeplink: this.hasAttribute("deeplink"),
      },
    }) as ReturnType<typeof mount> & PlayerApi;
    this.#loaded = scene;
    await tick();
    await loadStageFonts();
    await document.fonts.ready;
    await settled();
    if (token === this.#token) this.#settle.ok();
  }
}

if (!customElements.get("tallao-stage")) customElements.define("tallao-stage", TallaoStageElement);

export { TallaoStageElement };
