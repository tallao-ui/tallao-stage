<!-- The project's site: the scroll is the scene's clock. A full-screen stage (three.js layers)
     sits behind numbered chapters; where you are in the page is the second of scenes/story.json
     being drawn, computed with the same evaluate(scene, t) the player and the recorder use. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { applyVariant, type Scene } from "../core/scene.ts";
  import Player from "../player/Player.svelte";
  import Stage from "../player/Stage.svelte";
  import inter from "../fonts/inter.woff2?url";
  import mono from "../fonts/jetbrains-mono.woff2?url";
  import story from "../../scenes/story.json";
  import cache from "../../scenes/cache-params.json";

  const full = story as unknown as Scene;
  let portrait = $state(false);
  const scene = $derived(portrait ? applyVariant(full, "portrait") : full);
  let time = $state(0);
  let vw = $state(1280);
  let vh = $state(800);
  // cover the viewport: the larger of the two scales, centred
  const cover = $derived(Math.max(vw / scene.size.w, vh / scene.size.h));

  const CHAPTERS = [
    {
      n: "01",
      kicker: "Data",
      title: "A lesson is a *file*.",
      body: "Actors with props, and steps that move those props over time. Plain JSON that a person, a CMS or an agent can write, and that a validator checks with a path for every problem.",
      code: `{ "id": "db", "type": "box",\n  "props": { "x": 1340, "label": "Postgres" } }`,
    },
    {
      n: "02",
      kicker: "Time",
      title: "Time is the *only* input.",
      body: "evaluate(scene, t) gives every actor's props at second t. No clock inside, so the same scene draws the same picture on any machine, at any speed, in any order.",
      code: `evaluate(scene, 4.2)\n// → { db: { highlight: 0.6, … }, … }`,
    },
    {
      n: "03",
      kicker: "Drawing",
      title: "Actors *draw* props.",
      body: "Boxes, arrows, code, terminals, tables, paths, icons, and three.js for depth: what you are scrolling through. Your own Svelte components can be actors too.",
      code: `{ "type": "three", "props": {\n  "layers": ["scene.json", "evaluate", "Stage"],\n  "explode": 1, "yaw": 25 } }`,
    },
    {
      n: "04",
      kicker: "Outputs",
      title: "One scene, *every* output.",
      body: "The same file plays in a page, records to MP4 with its voice, and becomes a lesson with a quiz and progress. Remotion and HyperFrames can drive it frame by frame.",
      code: `tallao-stage render lesson.json --captions\n<tallao-stage src="lesson.json"></tallao-stage>`,
    },
  ];

  let sections: HTMLElement[] = $state([]);
  let current = $state(0);

  /** The scroll position as a second of the story: each chapter covers its own stretch of time. */
  function follow() {
    const mid = window.innerHeight * 0.55;
    const ats = (scene.chapters ?? []).map((c) => c.at);
    const ends = [...ats.slice(1), scene.duration];
    let t = 0;
    sections.forEach((s, i) => {
      if (!s) return;
      const r = s.getBoundingClientRect();
      const k = Math.min(1, Math.max(0, (mid - r.top) / Math.max(1, r.height)));
      if (r.top <= mid) {
        t = ats[i]! + k * (ends[i]! - ats[i]!);
        current = i;
      }
    });
    time = t;
  }

  onMount(() => {
    const faces = [new FontFace("Site Inter", `url(${inter})`, { weight: "100 900" }), new FontFace("Site Mono", `url(${mono})`, { weight: "100 800" })];
    for (const f of faces) void f.load().then(() => document.fonts.add(f), () => {});
    let frame = 0;
    const measure = () => {
      vw = window.innerWidth;
      vh = window.innerHeight;
      portrait = vh > vw * 1.1;
      follow();
    };
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(follow);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", measure);
    };
  });

  /** "A lesson is a *file*." → the starred word in italics, everything else as text. */
  const parts = (s: string) => s.split(/\*([^*]+)\*/).map((text, i) => ({ text, em: i % 2 === 1 }));
  const go = (i: number) => sections[i]?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
</script>

<a class="skip" href="#start">Skip to getting started</a>

<header class="top">
  <a class="brand" href="./">tallao <span>stage</span></a>
  <nav aria-label="Site">
    <a href="#story">How it works</a>
    <a href="#try">Try it</a>
    <a href="#tools">Tools</a>
    <a href="playground.html">Playground</a>
    <a class="gh" href="https://github.com/tallao-ui/tallao-stage">GitHub</a>
  </nav>
</header>

<!-- the scene behind the story; decorative, the chapters carry the meaning -->
<div class="backdrop" aria-hidden="true">
  <div class="cover" style:width="{scene.size.w}px" style:height="{scene.size.h}px" style:transform="translate(-50%, -50%) scale({cover})">
    <Stage {scene} {time} fit={false} />
  </div>
  <div class="fade"></div>
</div>

<main>
  <section class="hero">
    <p class="kicker">Open source · MIT · Svelte 5</p>
    <h1>Lessons that <em>play</em>, take the reader's controls, and record to video.</h1>
    <p class="lede">Write an explainer once, as data. It runs on a page, readers change it as they watch, and the same file becomes an MP4 frame by frame.</p>
    <p class="actions">
      <a class="btn primary" href="#story">See how it works</a>
      <a class="btn" href="playground.html">Open the playground</a>
    </p>
    <p class="scroll-note">Scroll: the page is the scene's clock.</p>
  </section>

  <div id="story">
    {#each CHAPTERS as c, i (c.n)}
      <section class="chapter" bind:this={sections[i]} aria-labelledby="ch{c.n}">
        <div class="card">
          <p class="kicker"><span>{c.n}</span> · {c.kicker}</p>
          <h2 id="ch{c.n}">{#each parts(c.title) as p, k (k)}{#if p.em}<em>{p.text}</em>{:else}{p.text}{/if}{/each}</h2>
          <p>{c.body}</p>
          <pre><code>{c.code}</code></pre>
        </div>
      </section>
    {/each}
  </div>

  <section id="try" class="band">
    <p class="kicker"><span>05</span> · Readers</p>
    <h2>Move the controls <em>while</em> it plays.</h2>
    <p class="lede">A scene can declare ranges, switches and choices. The picture follows them live, with a voice in step and a short quiz under it. Progress stays in the reader's browser.</p>
    <div class="player">
      <Player scene={cache as unknown as Scene} base={new URL("scenes/", location.href).href} label="Cache lesson" />
    </div>
  </section>

  <section id="tools" class="band">
    <p class="kicker"><span>06</span> · Tools</p>
    <h2>Drive it from <em>anywhere</em>.</h2>
    <div class="grid">
      <article>
        <h3>A page</h3>
        <pre><code>&lt;script type="module" src="tallao-stage/element"&gt;&lt;/script&gt;
&lt;tallao-stage src="lesson.json"&gt;&lt;/tallao-stage&gt;</code></pre>
      </article>
      <article>
        <h3>Svelte</h3>
        <pre><code>import &#123; Player &#125; from "tallao-stage";
&lt;Player &#123;scene&#125; /&gt;</code></pre>
      </article>
      <article>
        <h3>Video, from the CLI</h3>
        <pre><code>npx tallao-stage render lesson.json --captions</code></pre>
      </article>
      <article>
        <h3>Remotion</h3>
        <pre><code>import &#123; TallaoStage &#125; from "tallao-stage/remotion";
&lt;Composition component=&#123;TallaoStage&#125; … /&gt;</code></pre>
        <p class="note">Remotion needs its own license for companies.</p>
      </article>
      <article>
        <h3>HyperFrames</h3>
        <pre><code>&lt;tallao-stage class="clip" data-start="2"
  src="lesson.json" hyperframes&gt;&lt;/tallao-stage&gt;</code></pre>
      </article>
      <article>
        <h3>Agents</h3>
        <pre><code>claude mcp add tallao-stage -- npx tallao-stage-mcp</code></pre>
        <p class="note">check_scene, format_reference, render_frame.</p>
      </article>
    </div>
  </section>

  <section id="start" class="band last">
    <p class="kicker"><span>07</span> · Start</p>
    <h2>Make your <em>first</em> scene.</h2>
    <pre class="big"><code>npm i tallao-stage
npx tallao-stage check lesson.json
npx tallao-stage frame lesson.json --at 4
npx tallao-stage render lesson.json</code></pre>
    <p class="actions">
      <a class="btn primary" href="playground.html">Open the playground</a>
      <a class="btn" href="https://github.com/tallao-ui/tallao-stage#readme">Read the docs</a>
      <a class="btn" href="llms.txt">llms.txt for agents</a>
    </p>
  </section>
</main>

<nav class="rail" aria-label="Chapters">
  {#each CHAPTERS as c, i (c.n)}
    <button type="button" class:on={current === i} aria-current={current === i ? "step" : undefined} onclick={() => go(i)}>
      <span class="sr">{c.n}: {c.title.replaceAll("*", "")}</span>
    </button>
  {/each}
</nav>

<style>
  :global(html) {
    background: #0d0b14;
    color: #f6f2ff;
    scroll-padding-top: 5rem;
  }
  :global(body) {
    margin: 0;
    font: 17px/1.6 "Site Inter", Inter, "Segoe UI", system-ui, sans-serif;
  }
  :global(:focus-visible) {
    outline: 2px solid #c084fc;
    outline-offset: 3px;
  }
  a {
    color: inherit;
  }
  .skip {
    position: absolute;
    left: -9999px;
  }
  .skip:focus {
    left: 1rem;
    top: 1rem;
    z-index: 20;
    background: #17131f;
    padding: 0.5rem 0.75rem;
    border-radius: 8px;
  }
  .top {
    position: fixed;
    inset: 0 0 auto;
    z-index: 10;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 1rem clamp(1rem, 4vw, 3rem);
    background: linear-gradient(#0d0b14 30%, rgb(13 11 20 / 0));
  }
  .brand {
    font-weight: 700;
    text-decoration: none;
    letter-spacing: -0.01em;
  }
  .brand span {
    color: #c084fc;
  }
  nav[aria-label="Site"] {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1.25rem;
    font-size: 0.92rem;
  }
  nav[aria-label="Site"] a {
    text-decoration: none;
    color: #cfc5ea;
    padding: 0.35rem 0;
  }
  nav[aria-label="Site"] a:hover {
    color: #fff;
  }
  .gh {
    border: 1px solid #3a3150;
    border-radius: 999px;
    padding: 0.35rem 0.85rem !important;
  }
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 0;
    overflow: hidden;
  }
  .cover {
    position: absolute;
    left: 50%;
    top: 50%;
    transform-origin: 50% 50%;
  }
  /* the text side stays readable over the scene */
  .fade {
    position: absolute;
    inset: 0;
    background: linear-gradient(90deg, #0d0b14 0%, rgb(13 11 20 / 0.85) 30%, rgb(13 11 20 / 0) 60%);
  }
  main {
    position: relative;
    z-index: 1;
  }
  .hero,
  .chapter,
  .band {
    padding: 0 clamp(1.25rem, 6vw, 6rem);
  }
  .hero {
    min-height: 100svh;
    display: grid;
    align-content: center;
    max-width: 46rem;
  }
  h1 {
    font-size: clamp(2.3rem, 5.4vw, 4.4rem);
    line-height: 1.04;
    letter-spacing: -0.03em;
    margin: 0.3rem 0 1.2rem;
  }
  h2 {
    font-size: clamp(1.8rem, 3.6vw, 2.9rem);
    line-height: 1.08;
    letter-spacing: -0.025em;
    margin: 0.3rem 0 1rem;
  }
  em {
    font-style: italic;
    color: #d8b4fe;
  }
  .kicker {
    margin: 0;
    font: 600 0.78rem/1.4 "Site Mono", "JetBrains Mono", ui-monospace, monospace;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #a99ad3;
  }
  .kicker span {
    color: #c084fc;
  }
  .lede {
    font-size: 1.15rem;
    color: #cfc5ea;
    max-width: 38rem;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-top: 1.5rem;
  }
  .btn {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 1.1rem;
    border-radius: 999px;
    border: 1px solid #3a3150;
    text-decoration: none;
    font-weight: 600;
  }
  .btn.primary {
    background: #c084fc;
    border-color: #c084fc;
    color: #160d24;
  }
  .scroll-note {
    margin-top: 3rem;
    font: 0.8rem "Site Mono", ui-monospace, monospace;
    color: #8f82b8;
  }
  .chapter {
    min-height: 130svh;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: center;
  }
  .card {
    max-width: 30rem;
    min-width: 0; /* a long code line scrolls inside its box, not the page */
  }
  .hero > *,
  .band > * {
    min-width: 0;
  }
  .card p {
    color: #cfc5ea;
  }
  /* Wrapped, not scrolled: a block that scrolls sideways has to be a Tab stop to be readable by
     keyboard, and on a phone most of these snippets would scroll. */
  pre {
    margin: 1rem 0 0;
    padding: 0.9rem 1rem;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    background: rgb(23 19 31 / 0.92);
    border: 1px solid #3a3150;
    border-radius: 10px;
    font: 0.85rem/1.55 "Site Mono", "JetBrains Mono", ui-monospace, monospace;
    color: #e9e3fb;
  }
  .band {
    background: #0d0b14;
    padding-top: 6rem;
    padding-bottom: 6rem;
    border-top: 1px solid #241d33;
  }
  .player {
    max-width: 60rem;
    margin-top: 2rem;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
    gap: 1rem;
    margin-top: 2rem;
  }
  article {
    border: 1px solid #2a2340;
    border-radius: 14px;
    padding: 1.1rem 1.2rem;
    background: #120f1b;
  }
  h3 {
    margin: 0;
    font-size: 1.05rem;
  }
  .note {
    margin: 0.6rem 0 0;
    font-size: 0.85rem;
    color: #a99ad3;
  }
  pre.big {
    max-width: 40rem;
    font-size: 0.95rem;
  }
  .rail {
    position: fixed;
    right: clamp(0.5rem, 2vw, 1.5rem);
    top: 50%;
    transform: translateY(-50%);
    z-index: 10;
    display: grid;
    gap: 0.35rem;
  }
  .rail button {
    width: 28px;
    height: 28px;
    border: 0;
    padding: 0;
    background: none;
    cursor: pointer;
    display: grid;
    place-items: center;
  }
  .rail button::before {
    content: "";
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #3a3150;
  }
  .rail button.on::before {
    background: #c084fc;
    height: 20px;
    border-radius: 4px;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }
  @media (max-width: 760px) {
    .fade {
      background: linear-gradient(0deg, #0d0b14 0%, rgb(13 11 20 / 0.88) 45%, rgb(13 11 20 / 0.1) 75%);
    }
    .chapter {
      align-content: end;
      padding-bottom: 12svh;
    }
    nav[aria-label="Site"] a:not(.gh) {
      display: none;
    }
  }
</style>
