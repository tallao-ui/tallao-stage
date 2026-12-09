<!-- Text: x, y, text, size, weight, align (left|center|right, x is that edge), color, width, opacity,
     reveal (0..1, types the text in), font ("sans" | "mono"). -->
<script lang="ts">
  import type { Props } from "../../core/scene.ts";
  import { clamp01, num, reveal, str, tone } from "./read.ts";

  let { p }: { p: Props; size: { w: number; h: number }; base?: string } = $props();
  // a fixed list: the value lands in a style attribute, so free text could add declarations
  const align = $derived(({ center: "center", right: "right" } as Record<string, string>)[str(p, "align")] ?? "left");
  const shift = $derived(align === "center" ? "-50%" : align === "right" ? "-100%" : "0");
  const part = $derived(reveal([str(p, "text")], num(p, "reveal", 1))[0]!);
</script>

<p
  class="text"
  class:mono={str(p, "font") === "mono"}
  style:left="{num(p, 'x', 0)}px"
  style:top="{num(p, 'y', 0)}px"
  style:max-width={typeof p.width === "number" ? `${p.width}px` : null}
  style:font-size="{num(p, 'size', 40)}px"
  style:font-weight={num(p, "weight", 500)}
  style:text-align={align}
  style:color={tone(str(p, "color"), "var(--ts-ink)")}
  style:opacity={clamp01(num(p, "opacity", 1))}
  style:transform="translateX({shift})"
>{part.shown}{#if part.hidden}<span class="hidden">{part.hidden}</span>{/if}</p>

<style>
  .text {
    position: absolute;
    margin: 0;
    font-family: var(--ts-font);
    line-height: 1.15;
    letter-spacing: -0.01em;
    white-space: pre-line;
    text-wrap: balance;
  }
  .mono {
    font-family: var(--ts-mono);
    letter-spacing: 0;
  }
  .hidden {
    visibility: hidden;
  }
</style>
