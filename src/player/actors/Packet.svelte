<!-- Something travelling: x, y (its centre), r, label (shown above), tone, opacity. -->
<script lang="ts">
  import type { Props } from "../../core/scene.ts";
  import { clamp01, num, str, tone } from "./read.ts";

  let { p }: { p: Props; size: { w: number; h: number }; base?: string } = $props();
  const r = $derived(num(p, "r", 16));
</script>

<div
  class="packet"
  style:left="{num(p, 'x', 0)}px"
  style:top="{num(p, 'y', 0)}px"
  style:opacity={clamp01(num(p, "opacity", 1))}
  style:--tone={tone(str(p, "tone"), "var(--ts-accent)")}
>
  <span class="dot" style:width="{r * 2}px" style:height="{r * 2}px"></span>
  {#if str(p, "label")}<span class="label">{str(p, "label")}</span>{/if}
</div>

<style>
  .packet {
    position: absolute;
    width: 0;
    height: 0;
  }
  .dot {
    position: absolute;
    translate: -50% -50%;
    border-radius: 50%;
    background: var(--tone);
    box-shadow: 0 0 0 8px color-mix(in oklab, var(--tone) 25%, transparent), 0 0 40px var(--tone);
  }
  .label {
    position: absolute;
    bottom: 34px;
    translate: -50% 0;
    padding: 6px 14px;
    border-radius: 999px;
    white-space: nowrap;
    font: 600 24px/1 var(--ts-mono);
    color: var(--ts-bg);
    background: var(--tone);
  }
</style>
