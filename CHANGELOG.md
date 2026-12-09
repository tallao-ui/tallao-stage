# Changelog

## 0.1.0 (unreleased)

- Site (2026-12-09), found by the tallao kit's `tallao ux`: the playground's bar and player reached
  372px on a 320px phone (the cut select now shrinks), and the home page's code blocks scrolled
  sideways without being reachable by keyboard (they wrap now). New `site-ux` CI job keeps the
  three published pages at 0 errors (`ux/baseline.json`) once the published tallao ships `ux`;
  `AGENTS.md` added; the skill measures the page a scene goes into.

- 3D and other engines (2026-12-09): `three` actor (lazy, optional peer: layers, explode, highlight,
  point field, grid, glTF); the recorder waits for async actors; element API `scene`, `ready`,
  `seek()`, `duration`, `time`; `tallao-stage/remotion` (`TallaoStage`, `stageMetadata`) and the
  `hyperframes` attribute; examples for both. Pixel references per platform
  (`test/pixels/<platform>`), CI runs them on Linux and Windows and uploads the frames. The project
  site is a scroll-driven 3D story; the editor moved to `playground.html`.

- Release prep (2026-12-09): GitHub Pages workflow; the playground builds with a relative base and
  its scenes' files; a third example (`stream-table`); CI runs `pnpm test:render` on Windows.

- Recording and agents (2026-12-09): Mediabunny instead of mp4-muxer; DevTools capture (about 14%
  faster); `pnpm test:render` (pixel references, MP4 read back); `hint` on problems; MCP server
  `tallao-stage-mcp`.

- Format (2026-12-09): groups (`group` actor, `parent`), `path`, `table` and `icon` actors,
  repeating steps (`repeat`), and format migrations (`migrateScene`). Schema updated.

- Embedding (2026-12-09): compiled package in `dist/lib`; `deeplink` (`#t=`, `#chapter=`); "Show
  final state" with reduced motion; `<tallao-stage shadow>`; an `<img>` child is the poster;
  `frame --at end`.

- For pages (2026-12-09): the stage scales with CSS (`100cqw`) before it is measured, so the
  server's HTML shows the whole scene, not a full-size corner; `safeSrc` accepts a site path as the
  base (`/scenes/cache/`), so a page can serve a scene's audio and images next to it.

- Kitsuden look (2026-12-09): `themes/kitsuden.css` with the landing's colours and Geist + Geist
  Mono (OFL texts included); `render`/`frame --css <file>` loads a stylesheet into the recorder.

- Quiz (2026-12-09): `quiz` in a scene (2–6 options, the right index, an explanation, `see` to go
  back to a moment), validated with paths. `Quiz` component with native radios, Check, Try again,
  a score, and "See why at m:ss" that seeks and focuses the stage. `progressKey` on the Player (or
  `progress-key` on the element) keeps answers and the furthest second watched in localStorage
  only; `readProgress`, `writeProgress`, `allProgress`, `clearProgress` exported. The player's
  controls wrap on narrow players so the scrubber keeps a full row.

- Narration (2026-12-09): `audio` on a scene or a variant (a file next to the scene or https). The
  player plays it in step: it is the clock while it plays, the picture waits while it buffers,
  seeking and the new speed button (0.75×–2×) move it, M or the new button mutes, autoplay starts
  muted. `render` muxes the scene's audio by default (`--no-audio` to skip). The cache example has a
  synthetic voice (Windows SAPI) to show it; replace it with a real one.

- Params (2026-12-09): a scene may declare controls (`range`, `toggle`, `choice`) and `values`
  worked out from them; any prop may be `{ "=": "expression" }` and a step may play only `when` an
  expression is true. Expressions use a parser of their own (no `eval`), reach no object or page,
  and are checked by `validateScene` (unknown names, syntax, reserved words, values that read
  later values). `evaluate(scene, t, params)` stays pure. The Player draws the controls under the
  stage (`Params` also exported on its own); `<tallao-stage params='{…}'>`; CLI `--param name=value`,
  typed and range-checked. Box `fill`. Example `scenes/cache-params.json`; the playground picks it.

- Scene format v1 (`size`, `duration`, `theme`, `actors`, `steps`, `captions`, `chapters`,
  `variants`) with `validateScene`, which reports unknown keys, types, ids and eases, overlapping
  steps, steps past the end and `after` cycles with their path, and validates every variant's cut.
- Steps: `after` another step, `stagger` across several actors, `id` for variants to retime.
- `evaluate(scene, t)`: numbers, number lists and colours interpolated; other values switch.
- Captions to SRT and VTT (`toSrt`, `toVtt`), cut to a range.
- Svelte 5 `Stage` and `Player`: scrubber with chapter marks, captions, transcript that seeks,
  keyboard, autoplay only on screen and never with reduced motion, pause when scrolled away.
- Actors `box`, `text`, `arrow`, `packet`, `code`, `terminal`, `image`, `camera`; `reveal` types
  text in; your own Svelte components as actors.
- Dark and light themes through `--stage-*` variables; Inter and JetBrains Mono bundled.
- `<tallao-stage>` custom element in one file (`dist/element/tallao-stage.js`).
- Playground with variant and theme switches; `element.html` demo.
- CLI `check`, `render`, `frame`, `captions`: MP4 through WebCodecs (H.264/VP9 + AAC/Opus),
  `--variant`, `--audio`, `--captions`, `--from/--to`, `--frames`, `--workers` (parallel browsers),
  `--actors`, `--json`.
- Security audit (2026-12-08, quick profile, report in ~/security-audit-skill/tallao-stage/run-1):
  `background` accepts colours and gradients only and the Text `align` a fixed list, so a scene
  cannot add CSS declarations or `url()` requests; image paths must stay inside the scene's folder;
  the render server answers only its own pages (a per-run token) and closes Vite's
  `/__open-in-editor`; scene text is printed to the terminal with control characters escaped and
  variant names follow the id pattern; caption text cannot forge subtitle cues; the element
  refuses a declared oversize scene before reading it and resolves images after redirects.
- Player: clicking the picture plays and pauses (a pause for mouse users when `controls` is off),
  pressed states, 44px targets on touch screens, a scrubber track with 3:1 contrast.
- JSON Schema `schema/scene.v1.json`, `llms.txt`, `skills/tallao-stage/SKILL.md`, CI workflow.
- Example scene `scenes/request-rls.json` with a portrait cut; `examples/custom-actor`.
