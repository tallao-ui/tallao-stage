# Roadmap

tallao stage is a small tool before it is a product: it exists to make Kitsuden's lessons and
videos, and grows only where that work needs it. Each phase ends in something published (a lesson,
a video, a release), not just in code.

Legend: `[x]` done · `[ ]` to do · **(owner)** a decision or account only the owner can give.

## Where it is going (decided 2026-12-09)

Kitsuden's lessons live at **`kitsuden.org/learn/<slug>`**: an Astro (Inti) site with tallao, on
Cloudflare, where the landing moves too (off GitHub Pages). A path, not a `learn.` subdomain: one
site, one deploy, and the lessons add to the domain's search ranking. Lessons are **free, with no
sign-up**: progress is kept in the browser. tallao stage is the lesson's engine, not the platform:
the animated, narrated diagram and the simulation inside a lesson. The video for social networks
comes from the same scene.

What the reference sites (read 2026-12-09) have and tallao stage had not: simulations with live
controls (SimuVeda), narration on the page (AI Atlas), a quiz per lesson (SimuVeda, AI Engineering
from Scratch), tracks, search and progress in the browser (all). 3D is one lab of one site, and no
site offers the lesson as a video, so both wait.

## What it covers today (2026-12-09)

| Need | Status |
|---|---|
| Animated lesson on a page | done: `<tallao-stage>` (one file) or `Player` in Svelte |
| Controls that change the scene (sliders, switches) | done (2026-12-09): `params`, `values`, `{ "=": … }`, `when` |
| Narration on the page | done (2026-12-09): `audio`, in sync, speed and mute |
| Quiz per lesson | done (2026-12-09): `quiz`, answers in the browser |
| The `/learn` site: tracks, search, progress, languages | prototype (2026-12-09): `../kitsuden-learn` |
| Real tallao / Kitsuden UI inside a scene | done: any Svelte component as an actor |
| Agents writing scenes | done: `check --json`, `frame`, JSON Schema, `llms.txt`, skill |
| Video for social networks, 16:9 and 9:16 | done: `render`, voice-over, captions; `--variant portrait` |
| 3D | done (2026-12-09): `three` actor, lazy; Remotion and HyperFrames adapters |

## Phase 0: engine (done 2026-12-08)

- [x] Format v1: size, duration, theme, actors, steps, captions, chapters, variants
- [x] Validator with paths: unknown keys/types/ids/eases, overlaps, steps past the end, `after` cycles, each variant's cut
- [x] Steps with `after`, `stagger` and `id`; `evaluate(scene, t)` pure and deterministic
- [x] 32 tests (core, format, schema in step with the validator); `svelte-check` clean
- [x] Actors: box, text, arrow, packet, code, terminal, image, camera; `reveal`; own components
- [x] Dark and light themes via `--stage-*`; Inter + JetBrains Mono bundled (OFL)
- [x] Player: scrubber with chapter marks, captions, transcript that seeks, keyboard, autoplay only
      on screen and never with reduced motion, pause off screen
- [x] `<tallao-stage>` custom element: `src`, inline JSON, `variant`, `start`, `autoplay`, `loop`,
      `controls`, `transcript`; shows the first problem of a broken scene
- [x] CLI: `check`, `render`, `frame`, `captions`; `--variant --audio --captions --from --to
      --frames --workers --actors --json`
- [x] Parallel capture in separate browsers: 12 s at 1080p in ~19 s with 3 workers
- [x] Software raster + sRGB for repeatable frames (runs differ by a few antialiased pixels at most)
- [x] JSON Schema, `llms.txt`, agent skill, CI workflow (written, not run: no remote yet)
- [x] Example scene with a portrait cut; custom actor example

## Phase 1: parameters (scenes you can play with) — built 2026-12-09

A scene declares controls; what they change is worked out by the same pure function, so the
recorder can still film any setting.

1. [x] `params`: named controls (`range` with min/max/step/unit, `toggle`, `choice`) with a default.
2. [x] `values`: derived numbers or texts from params and earlier values ("latency = 20 + traffic
       × 0.4"), in a small expression language parsed by the engine (no `eval`): numbers, texts,
       + − × ÷ %, comparisons, `and`/`or`/`not`, `?:`, and `round min max clamp floor ceil abs fixed`.
3. [x] Any prop, in an actor or a step's `to`, may be `{ "=": "expression" }`.
4. [x] `when` on a step: it plays only when its expression is true (the cache hit goes one way, the
       miss another). Steps with `when` may overlap; the validator says nothing it cannot prove.
5. [x] `evaluate(scene, t, params)` stays pure; the validator checks names, cycles and types.
6. [x] Player: the controls under the stage, labelled, by keyboard, 44px on touch; changing one
       redraws at once, playing or paused. `<tallao-stage>` and `Player` take start values.
7. [x] CLI: `render --param traffic=800` films a setting; `check` reports unknown params.
8. [x] Example: a cache lesson with a traffic slider and a cache switch (`scenes/cache-params.json`).
9. [ ] **(owner)** Try it in the playground (`pnpm dev`, "Cache (with controls)") and say what is missing.

## Phase 2: narration on the page — built 2026-12-09

1. [x] `audio`: a voice-over file per scene (and per variant/language), played in sync with the
       timeline; seeking, pause and speed follow it; captions stay the text of record.
2. [x] The recorder muxes the same file (`--audio` still overrides; `--no-audio`), so the page and
       the video share it.
3. [x] No autoplay with sound (autoplay starts muted); captions always shown; M mutes. Muting by
       default under reduced motion was dropped: reduced motion is about movement, not sound.
4. [ ] **(owner)** A real voice for the cache example (today a synthetic Windows voice).

## Phase 3: quiz — built 2026-12-09

1. [x] `quiz`: questions with options and the right one, an explanation, optionally a moment of the
       scene to jump back to ("see why at 0:42").
2. [x] Answers kept in the browser only; nothing sent anywhere (`progressKey`, `progress.ts`).

## Phase 4: first real lesson on kitsuden.org/learn (two-week gate)

Goal: one Kitsuden lesson on the site, with controls, voice and quiz, and its clip on social
networks, all from the same scene. If this is not done in two weeks, park the project.

1. [ ] **(owner)** Pick the topic: "what a kon is", "how RLS keeps tenants apart", "an agent's
       request with approval (202)", or "kon add, step by step".
2. [ ] Write the script as 5–8 one-sentence beats (they become the captions).
3. [ ] Check every fact against the code. The example's `app.tenant` is illustrative and must not
       ship as Kitsuden's setting.
4. [x] Map the stage to Kitsuden's look: `themes/kitsuden.css` (the landing's colours, Geist and
       Geist Mono per fonts.md, both OFL, files bundled); `render --css themes/kitsuden.css` records
       with it (2026-12-09).
5. [ ] Write the scene with params, a quiz and a `portrait` variant; check frames at every beat.
6. [ ] **(owner)** Record the voice-over.
7. [ ] The `/learn/<slug>` page in the Astro site (the prototype from Phase 5 is ready for it): the lesson, its controls, the text by sections.
       One Svelte island holds the whole lesson, so its state is shared without stores.
8. [ ] Publish the page and the clip, linking each other.
9. [ ] **(owner)** Decide: keep going or park; note what was slow or missing.

## Phase 5: the /learn site — prototype built 2026-12-09 in `../kitsuden-learn`

Astro 7 + Svelte + tallao 0.8.5 + this package (linked). Local only; see its README.

1. [ ] Episodes as a Kitsuden collection, read on request (live in seconds). **Prototype:** lessons
       are Markdown + scene folders read at build; `src/lib/lessons.ts` is the one file to switch,
       then `output: "server"` + the Cloudflare adapter. Needs the Kitsuden collection designed
       (owner: which kon or collection holds lessons).
2. [x] Tracks, the lesson list, next/previous. Dropped: `transition:persist` of the stage, since each
       lesson has another scene and a persisted island would keep showing the old one.
3. [x] Search (tallao `Command`, Ctrl+K / ⌘K) and progress in the browser (Started / Done marks,
       "Forget my progress"), no account.
4. [x] Languages: a scene file per language, `/learn` (en) and `/es/learn`, `/pt/learn`; hreflang and
       a language switch on pages that exist in several. The cache lesson is in English and Spanish.
5. [x] SEO: one page per lesson, the transcript as text, canonical, hreflang, `LearningResource`
       JSON-LD; the stage is server-rendered (scaled by CSS) so the diagram shows without JavaScript.
       The poster image for link previews is Phase 6.
6. [x] `#param=value` in the address opens a lesson at that setting.
7. [ ] **(owner)** Move the landing into this site and point kitsuden.org at Cloudflare.

## Phase 6: embedding polish

Done 2026-12-09.

1. [x] Compiled package in `dist/lib` (`pnpm package`: svelte-package, then `.ts` imports become
       `.js`); exports point at it. Fonts use `new URL(…, import.meta.url)` instead of Vite's `?url`.
2. [x] Deep links: `deeplink` prop / attribute reads `#t=42`, `#t=1:05`, `#chapter=2`.
3. [x] Poster: `frame --at end`; an `<img>` child of the element shows until the scene loads; the
       learn site uses it as `og:image`. The stage also scales with CSS before hydration.
4. [x] Reduced motion: "Show final state" button.
5. [x] `shadow` attribute: the player in a shadow root (checked: page CSS with `!important` does not
       reach it; the components' styles come along).

## Phase 7: richer format

Done 2026-12-09 (example: `scenes/stream-table.json`).

1. [x] Groups: a `group` actor and `"parent"` on actors (declared earlier; nests; no camera inside).
2. [x] `path` actor (path data checked to commands and numbers; dashed draws through a mask) and
       `table` actor (rows reveal, a highlighted row).
3. [x] `icon` actor: tallao's 51 strokes copied into `actors/icons.ts` (same author, MIT), so the
       stage needs no UI kit.
4. [x] `repeat: { every, until? }`, with `every` from an expression (never below 0.05 s).
5. [x] Format migrations: `src/core/migrate.ts`; `validateScene` migrates first and refuses newer
       versions. Nothing to migrate yet (version 1 is the only one).

## Phase 8: recording and agents

Done 2026-12-09.

1. [x] Mediabunny (1.66) writes the MP4; `mp4-muxer` removed.
2. [x] `pnpm test:render`: four reference frames in `test/pixels` (pixelmatch, 0.2% tolerance) and a
       one-second MP4 read back with Mediabunny (codecs, length, size). Needs Edge or Chrome, so it is
       not part of `pnpm test`.
3. [x] Faster capture: DevTools `Page.captureScreenshot` with `optimizeForSpeed`, frames kept as
       base64 end to end, decoded natively in the encoder page. 10 s at 1080p: 21.6 s → 18.6 s on
       this machine. Capture alone is 13 s; a screencast path could go further, later.
4. [x] Hints: `hint` on problems for ids, keys, types, eases, step ids and expression names. MCP
       server `tallao-stage-mcp` (stdio JSON-RPC, no SDK): check_scene, format_reference, render_frame.

## Phase 9: 3D and other engines

Done 2026-12-09, at the owner's request.

1. [x] `three` actor, loaded with `import("three")` only when used (three is an optional peer):
       exploded labelled layers, a seeded point field, grid, glTF models; one draw per frame, no
       render loop, so recordings stay deterministic (pixel test `layers-3d`).
2. [x] The recorder waits for async actors (`hold`/`settled` in `src/player/pending.ts`).
3. [x] Element API for other engines: `scene` property, `ready`, `seek(t)`, `duration`, `time`.
4. [x] Remotion: `tallao-stage/remotion` (`TallaoStage`, `stageMetadata`), checked frame by frame
       in `examples/remotion`.
5. [x] HyperFrames: `hyperframes` attribute (`__hf.buildReady`, `hf-seek` with `waitUntil`, clip
       offset), checked with simulated runtime events in `examples/hyperframes`. A real
       `npx hyperframes render` needs FFmpeg; not run here.
6. [x] The project site is a scroll-driven 3D story (`index.html`, `scenes/story.json`).

## Phase 10: release

1. [x] Create `tallao-ui/tallao-stage` (public, MIT); first commit and push (2026-12-09).
2. [ ] **(owner)** Publish 0.1.0 to npm (the name `tallao-stage` was free on 2026-12-09; needs `npm login`).
3. [x] CI green on GitHub (Ubuntu Chrome, Windows Edge), 2026-12-09. Pixel references per platform
       (`test/pixels/win32`, `test/pixels/linux`); two Linux runs were identical, and the Windows
       runner matched the local references at 0%. A cold Windows runner needs ~40 s to start the
       recorder page (the wait is now 120 s).
4. [x] Site on GitHub Pages: https://tallao-ui.github.io/tallao-stage/ (2026-12-09). Ready in `.github/workflows/pages.yml` (needs Settings → Pages → Source:
       GitHub Actions). The build uses a relative base and copies `scenes/` next to it; checked at a
       subpath, voice included. Then link it from tallao and tallao-studio.
5. [x] `"private"` dropped, version 0.1.0.
