<!-- The interactive player: the stage, a play button, a scrubber with chapter marks, the caption
     line and a transcript. The clock lives here; Stage only draws whatever time it is given.
     Autoplay starts only once the player is on screen, never with reduced motion, and the player
     pauses when it scrolls away. A scene with `params` gets its controls under the stage; `params`
     is bindable, so a page can read or set them, and changing one redraws at once. A scene with
     `audio` plays its voice-over in step: while the audio plays it is the clock, seeking moves it,
     and the speed button changes both. Autoplay always starts muted (browsers block sound). -->
<script lang="ts">
  import { onMount, untrack } from "svelte";
  import type { Scene } from "../core/scene.ts";
  import { captionAt } from "../core/timeline.ts";
  import type { ActorComponent } from "./actors/index.ts";
  import { safeSrc } from "./actors/read.ts";
  import Params from "./Params.svelte";
  import { readProgress, writeProgress } from "./progress.ts";
  import Quiz from "./Quiz.svelte";
  import Stage from "./Stage.svelte";

  let {
    scene,
    autoplay = false,
    loop = false,
    controls = true,
    transcript = true,
    time = $bindable(0),
    params = $bindable({}),
    actors,
    base,
    label,
    quiz = true,
    progressKey,
    deeplink = false,
  }: {
    scene: Scene;
    autoplay?: boolean;
    loop?: boolean;
    controls?: boolean;
    transcript?: boolean;
    time?: number;
    params?: Record<string, unknown>;
    actors?: Record<string, ActorComponent>;
    base?: string;
    label?: string;
    /** show the scene's quiz under the player */
    quiz?: boolean;
    /** keep how far the reader got and their quiz answers in this browser, under this key */
    progressKey?: string;
    /** read the page's address: #t=42 or #t=1:05 opens at that second, #chapter=2 at that chapter */
    deeplink?: boolean;
  } = $props();
  let reduced = $state(false);

  let playing = $state(false);
  let audio: HTMLAudioElement | undefined = $state();
  let rate = $state(1);
  let muted = $state(false);
  const RATES = [0.75, 1, 1.25, 1.5, 2];
  const voice = $derived(scene.audio ? safeSrc(scene.audio, base) : null);
  // the audio leads while it has something to play inside the scene
  const audioLeads = () => !!audio && !!voice && !audio.paused && !audio.ended && audio.currentTime < scene.duration;
  let root: HTMLElement;
  let raf = 0;
  let last = 0;

  const caption = $derived(captionAt(scene, time));
  const done = $derived(time >= scene.duration);
  const chapters = $derived(scene.chapters ?? []);
  const chapterNow = $derived(chapters.findLast((c) => c.at <= time + 1e-6));

  function tickClock(now: number) {
    if (!playing) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; // a background tab does not jump ahead
    last = now;
    // while the audio buffers the picture waits for it, so the voice never falls behind
    let t = audioLeads() ? (audio!.readyState >= 3 ? audio!.currentTime : time) : time + dt * rate;
    if (t >= scene.duration) {
      if (loop) {
        t = 0;
        syncAudio(0, true);
      } else {
        t = scene.duration;
        time = t;
        saveWatched();
        playing = false;
        audio?.pause();
      }
    }
    time = t;
    if (playing) raf = requestAnimationFrame(tickClock);
  }

  function syncAudio(t: number, play: boolean) {
    if (!audio || !voice) return;
    const end = Number.isFinite(audio.duration) ? audio.duration : Infinity;
    if (t < end) {
      audio.currentTime = t;
      audio.playbackRate = rate;
      if (play) audio.play().catch(() => {}); // blocked or missing: the picture plays on, silent
    } else audio.pause();
  }

  export function play() {
    if (time >= scene.duration) time = 0;
    syncAudio(time, true);
    playing = true;
    last = 0;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tickClock);
  }

  // the furthest second watched, saved when playback stops (not every frame)
  function saveWatched() {
    if (!progressKey) return;
    const before = readProgress(progressKey).watched ?? 0;
    if (time > before + 0.5) writeProgress(progressKey, { watched: Math.round(time * 10) / 10 });
  }

  export function pause() {
    saveWatched();
    playing = false;
    audio?.pause();
    cancelAnimationFrame(raf);
  }

  const toggle = () => (playing ? pause() : play());

  export function seek(t: number) {
    time = Math.min(Math.max(t, 0), scene.duration);
    syncAudio(time, playing);
  }

  function nextRate() {
    rate = RATES[(RATES.indexOf(rate) + 1) % RATES.length]!;
    if (audio) audio.playbackRate = rate;
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === " " || e.key === "k") toggle();
    else if (e.key === "ArrowLeft") seek(time - 1);
    else if (e.key === "ArrowRight") seek(time + 1);
    else if (e.key === "Home") seek(0);
    else if (e.key === "End") seek(scene.duration);
    else if (e.key === "m" && voice) muted = !muted;
    else return;
    e.preventDefault();
  }

  // an edited scene keeps the position, clamped to its length
  $effect(() => {
    const end = scene.duration;
    untrack(() => {
      if (time > end) time = end;
    });
  });

  /** #t=42, #t=1:05 or #chapter=2 (from 1) as a second of the scene, or null. */
  function fromHash(hash: string): number | null {
    const q = new URLSearchParams(hash.replace(/^#/, ""));
    const t = q.get("t");
    if (t && /^\d+(\.\d+)?$|^\d+:\d{1,2}(\.\d+)?$/.test(t)) {
      const [a, b] = t.split(":");
      return b === undefined ? Number(a) : Number(a) * 60 + Number(b);
    }
    const c = Number(q.get("chapter"));
    if (Number.isInteger(c) && c >= 1 && chapters[c - 1]) return chapters[c - 1]!.at;
    return null;
  }

  onMount(() => {
    reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (deeplink) {
      const at = fromHash(location.hash);
      if (at !== null) seek(at);
    }
    let started = false;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (entry.isIntersecting && autoplay && !reduced && !started) {
          started = true;
          muted = true; // no autoplay with sound
          play();
        } else if (!entry.isIntersecting && playing) pause();
      },
      { threshold: 0.4 },
    );
    io.observe(root);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  });

  const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
</script>

<figure class="player" bind:this={root} aria-label={label ?? scene.title ?? "Animated scene"}>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    class="screen"
    tabindex="0"
    role="application"
    aria-roledescription="animation"
    aria-label="{scene.title ?? 'Animation'}. Space plays or pauses, arrows move one second."
    {onkeydown}
    onclick={toggle}
  >
    <Stage {scene} {time} {actors} {base} {params} />
  </div>

  {#if controls}
    <div class="controls">
      <button type="button" class="play" onclick={toggle} aria-label={playing ? "Pause" : done ? "Replay" : "Play"}>
        {#if playing}
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="3.5" height="14" rx="1" /><rect x="14" y="5" width="3.5" height="14" rx="1" /></svg>
        {:else if done}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5a7 7 0 1 1-6.6 4.7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /><path d="M4 4v5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
        {:else}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>
        {/if}
      </button>
      <div class="track">
        <input
          type="range"
          min="0"
          max={scene.duration}
          step="0.01"
          value={time}
          style:--fill="{(time / scene.duration) * 100}%"
          aria-label="Position"
          aria-valuetext="{clock(time)} of {clock(scene.duration)}{chapterNow ? `, ${chapterNow.title}` : ''}"
          oninput={(e) => {
            pause();
            seek(Number(e.currentTarget.value));
          }}
        />
        {#each chapters.filter((c) => c.at > 0) as c (c.at)}
          <span class="mark" style:left="{(c.at / scene.duration) * 100}%" aria-hidden="true"></span>
        {/each}
      </div>
      <span class="time">{clock(time)} / {clock(scene.duration)}</span>
      {#if reduced && !done}
        <!-- reduced motion: the whole picture without watching it move -->
        <button type="button" class="small end" onclick={() => { pause(); seek(scene.duration); }}>Show final state</button>
      {/if}
      <button type="button" class="small" onclick={nextRate} aria-label="Speed {rate} times; change">{rate}×</button>
      {#if voice}
        <button type="button" class="small" onclick={() => (muted = !muted)} aria-pressed={muted} aria-label="Mute">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
            {#if muted}<path d="m16 9.5 5 5m0-5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
            {:else}<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />{/if}
          </svg>
        </button>
      {/if}
    </div>
  {/if}
  {#if voice}<audio bind:this={audio} src={voice} preload="metadata" {muted}></audio>{/if}

  {#if scene.captions?.length}
    <figcaption class="caption" aria-hidden="true">{caption ?? " "}</figcaption>
  {/if}

  {#if controls && scene.params && Object.keys(scene.params).length}
    <Params params={scene.params} bind:values={params} label="{scene.title ?? 'Scene'} controls" />
  {/if}

  {#if quiz && scene.quiz?.length}
    <Quiz
      questions={scene.quiz}
      {progressKey}
      onseek={(t) => {
        pause();
        seek(t);
        root.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
        root.querySelector<HTMLElement>(".screen")?.focus({ preventScroll: true });
      }}
    />
  {/if}

  {#if transcript && (scene.captions?.length || chapters.length)}
    <details class="transcript">
      <summary>Transcript</summary>
      <ol>
        {#each [...chapters.map((c) => ({ at: c.at, text: c.title, chapter: true })), ...(scene.captions ?? []).map((c) => ({ at: c.at, text: c.text, chapter: false }))].sort((a, b) => a.at - b.at || Number(b.chapter) - Number(a.chapter)) as line, i (i)}
          <li class:chapter={line.chapter}>
            <button type="button" onclick={() => { pause(); seek(line.at); }}>
              <span class="at">{clock(line.at)}</span>
              <span>{line.text}</span>
            </button>
          </li>
        {/each}
      </ol>
    </details>
  {/if}
</figure>

<style>
  .player {
    /* 40%: the empty part of the track keeps 3:1 against the page, as a control must */
    --p-line: var(--stage-line, color-mix(in oklab, currentColor 40%, transparent));
    --p-accent: var(--stage-accent, #c084fc);
    margin: 0;
    display: grid;
    gap: 12px;
  }
  .screen {
    border-radius: 12px;
    overflow: hidden;
    outline-offset: 3px;
    cursor: pointer;
  }
  .screen:focus-visible,
  .play:focus-visible,
  input:focus-visible,
  .transcript button:focus-visible,
  summary:focus-visible {
    outline: 2px solid var(--p-accent);
    outline-offset: 2px;
  }
  .controls {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .player {
    container-type: inline-size;
  }
  /* a narrow player: the scrubber gets a row of its own instead of shrinking to a stub */
  @container (max-width: 30rem) {
    .controls {
      flex-wrap: wrap;
      row-gap: 0;
    }
    .controls .track {
      order: 5;
      flex: 1 1 100%;
    }
    .time {
      margin-inline-end: auto;
    }
  }
  .play {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    flex: none;
    border: 1px solid var(--p-line);
    border-radius: 999px;
    background: transparent;
    color: inherit;
    cursor: pointer;
    transition: background-color 0.15s ease;
  }
  .play:hover {
    background: color-mix(in oklab, currentColor 8%, transparent);
  }
  .play:active {
    background: color-mix(in oklab, currentColor 16%, transparent);
  }
  .small {
    min-width: 44px;
    height: 44px;
    flex: none;
    padding: 0 8px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: inherit;
    font: 500 0.85rem/1 var(--stage-mono, ui-monospace, monospace);
    font-variant-numeric: tabular-nums;
    cursor: pointer;
  }
  .small.end {
    font-family: inherit;
    font-size: 0.85rem;
  }
  .small:hover {
    background: color-mix(in oklab, currentColor 8%, transparent);
  }
  .small:focus-visible {
    outline: 2px solid var(--p-accent);
    outline-offset: 2px;
  }
  .small svg {
    width: 20px;
    height: 20px;
    fill: currentColor;
    vertical-align: middle;
  }
  .play svg {
    width: 20px;
    height: 20px;
    fill: currentColor;
  }
  .track {
    position: relative;
    flex: 1;
    display: flex;
    align-items: center;
    height: 44px;
  }
  input[type="range"] {
    width: 100%;
    height: 44px;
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
    width: 16px;
    height: 16px;
    margin-top: -6px;
    border-radius: 50%;
    background: var(--p-accent);
  }
  input[type="range"]::-moz-range-thumb {
    width: 16px;
    height: 16px;
    border: 0;
    border-radius: 50%;
    background: var(--p-accent);
  }
  .mark {
    position: absolute;
    top: 50%;
    width: 2px;
    height: 10px;
    translate: -1px -50%;
    border-radius: 1px;
    background: currentColor;
    opacity: 0.55;
    pointer-events: none;
  }
  .time {
    font: 500 0.85rem/1 var(--stage-mono, ui-monospace, monospace);
    font-variant-numeric: tabular-nums;
    opacity: 0.8;
  }
  .caption {
    min-height: 1.5em;
    font-size: 1.05rem;
    line-height: 1.5;
    text-wrap: pretty;
  }
  .transcript summary {
    width: fit-content;
    cursor: pointer;
    font-size: 0.9rem;
    opacity: 0.8;
    padding: 6px 0;
  }
  .transcript ol {
    list-style: none;
    margin: 8px 0 0;
    padding: 0;
    display: grid;
    gap: 2px;
  }
  .transcript button {
    display: flex;
    gap: 12px;
    width: 100%;
    padding: 6px 8px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .transcript button:hover {
    background: color-mix(in oklab, currentColor 7%, transparent);
  }
  .transcript button:active {
    background: color-mix(in oklab, currentColor 14%, transparent);
  }
  /* fingers need 44px targets; a mouse keeps the denser list */
  @media (pointer: coarse) {
    .transcript button {
      min-height: 44px;
      align-items: center;
    }
    .transcript summary {
      /* padding, not display:flex, which would drop the disclosure marker */
      padding-block: 14px;
    }
  }
  .transcript .at {
    flex: none;
    min-width: 3.2em;
    font-family: var(--stage-mono, ui-monospace, monospace);
    font-variant-numeric: tabular-nums;
    opacity: 0.7;
  }
  .chapter button {
    font-weight: 600;
  }
  @media (prefers-reduced-motion: reduce) {
    .play {
      transition: none;
    }
  }
</style>
