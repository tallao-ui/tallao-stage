<!-- The playground: the player on the left, the scene's JSON on the right. Edit the JSON and the
     player follows as soon as it is a valid scene; problems are listed with their path. -->
<script lang="ts">
  import { applyVariant, validateScene, type Problem, type Scene } from "../core/scene.ts";
  import { actorTypes } from "../player/actors/index.ts";
  import Player from "../player/Player.svelte";
  import rls from "../../scenes/request-rls.json";
  import cache from "../../scenes/cache-params.json";
  import stream from "../../scenes/stream-table.json";

  const EXAMPLES: Record<string, unknown> = {
    "Request and row policy": rls,
    "Cache (with controls)": cache,
    "Stream into a table (groups, repeat)": stream,
  };
  const example = rls;
  let picked = $state("Request and row policy");
  let source = $state(JSON.stringify(example, null, 2));
  let scene = $state.raw<Scene>(example as unknown as Scene);
  let problems = $state<Problem[]>([]);
  let time = $state(0);
  let variant = $state("");
  let theme = $state<"dark" | "light">("dark");

  const variants = $derived(Object.keys(scene.variants ?? {}));
  const shown = $derived.by(() => {
    const cut = variant && scene.variants?.[variant] ? applyVariant(scene, variant) : scene;
    return { ...cut, theme };
  });
  const portrait = $derived(shown.size.h > shown.size.w);

  function pick(name: string) {
    picked = name;
    source = JSON.stringify(EXAMPLES[name], null, 2);
    variant = "";
    time = 0;
    onedit();
  }

  function onedit() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(source);
    } catch (e) {
      problems = [{ path: "", message: `not JSON: ${(e as Error).message}` }];
      return;
    }
    const checked = validateScene(parsed, actorTypes());
    if (checked.ok) {
      problems = [];
      scene = checked.scene;
    } else problems = checked.problems;
  }
</script>

<main class:portrait>
  <header>
    <h1>tallao <span>stage</span></h1>
    <p>Scenes written as data. They play here and record to video, frame by frame.</p>
  </header>

  <section class="play" aria-label="Preview">
    <div class="bar">
      <label>
        Example
        <select value={picked} onchange={(e) => pick(e.currentTarget.value)}>
          {#each Object.keys(EXAMPLES) as name (name)}<option value={name}>{name}</option>{/each}
        </select>
      </label>
      <label>
        Cut
        <select bind:value={variant}>
          <option value="">Landscape {scene.size.w}×{scene.size.h}</option>
          {#each variants as v (v)}<option value={v}>{v} {scene.variants?.[v]?.size.w}×{scene.variants?.[v]?.size.h}</option>{/each}
        </select>
      </label>
      <div class="seg" role="group" aria-label="Theme">
        <button type="button" aria-pressed={theme === "dark"} onclick={() => (theme = "dark")}>Dark</button>
        <button type="button" aria-pressed={theme === "light"} onclick={() => (theme = "light")}>Light</button>
      </div>
    </div>
    <div class="player">
      <Player scene={shown} bind:time base={new URL("scenes/", location.href).href} />
    </div>
  </section>

  <section class="edit">
    <label for="scene">Scene JSON</label>
    <textarea id="scene" spellcheck="false" bind:value={source} oninput={onedit} aria-describedby="scene-status"></textarea>
    {#if problems.length}
      <ul class="problems" id="scene-status" role="status">
        {#each problems as p, i (i)}<li><code>{p.path || "scene"}</code> {p.message}</li>{/each}
      </ul>
    {:else}
      <p class="ok" id="scene-status" role="status">
        Valid · {scene.actors.length} actors · {scene.steps.length} steps · {scene.duration} s
      </p>
    {/if}
  </section>
</main>

<style>
  :global(html) {
    color-scheme: dark;
    background: #0b0a10;
    color: #ece8f5;
    font-family: "TS Inter", Inter, "Segoe UI", system-ui, sans-serif;
  }
  :global(body) {
    margin: 0;
  }
  main {
    display: grid;
    grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr);
    gap: 28px 40px;
    padding: 32px clamp(16px, 3vw, 48px) 48px;
    max-width: 1560px;
    margin: 0 auto;
  }
  header {
    grid-column: 1 / -1;
  }
  h1 {
    margin: 0;
    font-size: 1.5rem;
    font-weight: 650;
    letter-spacing: -0.02em;
  }
  h1 span {
    color: #c9a3f7;
  }
  header p {
    margin: 6px 0 0;
    color: #a59cb8;
    max-width: 60ch;
  }
  .play {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
    align-content: start;
  }
  .portrait .player {
    max-width: 420px;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px 20px;
  }
  /* The cut names its size ("Landscape 1920×1080"): on a 320px phone the select must shrink, or
     the bar and the player beside it reached 372px and the page scrolled sideways. */
  .bar label {
    display: flex;
    align-items: center;
    min-width: 0;
    max-width: 100%;
    gap: 10px;
    font-size: 0.9rem;
    color: #a59cb8;
  }
  select {
    min-width: 0;
    max-width: 100%;
    text-overflow: ellipsis;
  }
  select,
  .seg button {
    min-height: 36px;
    padding: 0 12px;
    border: 1px solid #332d42;
    border-radius: 8px;
    background: #15121c;
    color: #ece8f5;
    font: inherit;
    font-size: 0.9rem;
  }
  .seg {
    display: inline-flex;
  }
  .seg button {
    cursor: pointer;
  }
  select:hover,
  .seg button:hover {
    border-color: #4a4160;
  }
  .seg button:active {
    background: #221c2e;
  }
  @media (pointer: coarse) {
    select,
    .seg button {
      min-height: 44px;
    }
  }
  .seg button:first-child {
    border-radius: 8px 0 0 8px;
  }
  .seg button:last-child {
    border-radius: 0 8px 8px 0;
    border-left: 0;
  }
  .seg button[aria-pressed="true"] {
    background: #2a2238;
    color: #fff;
  }
  select:focus-visible,
  .seg button:focus-visible,
  textarea:focus-visible {
    outline: 2px solid #c9a3f7;
    outline-offset: 2px;
  }
  .edit {
    display: grid;
    grid-template-rows: auto minmax(360px, 70vh) auto;
    gap: 8px;
    align-content: start;
  }
  .edit label {
    font-size: 0.9rem;
    color: #a59cb8;
  }
  textarea {
    width: 100%;
    box-sizing: border-box;
    resize: vertical;
    padding: 14px;
    border: 1px solid #332d42;
    border-radius: 10px;
    background: #110f17;
    color: inherit;
    font: 13px/1.55 "TS JetBrains Mono", "JetBrains Mono", Consolas, ui-monospace, monospace;
    tab-size: 2;
  }
  .problems {
    margin: 0;
    padding-left: 1.2em;
    color: #f4a3a3;
    font-size: 0.9rem;
  }
  .ok {
    margin: 0;
    color: #8fd9a8;
    font-size: 0.9rem;
  }
  @media (max-width: 900px) {
    main {
      grid-template-columns: minmax(0, 1fr);
    }
    .portrait .player {
      max-width: none;
    }
  }
</style>
