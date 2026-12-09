<!-- A terminal: x, y, w, h (optional), title, lines (a line starting "$ " is a command), size,
     reveal (0..1 over all characters, with a cursor while it types), opacity, scale. -->
<script lang="ts">
  import type { Props } from "../../core/scene.ts";
  import { clamp01, lines, num, reveal, str } from "./read.ts";

  let { p }: { p: Props; size: { w: number; h: number }; base?: string } = $props();
  const fontSize = $derived(num(p, "size", 26));
  const amount = $derived(num(p, "reveal", 1));
  const parts = $derived(reveal(lines(p, "lines"), amount));
  // the cursor sits after the last character shown, while typing
  const cursorLine = $derived.by(() => {
    if (amount >= 1) return -1;
    let last = 0;
    parts.forEach((part, i) => {
      if (part.shown) last = i;
    });
    return last;
  });
</script>

<figure
  class="term"
  style:left="{num(p, 'x', 0)}px"
  style:top="{num(p, 'y', 0)}px"
  style:width="{num(p, 'w', 900)}px"
  style:min-height={typeof p.h === "number" ? `${p.h}px` : null}
  style:opacity={clamp01(num(p, "opacity", 1))}
  style:transform="scale({num(p, 'scale', 1)})"
  style:font-size="{fontSize}px"
>
  <figcaption>
    <span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>
    {str(p, "title", "terminal")}
  </figcaption>
  <div class="body">
    {#each parts as part, i (i)}
      {@const all = part.shown + part.hidden}
      <span class="line" class:cmd={all.startsWith("$ ")}
        >{part.shown}{#if i === cursorLine}<span class="cursor" aria-hidden="true"></span>{/if}{#if part.hidden}<span class="hidden">{part.hidden}</span>{/if}</span
      >
    {/each}
  </div>
</figure>

<style>
  /* a terminal is dark in both themes, as terminals are */
  .term {
    --t-bg: #121019;
    --t-ink: #ece8f5;
    --t-dim: #a59cb8;
    --t-line: #2e2840;
    position: absolute;
    margin: 0;
    border: 2px solid var(--t-line);
    border-radius: 16px;
    background: var(--t-bg);
    box-shadow: 0 24px 60px -24px rgb(0 0 0 / 0.45);
    overflow: hidden;
    transform-origin: 50% 50%;
  }
  figcaption {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 12px 20px;
    border-bottom: 2px solid var(--t-line);
    font: 500 0.75em/1 var(--ts-mono);
    color: var(--t-dim);
  }
  .dots {
    display: flex;
    gap: 8px;
  }
  .dots i {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--t-line);
  }
  .body {
    display: grid;
    padding: 18px 22px;
    font-family: var(--ts-mono);
    line-height: 1.6;
    color: var(--t-dim);
  }
  .line {
    min-height: 1.6em;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .cmd {
    color: var(--t-ink);
  }
  .hidden {
    visibility: hidden;
  }
  .cursor {
    display: inline-block;
    width: 0.6em;
    height: 1.1em;
    margin-bottom: -0.2em;
    background: var(--ts-accent);
  }
</style>
