<!-- An example of your own actor: a number that counts. Props: x, y (centre), value, label, size,
     opacity. Any Svelte component that takes { p, size, base } can be an actor. -->
<script lang="ts">
  import type { Props } from "tallao-stage";

  let { p }: { p: Props; size: { w: number; h: number }; base?: string } = $props();
  const n = (k: string, d: number) => (typeof p[k] === "number" ? (p[k] as number) : d);
  const value = $derived(Math.round(n("value", 0)));
</script>

<div class="counter" style:left="{n('x', 0)}px" style:top="{n('y', 0)}px" style:opacity={n("opacity", 1)} style:font-size="{n('size', 160)}px">
  <strong>{value.toLocaleString("en")}</strong>
  {#if typeof p.label === "string"}<span>{p.label}</span>{/if}
</div>

<style>
  .counter {
    position: absolute;
    translate: -50% -50%;
    display: grid;
    justify-items: center;
    gap: 0.1em;
    font-family: var(--ts-font);
    font-variant-numeric: tabular-nums;
  }
  strong {
    font-weight: 750;
    line-height: 1;
    letter-spacing: -0.03em;
    color: var(--ts-ink);
  }
  span {
    font-size: 0.22em;
    color: var(--ts-dim);
  }
</style>
