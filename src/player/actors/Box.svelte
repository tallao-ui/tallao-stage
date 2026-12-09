<!-- A labelled box: x, y, w, h, label, sub, tone, opacity, scale, highlight (0..1), radius, fill
     (a tone or colour for a solid box, such as a bar whose width a param sets). -->
<script lang="ts">
  import type { Props } from "../../core/scene.ts";
  import { clamp01, num, str, tone } from "./read.ts";

  let { p }: { p: Props; size: { w: number; h: number }; base?: string } = $props();
</script>

<div
  class="box"
  style:left="{num(p, 'x', 0)}px"
  style:top="{num(p, 'y', 0)}px"
  style:width="{num(p, 'w', 240)}px"
  style:height="{num(p, 'h', 140)}px"
  style:opacity={clamp01(num(p, "opacity", 1))}
  style:transform="scale({num(p, 'scale', 1)})"
  style:border-radius="{num(p, 'radius', 18)}px"
  style:--h={clamp01(num(p, "highlight", 0))}
  style:--tone={tone(str(p, "tone"), "var(--ts-accent)")}
  style:background={str(p, "fill") ? tone(str(p, "fill"), "var(--ts-surface)") : null}
  style:border-color={str(p, "fill") ? "transparent" : null}
>
  <span class="label">{str(p, "label")}</span>
  {#if str(p, "sub")}<span class="sub">{str(p, "sub")}</span>{/if}
</div>

<style>
  .box {
    position: absolute;
    display: grid;
    place-content: center;
    gap: 10px;
    text-align: center;
    background: var(--ts-surface);
    border: 3px solid color-mix(in oklab, var(--tone) calc(var(--h) * 100%), var(--ts-line));
    box-shadow: 0 0 0 calc(var(--h) * 10px) color-mix(in oklab, var(--tone) 22%, transparent),
      0 calc(var(--h) * 24px) calc(var(--h) * 60px) color-mix(in oklab, var(--tone) 30%, transparent);
  }
  .label {
    font: 650 40px/1.1 var(--ts-font);
    color: var(--ts-ink);
  }
  .sub {
    font: 500 24px/1.2 var(--ts-mono);
    color: color-mix(in oklab, var(--tone) calc(var(--h) * 100%), var(--ts-dim));
  }
</style>
