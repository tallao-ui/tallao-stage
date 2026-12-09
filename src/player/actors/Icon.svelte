<!-- An icon from tallao's set: name, x, y (its centre), size (px, default 72), tone, opacity, label
     (under it). An unknown name draws nothing; `tallao-stage check` lists the names. -->
<script lang="ts">
  import type { Props } from "../../core/scene.ts";
  import { ICONS } from "./icons.ts";
  import { clamp01, num, str, tone } from "./read.ts";

  let { p }: { p: Props; size: { w: number; h: number }; base?: string } = $props();

  const d = $derived(Object.prototype.hasOwnProperty.call(ICONS, str(p, "name")) ? ICONS[str(p, "name")] : undefined);
  const s = $derived(Math.min(600, Math.max(8, num(p, "size", 72))));
</script>

{#if d}
  <div
    class="icon"
    style:left="{num(p, 'x', 0) - s / 2}px"
    style:top="{num(p, 'y', 0) - s / 2}px"
    style:width="{s}px"
    style:opacity={clamp01(num(p, "opacity", 1))}
    style:color={tone(str(p, "tone"), "var(--ts-ink)")}
  >
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path {d} />
    </svg>
    {#if str(p, "label")}<span>{str(p, "label")}</span>{/if}
  </div>
{/if}

<style>
  .icon {
    position: absolute;
    display: grid;
    justify-items: center;
    gap: 10px;
  }
  span {
    white-space: nowrap;
    font: 600 26px/1.1 var(--ts-font);
    color: var(--ts-ink);
  }
</style>
