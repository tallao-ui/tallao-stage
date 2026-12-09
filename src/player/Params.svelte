<!-- The controls a scene declares in `params`: a slider per range, a switch per toggle, a row of
     options per choice. `values` is bindable; the Player draws this under the stage, and a page
     may draw it anywhere else (beside the lesson text) bound to the same object. Each control
     shows its live value, works by keyboard and is 44px tall on touch. -->
<script lang="ts">
  import { paramValue, type Param } from "../core/params.ts";

  let {
    params,
    values = $bindable({}),
    label = "Controls",
  }: { params: Record<string, Param>; values?: Record<string, unknown>; label?: string } = $props();

  const uid = `tsp${Math.random().toString(36).slice(2, 8)}`;
  const entries = $derived(Object.entries(params));
  const current = (name: string, p: Param) => paramValue(p, values[name]);
  const set = (name: string, v: unknown) => (values = { ...values, [name]: v });
  const shown = (p: Param, v: unknown) =>
    p.kind === "range" ? `${Number(v).toLocaleString()}${p.unit ? ` ${p.unit}` : ""}` : String(v);
  const changed = $derived(entries.some(([name, p]) => current(name, p) !== p.default));
</script>

<fieldset class="params">
  <legend class="sr">{label}</legend>
  {#each entries as [name, p] (name)}
    {@const v = current(name, p)}
    {@const id = `${uid}-${name}`}
    {#if p.kind === "range"}
      <div class="row">
        <label for={id}>{p.label ?? name}</label>
        <output for={id}>{shown(p, v)}</output>
        <input
          {id}
          type="range"
          min={p.min}
          max={p.max}
          step={p.step ?? "any"}
          value={v}
          style:--fill="{((Number(v) - p.min) / (p.max - p.min)) * 100}%"
          aria-valuetext={shown(p, v)}
          oninput={(e) => set(name, Number(e.currentTarget.value))}
        />
      </div>
    {:else if p.kind === "toggle"}
      <div class="row toggle">
        <label for={id} id="{id}-l">{p.label ?? name}</label>
        <button
          {id}
          type="button"
          role="switch"
          aria-labelledby="{id}-l"
          class="switch"
          aria-checked={v === true}
          onclick={() => set(name, !v)}
        ><span class="knob"></span></button>
      </div>
    {:else}
      <div class="row" role="radiogroup" aria-labelledby="{id}-l">
        <span class="name" id="{id}-l">{p.label ?? name}</span>
        <div class="choices">
          {#each p.options as option (option)}
            <button
              type="button"
              role="radio"
              aria-checked={v === option}
              tabindex={v === option ? 0 : -1}
              onclick={() => set(name, option)}
              onkeydown={(e) => {
                const i = p.options.indexOf(option);
                const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
                if (!step) return;
                e.preventDefault();
                const next = p.options[(i + step + p.options.length) % p.options.length]!;
                set(name, next);
                const group = e.currentTarget.parentElement;
                queueMicrotask(() => group?.querySelector<HTMLButtonElement>(`[aria-checked="true"]`)?.focus());
              }}
            >{option}</button>
          {/each}
        </div>
      </div>
    {/if}
  {/each}
  {#if changed}
    <button type="button" class="reset" onclick={() => (values = {})}>Reset</button>
  {/if}
</fieldset>

<style>
  .params {
    --p-line: var(--stage-line, color-mix(in oklab, currentColor 40%, transparent));
    --p-accent: var(--stage-accent, #c084fc);
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
    display: grid;
    gap: 4px 24px;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .row {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    column-gap: 12px;
    min-width: 0;
  }
  label,
  .name {
    font-size: 0.9rem;
    opacity: 0.85;
    overflow-wrap: anywhere;
  }
  output {
    font: 500 0.85rem/1 var(--stage-mono, ui-monospace, monospace);
    font-variant-numeric: tabular-nums;
  }
  input[type="range"] {
    grid-column: 1 / -1;
    width: 100%;
    height: 36px;
    margin: 0;
    appearance: none;
    background: transparent;
    cursor: pointer;
  }
  input[type="range"]::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 2px;
    background: linear-gradient(to right, var(--p-accent) var(--fill), var(--p-line) var(--fill));
  }
  input[type="range"]::-moz-range-track {
    height: 4px;
    border-radius: 2px;
    background: linear-gradient(to right, var(--p-accent) var(--fill), var(--p-line) var(--fill));
  }
  input[type="range"]::-webkit-slider-thumb {
    appearance: none;
    width: 18px;
    height: 18px;
    margin-top: -7px;
    border-radius: 50%;
    background: var(--p-accent);
  }
  input[type="range"]::-moz-range-thumb {
    width: 18px;
    height: 18px;
    border: 0;
    border-radius: 50%;
    background: var(--p-accent);
  }
  .toggle {
    min-height: 36px;
  }
  .switch {
    position: relative;
    width: 44px;
    height: 26px;
    padding: 0;
    border: 1px solid var(--p-line);
    border-radius: 999px;
    background: transparent;
    cursor: pointer;
    transition: background-color 0.15s ease, border-color 0.15s ease;
  }
  .knob {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: currentColor;
    opacity: 0.75;
    transition: translate 0.15s ease;
  }
  .switch[aria-checked="true"] {
    background: var(--p-accent);
    border-color: var(--p-accent);
  }
  .switch[aria-checked="true"] .knob {
    translate: 18px 0;
    background: var(--stage-on-accent, #160c24);
    opacity: 1;
  }
  .choices {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding-block: 6px;
  }
  .choices button,
  .reset {
    min-height: 32px;
    padding: 4px 12px;
    border: 1px solid var(--p-line);
    border-radius: 999px;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 0.85rem;
    cursor: pointer;
  }
  .choices button:hover,
  .reset:hover {
    background: color-mix(in oklab, currentColor 8%, transparent);
  }
  .choices button[aria-checked="true"] {
    background: var(--p-accent);
    border-color: var(--p-accent);
    color: var(--stage-on-accent, #160c24);
    font-weight: 600;
  }
  .reset {
    justify-self: start;
    align-self: center;
  }
  input:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--p-accent);
    outline-offset: 2px;
  }
  @media (pointer: coarse) {
    input[type="range"],
    .toggle {
      min-height: 44px;
    }
    .choices button,
    .reset {
      min-height: 44px;
    }
    /* the visible switch stays small; the hit area reaches 44px */
    .switch::before {
      content: "";
      position: absolute;
      inset: -10px -4px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .switch,
    .knob {
      transition: none;
    }
  }
</style>
