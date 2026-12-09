<!-- The questions of a lesson. Each one is a group of native radio buttons; "Check" says right or
     wrong, shows the explanation and, when the question has `see`, a button that takes the scene back
     to the moment that shows why. With `progressKey`, answers are kept in this browser only. -->
<script lang="ts">
  import { onMount } from "svelte";
  import type { Question } from "../core/scene.ts";
  import { readProgress, writeProgress } from "./progress.ts";

  let {
    questions,
    progressKey,
    onseek,
    onanswer,
    heading = "Check what you learned",
  }: {
    questions: Question[];
    progressKey?: string;
    onseek?: (t: number) => void;
    onanswer?: (index: number, right: boolean, score: { right: number; total: number }) => void;
    heading?: string;
  } = $props();

  const uid = `tsq${Math.random().toString(36).slice(2, 8)}`;
  let chosen = $state<Record<number, number>>({});
  let checked = $state<Record<number, boolean>>({});
  const right = $derived(questions.filter((q, i) => checked[i] && chosen[i] === q.answer).length);
  const answered = $derived(Object.keys(checked).length);

  onMount(() => {
    if (!progressKey) return;
    const saved = readProgress(progressKey).answers ?? {};
    for (const [k, v] of Object.entries(saved)) {
      const i = Number(k);
      if (questions[i] && Number.isInteger(v) && v >= 0 && v < questions[i]!.options.length) {
        chosen[i] = v;
        checked[i] = true;
      }
    }
  });

  function check(i: number) {
    if (chosen[i] === undefined) return;
    checked[i] = true;
    const ok = chosen[i] === questions[i]!.answer;
    if (progressKey) {
      const answers = { ...(readProgress(progressKey).answers ?? {}), [i]: chosen[i]! };
      const all = questions.every((_, j) => answers[j] !== undefined);
      writeProgress(progressKey, { answers, ...(all && { done: true }) });
    }
    onanswer?.(i, ok, { right: questions.filter((q, j) => (j === i ? ok : checked[j] && chosen[j] === q.answer)).length, total: questions.length });
  }

  function retry(i: number) {
    delete checked[i];
    delete chosen[i];
  }

  const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
</script>

<section class="quiz" aria-labelledby="{uid}-h">
  <header>
    <h2 id="{uid}-h">{heading}</h2>
    {#if answered}<p class="score" aria-live="polite">{right} of {questions.length} right</p>{/if}
  </header>
  <ol>
    {#each questions as q, i (i)}
      {@const done = checked[i] === true}
      {@const ok = done && chosen[i] === q.answer}
      <li>
        <fieldset disabled={done}>
          <legend>{q.question}</legend>
          {#each q.options as option, o (o)}
            <label
              class="option"
              class:right={done && o === q.answer}
              class:wrong={done && o === chosen[i] && !ok}
            >
              <input type="radio" name="{uid}-{i}" value={o} checked={chosen[i] === o} onchange={() => (chosen[i] = o)} />
              <span>{option}</span>
              {#if done && o === q.answer}<span class="tag">right answer</span>{:else if done && o === chosen[i]}<span class="tag">your answer</span>{/if}
            </label>
          {/each}
        </fieldset>
        <div class="after" role="status">
          {#if done}
            <p class="verdict"><strong>{ok ? "Right." : "Not quite."}</strong>{#if q.explain}{" "}{q.explain}{/if}</p>
            <div class="actions">
              {#if q.see !== undefined && onseek}
                <button type="button" onclick={() => onseek(q.see!)}>See why at {clock(q.see)}</button>
              {/if}
              {#if !ok}<button type="button" onclick={() => retry(i)}>Try again</button>{/if}
            </div>
          {:else}
            <button type="button" class="check" disabled={chosen[i] === undefined} onclick={() => check(i)}>Check</button>
          {/if}
        </div>
      </li>
    {/each}
  </ol>
</section>

<style>
  .quiz {
    --q-line: var(--stage-line, color-mix(in oklab, currentColor 40%, transparent));
    --q-accent: var(--stage-accent, #c084fc);
    /* 3:1 or more on a white page and on the dark stage colour alike */
    --q-ok: var(--stage-ok-line, #16a34a);
    --q-danger: var(--stage-danger-line, #dc2626);
    display: grid;
    gap: 12px;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 4px 16px;
  }
  h2 {
    margin: 0;
    font-size: 1.1rem;
    font-weight: 650;
  }
  .score {
    margin: 0;
    font: 500 0.9rem/1 var(--stage-mono, ui-monospace, monospace);
    opacity: 0.85;
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 20px;
  }
  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
    display: grid;
    gap: 6px;
  }
  legend {
    padding: 0;
    margin-bottom: 8px;
    font-weight: 600;
    line-height: 1.4;
    text-wrap: pretty;
  }
  .option {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    padding: 8px 12px;
    border: 1px solid var(--q-line);
    border-radius: 10px;
    cursor: pointer;
  }
  .option:hover {
    background: color-mix(in oklab, currentColor 6%, transparent);
  }
  .option:has(input:focus-visible) {
    outline: 2px solid var(--q-accent);
    outline-offset: 2px;
  }
  .option:has(input:checked) {
    border-color: var(--q-accent);
  }
  fieldset:disabled .option {
    cursor: default;
  }
  fieldset:disabled .option:hover {
    background: transparent;
  }
  /* after checking, right and wrong win over the "selected" border */
  .option.right,
  .option.right:has(input:checked) {
    border-color: var(--q-ok);
    border-width: 2px;
  }
  .option.wrong,
  .option.wrong:has(input:checked) {
    border-color: var(--q-danger);
    border-width: 2px;
  }
  input {
    flex: none;
    width: 18px;
    height: 18px;
    margin: 0;
    accent-color: var(--q-accent);
  }
  .tag {
    margin-inline-start: auto;
    font-size: 0.8rem;
    opacity: 0.85;
    white-space: nowrap;
  }
  .after {
    margin-top: 8px;
  }
  .verdict {
    margin: 0 0 8px;
    line-height: 1.5;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  button {
    min-height: 36px;
    padding: 6px 14px;
    border: 1px solid var(--q-line);
    border-radius: 999px;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 0.9rem;
    cursor: pointer;
  }
  button:hover:not(:disabled) {
    background: color-mix(in oklab, currentColor 8%, transparent);
  }
  button:focus-visible {
    outline: 2px solid var(--q-accent);
    outline-offset: 2px;
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .check:not(:disabled) {
    background: var(--q-accent);
    border-color: var(--q-accent);
    color: var(--stage-on-accent, #160c24);
    font-weight: 600;
  }
  @media (pointer: coarse) {
    button {
      min-height: 44px;
    }
  }
</style>
