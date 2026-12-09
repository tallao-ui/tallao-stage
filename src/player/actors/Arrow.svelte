<!-- An arrow that draws itself: from [x,y], to [x,y], progress (0..1), dashed, tone, label, opacity. -->
<script lang="ts">
  import type { Props } from "../../core/scene.ts";
  import { clamp01, flag, num, point, str, tone } from "./read.ts";

  let { p, size }: { p: Props; size: { w: number; h: number }; base?: string } = $props();

  const a = $derived(point(p, "from", [0, 0]));
  const b = $derived(point(p, "to", [100, 0]));
  const k = $derived(clamp01(num(p, "progress", 1)));
  const tip = $derived([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
  const angle = $derived(Math.atan2(b[1] - a[1], b[0] - a[0]));
  const head = $derived.by(() => {
    const s = 18;
    const [x, y] = tip;
    const l = [x - s * Math.cos(angle - 0.45), y - s * Math.sin(angle - 0.45)];
    const r = [x - s * Math.cos(angle + 0.45), y - s * Math.sin(angle + 0.45)];
    return `${x},${y} ${l[0]},${l[1]} ${r[0]},${r[1]}`;
  });
  const color = $derived(tone(str(p, "tone"), "var(--ts-line)"));
</script>

<svg
  class="arrow"
  width={size.w}
  height={size.h}
  viewBox="0 0 {size.w} {size.h}"
  style:opacity={k > 0 ? clamp01(num(p, "opacity", 1)) : 0}
  aria-hidden="true"
>
  <line
    x1={a[0]}
    y1={a[1]}
    x2={tip[0]}
    y2={tip[1]}
    stroke={color}
    stroke-width="4"
    stroke-linecap="round"
    stroke-dasharray={flag(p, "dashed") ? "12 10" : null}
  />
  <polygon points={head} fill={color} />
  {#if str(p, "label")}
    <text x={(a[0] + b[0]) / 2} y={(a[1] + b[1]) / 2 - 18} text-anchor="middle" fill="var(--ts-dim)">{str(p, "label")}</text>
  {/if}
</svg>

<style>
  .arrow {
    position: absolute;
    inset: 0;
    overflow: visible;
  }
  text {
    font: 500 22px var(--ts-mono);
  }
</style>
