<!-- A small table: x, y, w, columns (texts), rows (texts, cells split by "|"), reveal (how many rows
     show; fractions fade the next one in), highlight (row index from 0, -1 for none), tone, opacity.
     For a database table, a policy's matches, a cache's keys. -->
<script lang="ts">
  import type { Props } from "../../core/scene.ts";
  import { clamp01, lines, num, tone, str } from "./read.ts";

  let { p }: { p: Props; size: { w: number; h: number }; base?: string } = $props();

  const columns = $derived(lines(p, "columns").slice(0, 8));
  const rows = $derived(lines(p, "rows").slice(0, 40).map((r) => r.split("|").slice(0, 8)));
  const reveal = $derived(Math.max(0, num(p, "reveal", rows.length)));
  const lit = $derived(Math.round(num(p, "highlight", -1)));
</script>

<table
  class="table"
  style:left="{num(p, 'x', 0)}px"
  style:top="{num(p, 'y', 0)}px"
  style:width="{num(p, 'w', 640)}px"
  style:opacity={clamp01(num(p, "opacity", 1))}
  style:--tone={tone(str(p, "tone"), "var(--ts-accent)")}
>
  {#if columns.length}
    <thead><tr>{#each columns as c, i (i)}<th>{c}</th>{/each}</tr></thead>
  {/if}
  <tbody>
    {#each rows as row, r (r)}
      <tr class:lit={r === lit} style:opacity={clamp01(reveal - r)}>
        {#each row as cell, i (i)}<td>{cell}</td>{/each}
      </tr>
    {/each}
  </tbody>
</table>

<style>
  .table {
    position: absolute;
    border-collapse: separate;
    border-spacing: 0;
    background: var(--ts-surface);
    border: 3px solid var(--ts-line);
    border-radius: 16px;
    overflow: hidden;
    font: 500 26px/1.2 var(--ts-mono);
    color: var(--ts-ink);
  }
  th {
    text-align: left;
    font: 650 24px/1.2 var(--ts-font);
    color: var(--ts-dim);
    padding: 16px 22px;
    border-bottom: 3px solid var(--ts-line);
  }
  td {
    padding: 14px 22px;
    border-top: 1px solid color-mix(in oklab, var(--ts-line) 60%, transparent);
  }
  tbody tr:first-child td {
    border-top: 0;
  }
  tr.lit td {
    background: color-mix(in oklab, var(--tone) 22%, transparent);
    color: var(--ts-ink);
  }
  tr.lit td:first-child {
    box-shadow: inset 6px 0 0 var(--tone);
  }
</style>
