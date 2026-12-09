# tallao stage

Scenes written as data that play in the browser and record to video, frame by frame.

A scene is a JSON file: actors on a stage and steps that move their props over time. The same file
plays as an interactive explainer on a web page and records to an MP4 for YouTube, or to a 9:16 cut
for Reels and Shorts. Every frame is computed from the scene and the time, never from a clock. A
coding agent can write a scene, and `tallao-stage check` tells it what is wrong.

Companion of the [tallao](https://github.com/tallao-ui/tallao) UI kit. Status: **0.1.0**, first
release. The plan is in [ROADMAP.md](ROADMAP.md).

## Try it

```sh
pnpm install
pnpm dev                                                   # playground: player + live JSON editor
pnpm scene:check scenes/request-rls.json                   # validate
pnpm render scenes/request-rls.json --workers 3 --captions # MP4 + .srt + .vtt in out/
pnpm render scenes/request-rls.json --variant portrait     # the 9:16 cut
```

The dev server's front page is the project site (the scroll drives a 3D scene);
`/playground.html` is the editor and `/element.html` shows `<tallao-stage>` in a plain page.
Published at <https://tallao-ui.github.io/tallao-stage/>.

## The CLI

```
tallao-stage check    <scene.json>                 validate; problems are printed with their path
tallao-stage render   <scene.json>                 record an MP4 (or PNG frames)
tallao-stage frame    <scene.json> --at <seconds>  one PNG, to look at a moment
tallao-stage captions <scene.json>                 the captions as .srt and .vtt
```

| option | |
|---|---|
| `--variant <name>` | one of the scene's variants (e.g. `portrait`) |
| `--param <name=value>` | set one of the scene's controls; repeat for more (`--param traffic=800 --param cache=true`) |
| `--out <file>` | output file (default `out/<scene>[-<variant>].mp4`) |
| `--fps <n>` | 1–120, default 30 |
| `--from <s> --to <s>` | record part of the scene (captions and audio are cut to match) |
| `--audio <file>` | voice-over (wav, mp3, m4a, ogg) muxed into the MP4; default: the scene's own `audio` |
| `--no-audio` | record without the scene's `audio` |
| `--captions` | also write `.srt` and `.vtt` next to the video |
| `--frames <dir>` | numbered PNGs instead of a video, for ffmpeg or an editor |
| `--workers <n>` | browsers capturing in parallel, 1–8, default 2 (3 ≈ 1.5× real time at 1080p) |
| `--actors <module>` | your own actor types (see below) |
| `--css <file>` | a stylesheet for the stage, so the video matches the page: `--css themes/kitsuden.css` |
| `--browser <name>` | `msedge`, `chrome` or `chromium`; `TALLAO_STAGE_BROWSER=<path>` for any other |
| `--json` | one JSON line with the result or the problems, for agents and scripts |

Recording uses the Chromium you already have (Edge on Windows, Chrome elsewhere) through Playwright,
with software raster and an sRGB profile, and encodes in that browser with WebCodecs: H.264 + AAC
(VP9/Opus where those are missing). No ffmpeg, no browser download. Two runs of the same scene give
the same frames to within a few antialiased pixels.

## A scene

```json
{
  "$schema": "./schema/scene.v1.json",
  "version": 1,
  "size": { "w": 1920, "h": 1080 },
  "duration": 4,
  "actors": [
    { "id": "api", "type": "box", "props": { "x": 120, "y": 420, "w": 300, "h": 180, "label": "API", "opacity": 0 } },
    { "id": "db", "type": "box", "props": { "x": 560, "y": 420, "w": 300, "h": 180, "label": "Postgres", "opacity": 0 } }
  ],
  "steps": [
    { "id": "in", "at": 0.5, "dur": 0.5, "ease": "outBack", "actor": ["api", "db"], "stagger": 0.2, "to": { "opacity": 1 } },
    { "after": "in", "at": 0.3, "dur": 0.3, "actor": "db", "to": { "highlight": 1 } }
  ],
  "captions": [{ "at": 0, "until": 4, "text": "The API asks Postgres." }],
  "chapters": [{ "at": 0, "title": "Start" }],
  "variants": {
    "portrait": { "size": { "w": 1080, "h": 1920 }, "actors": { "db": { "x": 120, "y": 800 } } }
  }
}
```

- **size** is the stage in logical pixels (even numbers). The player scales it; the recorder renders 1:1.
- **steps**: from second `at`, over `dur` seconds, move these props of this actor (or list, `stagger`
  seconds apart) `to` these values. With `after: "<step id>"`, `at` counts from the end of that step.
- Numbers, same-length number lists and `#rrggbb` colours are interpolated; text and booleans switch
  when the step starts. Two steps may not change the same prop of the same actor at the same time.
- **variants** are other cuts of the same scene: a size, start props per actor, and new `at`, `dur`
  or `to` for steps that have an `id`. Each cut is validated on its own.
- **theme**: `dark` (default) or `light`. Colours come from CSS variables (`--stage-bg`,
  `--stage-accent`, `--stage-font`, …) that a page can override, e.g. with tallao's `--ta-*` tokens.
  `themes/kitsuden.css` is Kitsuden's look (Geist, the landing's colours); load it on the page and
  pass it to `render --css` so the video matches.
- **audio** is the voice-over: a file inside the scene's folder or an https URL. The player plays it
  in step (while it plays it is the clock; seeking and speed move it) and the recorder muxes it.
  A variant may bring its own (`variants.es.audio`), e.g. another language.
- **quiz**: questions under the player, `{ question, options, answer, explain?, see? }` (`answer`
  is the index of the right option; `see` a second of the scene that shows why). Answers stay in
  the browser.
- **params** are controls the reader can change (see below). Any prop may be `{ "=": "expression" }`,
  and a step with `when` plays only when its expression is true.
- Unknown keys, types, ids and eases are errors, reported with their path
  (`steps[3].actor: no actor "ghost"`). `schema/scene.v1.json` gives editors autocomplete.

### Params: scenes the reader can play with

A scene can declare controls; the player draws them under the stage and redraws as they change,
playing or paused. `scenes/cache-params.json` is a full example.

```json
"params": {
  "traffic": { "kind": "range", "label": "Traffic", "min": 10, "max": 1000, "step": 10, "unit": "req/s", "default": 200 },
  "cache":   { "kind": "toggle", "label": "Cache", "default": false },
  "store":   { "kind": "choice", "label": "Database", "options": ["Postgres", "SQLite"], "default": "Postgres" }
},
"values": {
  "hit": "cache ? 0.8 : 0",
  "latency": "round(20 + traffic * (1 - hit) * 0.08)"
},
"actors": [
  { "id": "t", "type": "text", "props": { "x": 120, "y": 760, "text": { "=": "'Response time ' + latency + ' ms'" } } }
],
"steps": [
  { "at": 2.5, "dur": 0.6, "actor": "packet", "when": "not cache", "to": { "x": 1580 } }
]
```

- **values** are worked out in order from params and the values above them, so there are no circles.
- **Expressions** are parsed by tallao stage itself, never `eval`: numbers, `"text"`, names,
  `+ - * / %` (`+` joins text), `< <= > >= == !=`, `and or not`, `a ? b : c`, parentheses, and
  `round floor ceil abs min max clamp fixed`. Nothing can reach an object or the page. An unknown
  name is a validation error; dividing by zero gives 0.
- Steps with `when` may overlap (the hit path and the miss path); the validator checks only the
  overlaps it can prove.
- Everything is still a pure function: `evaluate(scene, t, params)`, so `render --param …` films
  any setting.

### Actors

| type | props |
|---|---|
| `box` | `x y w h label sub tone opacity scale highlight radius fill` (`fill`: a solid box, e.g. a bar) |
| `text` | `x y text size weight align color width opacity reveal font` |
| `arrow` | `from to progress dashed tone label opacity` |
| `packet` | `x y r label tone opacity` (x, y is its centre) |
| `code` | `x y w title lines size highlight opacity reveal` |
| `terminal` | `x y w h title lines size reveal opacity scale` (`$ ` starts a command) |
| `image` | `x y w h src alt fit radius opacity scale` (https, `data:image`, or a path inside the scene's folder: no `/x`, no `../`) |
| `path` | `d progress tone width dashed opacity`: any SVG path (commands and numbers only) that draws itself |
| `table` | `x y w columns rows reveal highlight tone opacity`: rows are texts with cells split by `\|`; `reveal` counts rows shown, `highlight` is a row index from 0 |
| `icon` | `name x y size tone opacity label` (x, y is its centre); the names are tallao's icon set |
| `group` | `x y scale rotate opacity`: draws nothing; actors with `"parent": "<group id>"` are placed inside it and move with it |
| `camera` | `x y zoom`: the point at the centre of the view; one per scene |
| `three` | `x y w h yaw pitch distance fov target layers explode highlight tone dots dotSpread dotTone grid src wireframe opacity`: a three.js view (see below) |

`reveal` (0..1) types text in. Tones: `accent`, `ok`, `danger`, `ink`, `dim`, `line`, or a CSS colour.

**Groups.** An actor with `"parent": "card"` is drawn inside the group `card`, declared earlier: its
`x, y` count from the group's `x, y`, which is also the pivot for the group's `scale` and `rotate`.
Groups can hold groups. The camera cannot be in one.

**Repeating steps.** `"repeat": { "every": 0.5, "until": 7 }` starts a step again every half second
until second 7 (default: the end); `every` may be an expression, such as `{ "=": "1 / rate" }`, and
is never less than 0.05 s. Each restart begins from the props the actor had before the step: a
packet flies again and again. For overlaps, the step holds its props from its start to its last
restart's end. `scenes/stream-table.json` shows groups, `path`, `table`, `icon` and `repeat`.

**Versions.** `version` goes up only together with a function in `src/core/migrate.ts` that turns a
scene of the previous version into the new one; `validateScene` runs those first, so old scenes keep
playing, and refuses a scene newer than the package with advice to update it.

### Your own actors

Any Svelte component that takes `{ p, size, base }` is an actor, so a lesson can show real tallao or
Kitsuden UI. See `examples/custom-actor/`:

```svelte
<Player {scene} actors={{ counter: Counter }} />
```

```sh
tallao-stage render examples/custom-actor/counter.json --actors examples/custom-actor/actors.js
```

**3D (`three`).** A three.js view drawn from props like any actor, so it is deterministic: no
render loop, one draw per frame. `layers` are labelled slabs stacked bottom to top, `explode`
(0..1) pulls them apart, `highlight` lights one (1-based). `yaw`, `pitch`, `distance`, `fov` and
`target` (`[x, y, z]`) place the camera. `dots` adds a seeded point field (up to 200 000) and `grid`
a floor grid. `src` loads a glTF/GLB model (same path rules as `image`); `explode` then moves its
top-level parts apart. `three` is an optional peer dependency (`pnpm add three`), loaded only when
a scene uses the actor. Example: `scenes/layers-3d.json`.

## On a page

**Svelte:**

```svelte
<script>
  import { Player } from "tallao-stage";
  import scene from "./scenes/request-rls.json";
</script>

<Player {scene} autoplay />
```

`Player` takes `scene`, `autoplay`, `loop`, `controls`, `transcript`, a bindable `time`, a bindable
`params` (the reader's settings), `actors`, `base`, `label`, `quiz` (show the scene's quiz, default
true) and `progressKey`: with it, the furthest second watched and the quiz answers are kept in this
browser's localStorage (never sent anywhere; `readProgress`, `allProgress`, `clearProgress` read
them back for a lesson list). `Quiz` is also exported on its own. `Params` draws a scene's controls on
their own, so a lesson page can put them beside its text, bound to the same object. Autoplay waits until the player is on screen, never runs with reduced motion,
and pauses when the player scrolls away; it always starts muted, since browsers block sound. Space
plays or pauses, arrows seek, Home and End jump, M mutes. A speed button (0.75×–2×) changes the
picture and the voice together.
Chapters are marks on the scrubber; the transcript lists chapters and captions and seeks on click.
`Stage` draws one moment (`scene`, `time`) with no clock; before it can measure its box it scales
with CSS, so server-rendered HTML already shows the whole scene. `deeplink` makes the player read
`#t=42`, `#t=1:05` or `#chapter=2` from the address. With reduced motion, a "Show final state" button
jumps to the end instead of playing.

The package ships compiled (`dist/lib`: JavaScript, `.d.ts`, `.svelte` files), so bundlers need no
TypeScript setup for it. Fonts are referenced with `new URL(…, import.meta.url)`, which Vite, Rollup
and webpack copy into the build.

**Any page (Astro, docs, Inti, plain HTML):** build with `pnpm build`, then

```html
<script type="module" src="/tallao-stage.js"></script>
<tallao-stage src="/scenes/request-rls.json" start="5" autoplay></tallao-stage>
<tallao-stage variant="portrait" loop controls="false" transcript="false" src="..."></tallao-stage>
<tallao-stage><script type="application/json">{ "version": 1, … }</script></tallao-stage>
<tallao-stage src="/scenes/cache-params.json" params='{"traffic": 800, "cache": true}'></tallao-stage>
<tallao-stage src="/scenes/cache-params.json" progress-key="learn/cache" quiz="false"></tallao-stage>
<tallao-stage src="/scenes/rls.json" shadow deeplink><img src="/scenes/rls.png" alt="…"></tallao-stage>
```

Children stay until the scene loads, so an `<img>` inside is the poster for readers without
JavaScript (make it with `tallao-stage frame scene.json --at end`). `shadow` draws the player in a
shadow root, out of reach of the page's CSS. `deeplink` reads `#t=` / `#chapter=` from the address.

One file (`dist/element/tallao-stage.js`, ~125 KB gzipped with both fonts). `start` sets the first
frame shown, so the page never shows an empty box. A scene that fails validation shows its first
problem in place of the stage. In Astro, put the element in a page and the script in the layout; it
needs no island.

**Remotion.** `tallao-stage/remotion` exports `TallaoStage`, a React component that seeks the
element to Remotion's current frame and holds the render (`delayRender`) until it is drawn, and
`stageMetadata(scene, fps, variant)` for `calculateMetadata`:

```tsx
import { Composition } from "remotion";
import { TallaoStage, stageMetadata } from "tallao-stage/remotion";
import scene from "./lesson.json";

<Composition id="lesson" component={TallaoStage} defaultProps={{ scene }} {...stageMetadata(scene, 30)} />
```

Remotion is licensed separately (companies may need a company license); it is an optional peer.
Example: `examples/remotion/index.html` (the Remotion Player in a page).

**HyperFrames.** Put the attribute `hyperframes` on the element inside a composition. It registers
with the runtime's `__hf.buildReady`, follows `hf-seek` (minus the clip's `data-start`) and makes the
renderer wait for each frame:

```html
<div data-composition-id="intro">
  <tallao-stage class="clip" data-start="2" src="lesson.json" hyperframes></tallao-stage>
</div>
```

Example: `examples/hyperframes/index.html`. The element's own API is behind both: `el.scene = {…}`,
`await el.ready`, `await el.seek(4.2)`, `el.duration`, and the `time` attribute.

## Agents

`llms.txt` has the whole format in one page; `skills/tallao-stage/SKILL.md` is a skill for coding
agents with the loop *write → check --json → frame → render*. A problem whose name is one typo away
carries a `hint` (`did you mean "server"?`).

An MCP server does the same without a shell (stdio, no extra dependencies):

```sh
claude mcp add tallao-stage -- npx tallao-stage-mcp
```

Tools: `check_scene` (a scene object or a file; problems with hints), `format_reference`
(`llms.txt`) and `render_frame` (a scene file, a second or `"end"`, optional `variant` and `params`;
returns the PNG).

## How it works

- `src/core`: the format, `validateScene`, `applyVariant`, `resolveSteps` and `evaluate(scene, t)`,
  pure functions with no DOM; captions to SRT/VTT.
- `src/player`: `Stage`, `Player`, the actors and the two fonts (Inter, JetBrains Mono, OFL).
- `src/element.svelte.ts`: `<tallao-stage>`.
- `src/render` + `bin/tallao-stage.mjs`: Vite serves `render.html` on 127.0.0.1 and answers only
  the pages this run opens (they carry a per-run token; anything else gets 403); Playwright opens
  it in N browsers at the scene's size; for each frame the CLI sets the time and takes a screenshot
  through DevTools (base64 PNG, handed on as it is), and a separate page encodes the frames in order
  with WebCodecs and writes the MP4 with Mediabunny.

## Development

```sh
pnpm test          # core, format, schema and MCP tests (node:test, types stripped)
pnpm test:render   # in Edge/Chrome: frames against test/pixels (with a tolerance) and an MP4 read back
pnpm test:render --update   # after an intended visual change; look at the PNGs before committing
pnpm check         # svelte-check over src, tests and examples
pnpm build         # playground site + dist/element + dist/lib (the compiled package)
```

## License

MIT. Inter and JetBrains Mono are under the SIL Open Font License (`src/fonts/OFL-*.txt`).
