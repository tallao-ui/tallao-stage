---
name: tallao-stage
description: Write, check and record tallao stage scenes (JSON animations that play in the browser and record to MP4). Use when asked to make an animated explainer, a video clip, a Reel/Short or an interactive lesson with tallao stage, or to fix a scene that `tallao-stage check` rejects.
---

# Writing a tallao stage scene

Read `llms.txt` at the package root first: it has the whole format and every actor's props.

## Workflow

1. **Script first.** Write the beats as plain sentences, 5–8 of them. They become `captions`, and
   their times decide the steps. A beat is 1.5–3 seconds.
2. **Lay out the stage.** 1920x1080 (or 1080x1920). Keep 120 px margins. Leave room above boxes for
   packet labels.
3. **Write actors with their start state** (usually `opacity: 0`), then steps in time order.
   Give an `id` to every step a variant will retime or retarget.
4. **Check.** `tallao-stage check scene.json --json`. Fix each problem by its `path`. Do not guess
   types or keys: an unknown key is an error.
5. **Look.** `tallao-stage frame scene.json --at <t> --out f.png` at each beat and at step boundaries.
   Open the PNG and check for overlap, clipped text and things off the stage.
6. **Variants.** For Reels/Shorts add `variants.portrait` (1080x1920) with new positions in
   `actors` and new `to` targets in `steps`; check frames with `--variant portrait`.
7. **Record.** `tallao-stage render scene.json --workers 3 --captions` (+ `--audio voice.wav`).
8. **Controls (optional).** For a lesson the reader plays with, add `params` and `values` and use
   `{ "=": "…" }` props and `when` steps (see `scenes/cache-params.json`). Check frames at the
   extremes of every control: `frame --at <t> --param traffic=1000 --param cache=false`.
9. **The page around it.** When the scene goes into a page (`<tallao-stage>` or `Player`), measure
   that page with the tallao kit's `npx tallao ux --url <page>` (contrast, touch targets, overflow
   at 320px, focus, reduced motion) and fix its errors. Frames check the scene; this checks the
   page and the player's controls.

## Rules that keep scenes good

- One idea per beat; one thing moving at a time, the eye follows motion.
- Facts in a scene must be checked against the source (route names, settings, numbers). Mark
  anything illustrative in the title or a caption.
- `outCubic` for things arriving, `inOutCubic` for things travelling, `outBack` only for small pops.
- Highlights go 0 → 1 over 0.3 s and back; do not leave several boxes highlighted.
- The camera is for one close-up per scene at most; frame so nothing is cut at the edges.
- Text: titles 56–72 px, labels 36–44 px, captions in `captions`, not on the stage.
- Quiz: 2–4 questions per lesson, each about one fact the scene showed, with `explain` and `see`
  pointing at the moment that shows it. Wrong options must be plausible, never jokes.
- Controls: three at most per scene, each with a `label` and a `unit`. Every setting must still
  read well: a number that grows must not push text off the stage (clamp it with `min`/`clamp`).
