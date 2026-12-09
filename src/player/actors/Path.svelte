<!-- A line along any SVG path that draws itself: d (path data, stage pixels), progress (0..1), tone,
     width, dashed, opacity. For curved arrows, wires, a request's route. -->
<script lang="ts">
  import type { Props } from "../../core/scene.ts";
  import { clamp01, flag, num, pathData, str, tone } from "./read.ts";

  let { p, size }: { p: Props; size: { w: number; h: number }; base?: string } = $props();
  const id = $props.id();

  const d = $derived(pathData(str(p, "d")));
  const k = $derived(clamp01(num(p, "progress", 1)));
  const color = $derived(tone(str(p, "tone"), "var(--ts-line)"));
  const width = $derived(Math.min(40, Math.max(1, num(p, "width", 4))));
</script>

{#if d}
  <svg class="path" width={size.w} height={size.h} viewBox="0 0 {size.w} {size.h}" style:opacity={k > 0 ? clamp01(num(p, "opacity", 1)) : 0} aria-hidden="true">
    {#if flag(p, "dashed")}
      <!-- dashes drawn through a mask that grows along the path, so they do not crawl -->
      <mask id="m{id}" maskUnits="userSpaceOnUse" x="0" y="0" width={size.w} height={size.h}>
        <path {d} pathLength="1" stroke="#fff" stroke-width={width + 4} fill="none" stroke-dasharray="1 1" stroke-dashoffset={1 - k} />
      </mask>
      <path {d} mask="url(#m{id})" stroke={color} stroke-width={width} fill="none" stroke-linecap="round" stroke-dasharray="12 10" />
    {:else}
      <path {d} pathLength="1" stroke={color} stroke-width={width} fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 1" stroke-dashoffset={1 - k} />
    {/if}
  </svg>
{/if}

<style>
  .path {
    position: absolute;
    inset: 0;
    overflow: visible;
  }
</style>
