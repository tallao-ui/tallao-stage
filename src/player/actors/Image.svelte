<!-- An image: x, y, w, h, src (relative path, https or data:image), alt, fit (cover|contain),
     radius, opacity, scale. Relative paths resolve against the scene's own URL when it has one. -->
<script lang="ts">
  import type { Props } from "../../core/scene.ts";
  import { clamp01, num, safeSrc, str } from "./read.ts";

  let { p, base }: { p: Props; size: { w: number; h: number }; base?: string } = $props();
  const src = $derived(safeSrc(str(p, "src"), base));
</script>

{#if src}
  <img
    class="image"
    {src}
    alt={str(p, "alt")}
    referrerpolicy="no-referrer"
    decoding="sync"
    style:left="{num(p, 'x', 0)}px"
    style:top="{num(p, 'y', 0)}px"
    style:width="{num(p, 'w', 400)}px"
    style:height="{num(p, 'h', 300)}px"
    style:object-fit={str(p, "fit") === "contain" ? "contain" : "cover"}
    style:border-radius="{num(p, 'radius', 0)}px"
    style:opacity={clamp01(num(p, "opacity", 1))}
    style:transform="scale({num(p, 'scale', 1)})"
  />
{/if}

<style>
  .image {
    position: absolute;
    display: block;
  }
</style>
