<!-- Draws a scene at one moment. It keeps no clock: `time` comes from the Player (live) or from the
     recorder (one value per video frame). With `fit` it scales to the width of its container.
     `actors` adds your own components; `base` is the URL relative image paths resolve against;
     `params` are the reader's settings for a scene with controls. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { isBackground, type Scene } from "../core/scene.ts";
  import { evaluate } from "../core/timeline.ts";
  import { ACTORS, type ActorComponent } from "./actors/index.ts";
  import { num } from "./actors/read.ts";
  import { loadStageFonts } from "./fonts.ts";

  let {
    scene,
    time,
    fit = true,
    actors,
    base,
    params,
  }: {
    scene: Scene;
    time: number;
    fit?: boolean;
    actors?: Record<string, ActorComponent>;
    base?: string;
    params?: Record<string, unknown>;
  } = $props();

  let width = $state(0);
  // before the width is measured (the server's HTML, the first paint) CSS scales the stage from the
  // container's width; once measured, the inline scale takes over
  const scale = $derived(fit && width ? width / scene.size.w : fit ? null : 1);
  const frame = $derived(evaluate(scene, time, params));

  // the camera frames the world: (x, y) at the centre of the view, zoomed
  const world = $derived.by(() => {
    const cam = scene.actors.find((a) => a.type === "camera");
    if (!cam) return "none";
    const p = frame[cam.id] ?? {};
    const zoom = Math.max(0.05, num(p, "zoom", 1));
    const x = num(p, "x", scene.size.w / 2);
    const y = num(p, "y", scene.size.h / 2);
    return `translate(${scene.size.w / 2 - x * zoom}px, ${scene.size.h / 2 - y * zoom}px) scale(${zoom})`;
  });

  const pick = (type: string): ActorComponent | undefined =>
    actors?.[type] ?? (ACTORS as Record<string, ActorComponent>)[type];

  // groups: children listed under their parent; validation made sure a parent comes first
  const children = $derived.by(() => {
    const by = new Map<string | undefined, typeof scene.actors>();
    for (const a of scene.actors) {
      const list = by.get(a.parent) ?? [];
      list.push(a);
      by.set(a.parent, list);
    }
    return by;
  });
  /** A group's x, y is where its children's 0, 0 is, and the pivot of its scale and rotate. */
  function place(id: string): string {
    const p = frame[id] ?? {};
    return `translate(${num(p, "x", 0)}px, ${num(p, "y", 0)}px) rotate(${num(p, "rotate", 0)}deg) scale(${num(p, "scale", 1)})`;
  }

  onMount(() => void loadStageFonts());
</script>

<div
  class="frame"
  class:fit
  data-measured={!fit || width ? "" : undefined}
  style:--stage-w="{scene.size.w}px"
  data-theme={scene.theme === "light" ? "light" : "dark"}
  bind:clientWidth={width}
  style:width={fit ? "100%" : `${scene.size.w}px`}
  style:aspect-ratio="{scene.size.w} / {scene.size.h}"
>
  <div
    class="stage"
    style:width="{scene.size.w}px"
    style:height="{scene.size.h}px"
    style:transform={scale === null ? undefined : `scale(${scale})`}
    style:background={isBackground(scene.background) ? scene.background : undefined}
  >
    <div class="world" style:transform={world}>
      {@render layer(undefined)}
    </div>
  </div>
</div>

{#snippet layer(parent: string | undefined)}
  {#each children.get(parent) ?? [] as actor (actor.id)}
    {#if actor.type === "group" && !actors?.group}
      <div class="group" style:transform={place(actor.id)} style:opacity={Math.min(1, Math.max(0, num(frame[actor.id] ?? {}, "opacity", 1)))}>
        {@render layer(actor.id)}
      </div>
    {:else}
      {@const Actor = pick(actor.type)}
      {#if Actor && frame[actor.id]}<Actor p={frame[actor.id]!} size={scene.size} {base} />{/if}
    {/if}
  {/each}
{/snippet}

<style>
  .group {
    position: absolute;
    inset: 0;
    transform-origin: 0 0;
  }
  .frame {
    /* themes; a page can override any of them with --stage-* on a parent */
    --ts-bg: var(--stage-bg, #0d0b14);
    --ts-surface: var(--stage-surface, #17131f);
    --ts-line: var(--stage-line, #3a3150);
    --ts-ink: var(--stage-ink, #f6f2ff);
    --ts-dim: var(--stage-dim, #a99ad3);
    --ts-accent: var(--stage-accent, #c084fc);
    --ts-ok: var(--stage-ok, #4ade80);
    --ts-danger: var(--stage-danger, #f87171);
    --ts-font: var(--stage-font, "TS Inter", Inter, "Segoe UI", system-ui, sans-serif);
    --ts-mono: var(--stage-mono, "TS JetBrains Mono", "JetBrains Mono", Consolas, ui-monospace, monospace);
    position: relative;
    overflow: hidden;
    contain: layout paint;
  }
  .frame[data-theme="light"] {
    --ts-bg: var(--stage-bg, #f7f5fb);
    --ts-surface: var(--stage-surface, #ffffff);
    --ts-line: var(--stage-line, #d6cfe6);
    --ts-ink: var(--stage-ink, #1b1726);
    --ts-dim: var(--stage-dim, #5f5480);
    --ts-accent: var(--stage-accent, #7e3bd0);
    --ts-ok: var(--stage-ok, #15803d);
    --ts-danger: var(--stage-danger, #b91c1c);
  }
  .fit {
    container-type: inline-size;
  }
  /* 100cqw ÷ the stage width, where the browser can divide lengths; elsewhere the stage waits for
     its measured width hidden, instead of showing a corner of itself at full size */
  .fit .stage {
    transform: scale(calc(100cqw / var(--stage-w)));
  }
  @supports not (scale: calc(1px / 1px)) {
    .fit:not([data-measured]) .stage {
      visibility: hidden;
    }
  }
  .stage {
    position: absolute;
    top: 0;
    left: 0;
    transform-origin: 0 0;
    background: var(--ts-bg);
    color: var(--ts-ink);
    font-family: var(--ts-font);
    -webkit-font-smoothing: antialiased;
  }
  .world {
    position: absolute;
    inset: 0;
    transform-origin: 0 0;
  }
</style>
