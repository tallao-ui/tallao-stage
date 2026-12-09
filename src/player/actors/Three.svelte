<!-- A 3D view drawn with three.js, which loads only when a scene uses this actor. Like every actor it
     is a function of its props: steps move the camera and the explode amount, nothing runs on its own.

     x y w h opacity       its box on the stage (default: the whole stage)
     yaw pitch distance    the camera orbiting `target` ([x, y, z], default the middle), in degrees
     fov                   field of view in degrees (default 35)
     layers                texts: a stack of labelled slabs, bottom first (an architecture, a pipeline)
     explode               0..1: how far apart the slabs (or a model's parts) move
     highlight             index of the slab to light (from 0; -1 none); tone colours it
     dots dotSpread        a field of points (up to 200 000) laid out from a fixed seed: a crowd, data
     grid                  a floor grid
     src                   a glTF/GLB model inside the scene's folder (or https); its top-level parts
                           move apart with `explode`
     wireframe             draw the model and slabs as lines -->
<script lang="ts">
  import { onMount, untrack } from "svelte";
  import type { Props } from "../../core/scene.ts";
  import { hold } from "../pending.ts";
  import { clamp01, flag, lines, num, safeSrc, str, tone } from "./read.ts";

  let { p, size, base }: { p: Props; size: { w: number; h: number }; base?: string } = $props();

  const w = $derived(Math.round(num(p, "w", size.w)));
  const h = $derived(Math.round(num(p, "h", size.h)));
  let host: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let labels = $state<{ text: string; x: number; y: number; lit: boolean }[]>([]);

  type T = typeof import("three");
  let three: T | null = $state.raw(null);
  let world: {
    renderer: import("three").WebGLRenderer;
    scene: import("three").Scene;
    camera: import("three").PerspectiveCamera;
    slabs: { group: import("three").Group; fill: import("three").MeshLambertMaterial; edge: import("three").LineBasicMaterial }[];
    layerKey: string;
    dots: import("three").Points | null;
    dotKey: string;
    grid: import("three").GridHelper | null;
    model: import("three").Object3D | null;
    modelSrc: string;
    parts: { o: import("three").Object3D; home: import("three").Vector3; out: import("three").Vector3 }[];
  } | null = null;

  /** A theme colour as three.js reads it: resolve var() and named tones through the stage's CSS. */
  function colour(value: string, fallback: string): string {
    const probe = document.createElement("span");
    probe.style.color = tone(value, fallback);
    host.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c || "#ffffff";
  }

  onMount(() => {
    let gone = false;
    void hold(
      import("three").then((mod) => {
        if (gone) return;
        three = mod;
      }),
    );
    return () => {
      gone = true;
      world?.renderer.dispose();
      world = null;
    };
  });

  function build(T: T) {
    // preserveDrawingBuffer: the recorder screenshots after the frame is drawn
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    const scene = new T.Scene();
    scene.add(new T.HemisphereLight(0xffffff, 0x404040, 1.6));
    const sun = new T.DirectionalLight(0xffffff, 1.4);
    sun.position.set(4, 10, 6);
    scene.add(sun);
    const camera = new T.PerspectiveCamera(35, 1, 0.1, 500);
    return { renderer, scene, camera, slabs: [], layerKey: "", dots: null, dotKey: "", grid: null, model: null, modelSrc: "", parts: [] };
  }

  /** Same layout from the same count every time: a small seeded generator, no Math.random. */
  function seeded(n: number) {
    let s = 0x2f6b7a1d;
    return () => {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return ((s >>> 0) % 1_000_000) / 1_000_000 + n * 0;
    };
  }

  function syncLayers(T: T, texts: string[]) {
    const key = texts.join("\u0000");
    if (!world || key === world.layerKey) return;
    for (const s of world.slabs) world.scene.remove(s.group);
    world.slabs = texts.map(() => {
      const group = new T.Group();
      const geo = new T.BoxGeometry(6, 0.22, 4);
      const fill = new T.MeshLambertMaterial({ transparent: true, opacity: 0.9 });
      const edge = new T.LineBasicMaterial({ transparent: true });
      group.add(new T.Mesh(geo, fill), new T.LineSegments(new T.EdgesGeometry(geo), edge));
      world!.scene.add(group);
      return { group, fill, edge };
    });
    world.layerKey = key;
  }

  function syncDots(T: T, count: number, spread: number) {
    const key = `${count}:${spread}`;
    if (!world || key === world.dotKey) return;
    if (world.dots) world.scene.remove(world.dots);
    world.dots = null;
    world.dotKey = key;
    if (count <= 0) return;
    const rand = seeded(count);
    const xyz = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      // a gently rolling field: clustered toward the middle, like settlements on a map
      const r = spread * Math.sqrt(rand()) * (0.35 + 0.65 * rand());
      const a = rand() * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      xyz.set([x, 0.15 * Math.sin(x * 0.6) * Math.cos(z * 0.5), z], i * 3);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.BufferAttribute(xyz, 3));
    world.dots = new T.Points(geo, new T.PointsMaterial({ size: 2, sizeAttenuation: false, transparent: true }));
    world.scene.add(world.dots);
  }

  function syncModel(T: T, src: string) {
    if (!world || src === world.modelSrc) return;
    if (world.model) world.scene.remove(world.model);
    world.model = null;
    world.parts = [];
    world.modelSrc = src;
    if (!src) return;
    const url = safeSrc(src, base);
    if (!url) return;
    void hold(
      import("three/addons/loaders/GLTFLoader.js").then(
        ({ GLTFLoader }) =>
          new Promise<void>((done) =>
            new GLTFLoader().load(
              url,
              (gltf) => {
                if (!world || world.modelSrc !== src) return done();
                const root = gltf.scene;
                // centre it, and let each top-level part move out along its direction from the centre
                const box = new T.Box3().setFromObject(root);
                const centre = box.getCenter(new T.Vector3());
                const radius = box.getSize(new T.Vector3()).length() / 2 || 1;
                root.position.sub(centre);
                world.parts = root.children.map((o) => {
                  const mid = new T.Box3().setFromObject(o).getCenter(new T.Vector3()).sub(centre);
                  const out = mid.lengthSq() > 1e-9 ? mid.normalize() : new T.Vector3(0, 1, 0);
                  return { o, home: o.position.clone(), out: out.multiplyScalar(radius * 0.8) };
                });
                world.model = root;
                world.scene.add(root);
                draw();
                done();
              },
              undefined,
              () => done(), // a model that fails to load leaves the rest of the scene as it is
            ),
          ),
      ),
    );
  }

  function draw() {
    const T = three;
    if (!T || !canvas) return;
    world ??= build(T);
    const { renderer, scene, camera } = world;
    renderer.setSize(w, h, false);

    const texts = lines(p, "layers").slice(0, 12);
    syncLayers(T, texts);
    syncDots(T, Math.min(200_000, Math.max(0, Math.round(num(p, "dots", 0)))), Math.max(0.1, num(p, "dotSpread", 8)));
    syncModel(T, str(p, "src"));
    const wire = flag(p, "wireframe");

    if (flag(p, "grid") !== !!world.grid) {
      if (world.grid) scene.remove(world.grid);
      world.grid = null;
      if (flag(p, "grid")) {
        world.grid = new T.GridHelper(24, 24, colour("line", "var(--ts-line)"), colour("line", "var(--ts-line)"));
        world.grid.position.y = -0.6;
        scene.add(world.grid);
      }
    }

    const explode = clamp01(num(p, "explode", 0));
    const lit = Math.round(num(p, "highlight", -1));
    const accent = colour(str(p, "tone"), "var(--ts-accent)");
    const surface = colour("", "var(--ts-surface)");
    const line = colour("dim", "var(--ts-dim)");
    const gap = 0.3 + explode * 1.6;
    const mid = ((texts.length - 1) * gap) / 2;
    world.slabs.forEach((s, i) => {
      s.group.position.set(0, i * gap - mid, 0);
      const on = i === lit;
      s.fill.color.set(on ? accent : surface);
      s.fill.opacity = wire ? 0 : on ? 0.95 : 0.85;
      s.edge.color.set(on ? accent : line);
      s.edge.opacity = on ? 1 : 0.55;
    });
    if (world.dots) (world.dots.material as import("three").PointsMaterial).color.set(colour(str(p, "dotTone"), "var(--ts-dim)"));
    for (const part of world.parts) part.o.position.copy(part.home).addScaledVector(part.out, explode);
    world.model?.traverse((o) => {
      const m = (o as import("three").Mesh).material as import("three").MeshStandardMaterial | undefined;
      if (m && "wireframe" in m) m.wireframe = wire;
    });

    // the camera: yaw around the vertical axis, pitch above the horizon, at `distance` from target
    const t = p.target;
    const target = Array.isArray(t) && t.length === 3 && t.every((v) => typeof v === "number") ? new T.Vector3(...(t as number[])) : new T.Vector3();
    const yaw = (num(p, "yaw", 30) * Math.PI) / 180;
    const pitch = (Math.max(-89, Math.min(89, num(p, "pitch", 25))) * Math.PI) / 180;
    const dist = Math.max(0.5, num(p, "distance", 14));
    camera.fov = Math.max(5, Math.min(120, num(p, "fov", 35)));
    camera.aspect = w / Math.max(1, h);
    camera.position.set(target.x + dist * Math.cos(pitch) * Math.sin(yaw), target.y + dist * Math.sin(pitch), target.z + dist * Math.cos(pitch) * Math.cos(yaw));
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);

    // labels as page text (sharp, in the stage's font), placed at each slab's right edge
    labels = world.slabs.map((s, i) => {
      const v = new T.Vector3(3.2, 0, 0).add(s.group.position).project(camera);
      return { text: texts[i]!, x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, lit: i === lit };
    });
  }

  $effect(() => {
    // reads every prop it depends on, so any change redraws; the frame is drawn right away
    void [three, p, w, h];
    untrack(draw);
  });
</script>

<div
  class="three"
  bind:this={host}
  style:left="{num(p, 'x', 0)}px"
  style:top="{num(p, 'y', 0)}px"
  style:width="{w}px"
  style:height="{h}px"
  style:opacity={clamp01(num(p, "opacity", 1))}
>
  <canvas bind:this={canvas} width={w} height={h} aria-hidden="true"></canvas>
  {#each labels as l, i (i)}
    <span class="label" class:lit={l.lit} style:left="{l.x + 16}px" style:top="{l.y}px">{l.text}</span>
  {/each}
</div>

<style>
  .three {
    position: absolute;
  }
  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
  .label {
    position: absolute;
    transform: translateY(-50%);
    white-space: nowrap;
    font: 600 28px/1 var(--ts-font);
    color: var(--ts-dim);
  }
  .label.lit {
    color: var(--ts-ink);
  }
</style>
