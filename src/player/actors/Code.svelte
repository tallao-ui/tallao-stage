<!-- A code panel: x, y, w, title, lines, size, opacity, highlight (1-based line; fractional values
     slide the marker between lines, 0 hides it), reveal (0..1, types the code in). -->
<script lang="ts">
  import type { Props } from "../../core/scene.ts";
  import { clamp01, lines, num, reveal, str } from "./read.ts";

  let { p }: { p: Props; size: { w: number; h: number }; base?: string } = $props();
  const fontSize = $derived(num(p, "size", 26));
  const lineHeight = $derived(Math.round(fontSize * 1.6));
  const hl = $derived(num(p, "highlight", 0));
  const parts = $derived(reveal(lines(p, "lines"), num(p, "reveal", 1)));
  const isComment = (s: string) => /^\s*(--|\/\/|#)/.test(s);
</script>

<figure
  class="code"
  style:left="{num(p, 'x', 0)}px"
  style:top="{num(p, 'y', 0)}px"
  style:width="{num(p, 'w', 800)}px"
  style:opacity={clamp01(num(p, "opacity", 1))}
  style:font-size="{fontSize}px"
  style:--lh="{lineHeight}px"
>
  {#if str(p, "title")}<figcaption>{str(p, "title")}</figcaption>{/if}
  <div class="body">
    <span class="marker" style:translate="0 {(Math.max(hl, 1) - 1) * lineHeight}px" style:opacity={clamp01(hl)}></span>
    {#each parts as part, i (i)}
      <span class="line" class:dim={isComment(part.shown + part.hidden)}
        >{part.shown}{#if part.hidden}<span class="hidden">{part.hidden}</span>{/if}</span
      >
    {/each}
  </div>
</figure>

<style>
  .code {
    position: absolute;
    margin: 0;
    border: 2px solid var(--ts-line);
    border-radius: 16px;
    background: var(--ts-surface);
    overflow: hidden;
  }
  figcaption {
    padding: 12px 22px;
    border-bottom: 2px solid var(--ts-line);
    font: 500 0.8em/1 var(--ts-mono);
    color: var(--ts-dim);
  }
  .body {
    position: relative;
    padding: 18px 0;
    display: grid;
    font-family: var(--ts-mono);
    line-height: var(--lh);
    color: var(--ts-ink);
  }
  .line {
    position: relative;
    padding: 0 22px;
    height: var(--lh);
    white-space: pre;
  }
  .dim {
    color: var(--ts-dim);
  }
  .hidden {
    visibility: hidden;
  }
  .marker {
    position: absolute;
    top: 18px;
    left: 0;
    right: 0;
    height: var(--lh);
    background: color-mix(in oklab, var(--ts-accent) 18%, transparent);
    border-left: 4px solid var(--ts-accent);
  }
</style>
