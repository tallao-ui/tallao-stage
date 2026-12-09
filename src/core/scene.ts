// The scene format: plain JSON, so a person or a coding agent can write it and a tool can check it.
//
//   size      the stage in logical pixels (even numbers: video encoders need them)
//   duration  seconds
//   theme     "dark" (default) or "light"
//   actors    things on the stage: a type the player knows and its starting props
//   steps     "from second `at` (or `at` seconds after step `after` ends), over `dur` seconds, move
//             these props of this actor (or these actors, `stagger` seconds apart) `to` these values"
//   captions  text shown from `at` until `until`; the player shows them, the recorder exports them
//   chapters  named points in time, shown on the scrubber and in the transcript
//   variants  other sizes of the same scene (a 9:16 cut for Reels): a size, start props per actor
//             and new timing or targets for steps that have an `id`
//
// Numbers, number arrays of the same length and #rrggbb colours are interpolated. Any other value
// (text, booleans, string lists) switches when its step starts. Two steps may not change the same
// prop of the same actor at the same time: validateScene reports it, so the result never depends on
// the order steps happen to be written in.
//
//   audio     the voice-over: a path inside the scene's folder or an https URL; the player plays it
//             in step with the timeline and the recorder muxes it (a variant may have its own)
//   quiz      questions about the lesson: options, the right one, why, and a moment to go back to
//   params    controls the reader can change (range, toggle, choice), each with a default
//   values    numbers or texts worked out from params: "latency": "20 + traffic * 0.4"
//   A prop may be { "=": "expression" } to take its value from them, and a step with `when` plays
//   only when its expression is true. See params.ts and expr.ts.
import { EASES, DEFAULT_EASE, isEase, type EaseName } from "./ease.ts";
import { hintFor } from "./hint.ts";
import { CURRENT_VERSION, migrateScene } from "./migrate.ts";
import { checkExpr, checkParams, isComputed, type Computed, type Param } from "./params.ts";

export type Value = number | string | boolean | null | number[] | string[];
/** Props as actors receive them: every expression already worked out. */
export type Props = Record<string, Value>;
/** Props as a scene writes them: a value, or { "=": "expression" }. */
export type SceneProps = Record<string, Value | Computed>;

export interface Actor {
  id: string;
  type: string;
  /** id of a `group` actor declared earlier: this actor's x, y are inside it and move with it */
  parent?: string;
  props: SceneProps;
}

/** A step that starts again every `every` seconds (a number or an expression) until `until`. */
export interface Repeat {
  every: number | Computed;
  until?: number;
}

export interface Step {
  id?: string;
  at?: number;
  after?: string;
  dur?: number;
  ease?: EaseName;
  actor: string | string[];
  stagger?: number;
  when?: string;
  repeat?: Repeat;
  to: SceneProps;
}

export interface Caption {
  at: number;
  until: number;
  text: string;
}

export interface Chapter {
  at: number;
  title: string;
}

export interface Question {
  question: string;
  options: string[];
  /** index of the right option */
  answer: number;
  /** shown after an answer, right or wrong */
  explain?: string;
  /** second of the scene that shows why ("see why at 0:42") */
  see?: number;
}

export interface Variant {
  size: { w: number; h: number };
  audio?: string;
  actors?: Record<string, SceneProps>;
  steps?: Record<string, { at?: number; dur?: number; to?: SceneProps }>;
}

export interface Scene {
  $schema?: string;
  version: 1;
  title?: string;
  size: { w: number; h: number };
  duration: number;
  theme?: "dark" | "light";
  background?: string;
  audio?: string;
  params?: Record<string, Param>;
  values?: Record<string, string>;
  actors: Actor[];
  steps: Step[];
  captions?: Caption[];
  chapters?: Chapter[];
  quiz?: Question[];
  variants?: Record<string, Variant>;
}

/** A step after `after` and `stagger` are worked out: one actor, an absolute start. */
export interface ResolvedStep {
  at: number;
  dur: number;
  ease: EaseName;
  actor: string;
  to: SceneProps;
  when?: string;
  repeat?: Repeat;
  index: number;
}

export interface Problem {
  path: string;
  message: string;
  /** a likely fix, such as `did you mean "server"?` */
  hint?: string;
}
type Bad = (path: string, message: string, hint?: string) => void;

export type Checked = { ok: true; scene: Scene } | { ok: false; problems: Problem[] };

export const SCENE_KEYS = [
  "$schema", "version", "title", "size", "duration", "theme", "background", "audio",
  "params", "values", "actors", "steps", "captions", "chapters", "quiz", "variants",
] as const;
export const STEP_KEYS = ["id", "at", "after", "dur", "ease", "actor", "stagger", "when", "repeat", "to"] as const;
export const ACTOR_KEYS = ["id", "type", "parent", "props"] as const;
/** The shortest gap a repeat may have, so a param set to 0 cannot ask for endless restarts. */
export const MIN_REPEAT = 0.05;
const ID = /^[A-Za-z][\w-]*$/;
const EPS = 1e-9;

// Functions a background may use: colours and gradients of colours. No url(), image-set(), var()
// or anything else that could fetch, and no ";" or ":" that could start another declaration.
const BACKGROUND_FUNCTIONS = new Set([
  "rgb", "rgba", "hsl", "hsla", "oklch", "oklab", "lab", "lch",
  "linear-gradient", "radial-gradient", "conic-gradient",
  "repeating-linear-gradient", "repeating-radial-gradient", "repeating-conic-gradient",
]);

/** A scene background: a CSS colour or a gradient of colours, nothing that reaches outside. */
export function isBackground(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 400 || !/^[#\w\s.,%()+\-/]*$/.test(value)) return false;
  for (const [, name] of value.matchAll(/([a-z-]+)\s*\(/gi)) if (!BACKGROUND_FUNCTIONS.has(name!.toLowerCase())) return false;
  return true;
}

const AUDIO_EXT = /\.(wav|mp3|m4a|aac|ogg|oga|opus|webm|flac)(\?[^#]*)?$/i;
/** A voice-over source: https, or a relative path that stays inside the scene's folder. */
export function isAudioSrc(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 500 || !AUDIO_EXT.test(value)) return false;
  if (/^https:\/\//i.test(value)) return true;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || /^[/\\]/.test(value)) return false;
  return !/(^|[/\\])\.\.([/\\]|$)/.test(value);
}

/** Checks a parsed scene. `actorTypes`, when given, is the list of types the player can draw. */
export function validateScene(raw: unknown, actorTypes?: readonly string[]): Checked {
  const problems: Problem[] = [];
  const bad: Bad = (path, message, hint) => void problems.push(hint ? { path, message, hint } : { path, message });

  if (!isObject(raw)) return { ok: false, problems: [{ path: "", message: "a scene is a JSON object" }] };
  let input: Record<string, unknown> = raw;
  if (input.version !== CURRENT_VERSION) {
    const moved = migrateScene(input);
    if (!moved.ok) return { ok: false, problems: [{ path: "version", message: moved.message }] };
    input = moved.scene;
  }
  unknownKeys(input, SCENE_KEYS, "", bad);
  if (input.title !== undefined && typeof input.title !== "string") bad("title", "must be text");
  if (input.background !== undefined && !isBackground(input.background))
    bad("background", "must be a CSS colour or gradient (no url(), var() or ;)");
  if (input.audio !== undefined && !isAudioSrc(input.audio))
    bad("audio", "must be an audio file (wav, mp3, m4a, ogg, opus, webm, flac) inside the scene's folder, or an https URL");
  if (input.theme !== undefined && input.theme !== "dark" && input.theme !== "light") bad("theme", 'must be "dark" or "light"');
  checkSize(input.size, "size", bad);

  const duration = input.duration;
  const durationOk = typeof duration === "number" && Number.isFinite(duration) && duration > 0 && duration <= 3600;
  if (!durationOk) bad("duration", "must be seconds, more than 0 and at most 3600");

  // the names expressions may read: params, then values in order
  const known = checkParams(input.params, input.values, bad);
  const props = (v: unknown, path: string) => checkProps(v, path, bad, known);

  const ids = new Set<string>();
  const types = new Map<string, unknown>();
  let cameras = 0;
  if (!Array.isArray(input.actors)) bad("actors", "must be a list");
  else
    input.actors.forEach((actor, i) => {
      const at = `actors[${i}]`;
      if (!isObject(actor)) return bad(at, "must be { id, type, props }");
      unknownKeys(actor, ACTOR_KEYS, at, bad);
      if (actor.parent !== undefined) {
        // a parent declared earlier: no cycles, and the stage can draw in one pass
        if (typeof actor.parent !== "string" || !ids.has(actor.parent))
          bad(`${at}.parent`, "must be the id of a group declared earlier", hintFor(actor.parent, [...types].filter(([, t]) => t === "group").map(([id]) => id)));
        else if (types.get(actor.parent) !== "group")
          bad(`${at}.parent`, `"${actor.parent}" is not a group`, hintFor(actor.parent, [...types].filter(([, t]) => t === "group").map(([id]) => id)));
        if (actor.type === "camera") bad(`${at}.parent`, "the camera frames the whole stage; it cannot be inside a group");
      }
      if (typeof actor.id !== "string" || !ID.test(actor.id)) bad(`${at}.id`, "must start with a letter and use letters, digits, _ or -");
      else if (ids.has(actor.id)) bad(`${at}.id`, `"${actor.id}" is used twice`);
      else {
        ids.add(actor.id);
        types.set(actor.id, actor.type);
      }
      if (typeof actor.type !== "string") bad(`${at}.type`, "must be text");
      else if (actorTypes && !actorTypes.includes(actor.type))
        bad(`${at}.type`, `unknown type "${actor.type}"; known: ${actorTypes.join(", ")}`, hintFor(actor.type, actorTypes));
      if (actor.type === "camera" && ++cameras === 2) bad(`${at}.type`, "a scene has at most one camera");
      props(actor.props, `${at}.props`);
    });

  const stepIds = new Set<string>();
  if (!Array.isArray(input.steps)) bad("steps", "must be a list");
  else
    input.steps.forEach((step, i) => {
      const at = `steps[${i}]`;
      if (!isObject(step)) return bad(at, "must be { at, dur, actor, to }");
      unknownKeys(step, STEP_KEYS, at, bad);
      if (step.id !== undefined) {
        if (typeof step.id !== "string" || !ID.test(step.id)) bad(`${at}.id`, "must start with a letter and use letters, digits, _ or -");
        else if (stepIds.has(step.id)) bad(`${at}.id`, `"${step.id}" is used twice`);
        else stepIds.add(step.id);
      }
      if (step.at === undefined && step.after === undefined) bad(`${at}.at`, "is needed (or `after` a step id)");
      if (step.at !== undefined && !seconds(step.at)) bad(`${at}.at`, "must be seconds, 0 or more");
      if (step.after !== undefined && typeof step.after !== "string") bad(`${at}.after`, "must be a step id");
      if (step.dur !== undefined && !seconds(step.dur)) bad(`${at}.dur`, "must be seconds, 0 or more");
      if (step.stagger !== undefined && !seconds(step.stagger)) bad(`${at}.stagger`, "must be seconds, 0 or more");
      if (step.ease !== undefined && !isEase(step.ease))
        bad(`${at}.ease`, `unknown ease; known: ${Object.keys(EASES).join(", ")}`, hintFor(step.ease, Object.keys(EASES)));
      const targets = typeof step.actor === "string" ? [step.actor] : step.actor;
      if (!Array.isArray(targets) || targets.length === 0 || !targets.every((t) => typeof t === "string"))
        bad(`${at}.actor`, "must be an actor id or a list of them");
      else for (const t of targets) if (!ids.has(t)) bad(`${at}.actor`, `no actor "${t}"`, hintFor(t, ids));
      if (step.when !== undefined) {
        if (typeof step.when !== "string") bad(`${at}.when`, "must be an expression (text)");
        else checkExpr(step.when, `${at}.when`, known, bad);
      }
      if (step.repeat !== undefined) {
        const r = step.repeat;
        if (!isObject(r)) bad(`${at}.repeat`, 'must be { every, until? }');
        else {
          unknownKeys(r, ["every", "until"], `${at}.repeat`, bad);
          if (isComputed(r.every)) checkExpr(r.every["="], `${at}.repeat.every`, known, bad);
          else if (typeof r.every !== "number" || !Number.isFinite(r.every) || r.every < MIN_REPEAT)
            bad(`${at}.repeat.every`, `must be seconds, at least ${MIN_REPEAT}, or { "=": "expression" }`);
          if (r.until !== undefined && !seconds(r.until)) bad(`${at}.repeat.until`, "must be seconds, 0 or more");
          if (r.until !== undefined && seconds(r.until) && seconds(step.at) && step.after === undefined && r.until < step.at)
            bad(`${at}.repeat.until`, "must not come before the step starts");
        }
      }
      props(step.to, `${at}.to`);
    });

  checkTimed(input.captions, "captions", durationOk ? (duration as number) : Infinity, bad, (c, at) => {
    if (typeof c.text !== "string" || !c.text.trim()) bad(`${at}.text`, "must be text");
    unknownKeys(c, ["at", "until", "text"], at, bad);
    const ok = typeof c.until === "number" && typeof c.at === "number" && c.until > c.at &&
      (!durationOk || c.until <= (duration as number) + EPS);
    if (!ok) bad(at, "needs at < until <= duration");
  });
  checkTimed(input.chapters, "chapters", durationOk ? (duration as number) : Infinity, bad, (c, at) => {
    if (typeof c.title !== "string" || !c.title.trim()) bad(`${at}.title`, "must be text");
    unknownKeys(c, ["at", "title"], at, bad);
  });

  if (input.quiz !== undefined) {
    if (!Array.isArray(input.quiz) || input.quiz.length > 20) bad("quiz", "must be a list of at most 20 questions");
    else
      input.quiz.forEach((q, i) => {
        const at = `quiz[${i}]`;
        if (!isObject(q)) return bad(at, "must be { question, options, answer, explain?, see? }");
        unknownKeys(q, ["question", "options", "answer", "explain", "see"], at, bad);
        if (typeof q.question !== "string" || !q.question.trim() || q.question.length > 300) bad(`${at}.question`, "must be text of at most 300 characters");
        const opts = q.options;
        const optsOk = Array.isArray(opts) && opts.length >= 2 && opts.length <= 6 && opts.every((o) => typeof o === "string" && o.trim() !== "" && o.length <= 200);
        if (!optsOk) bad(`${at}.options`, "must be 2 to 6 texts of at most 200 characters");
        else if (new Set(opts).size !== opts.length) bad(`${at}.options`, "has the same option twice");
        if (!Number.isInteger(q.answer) || (optsOk && ((q.answer as number) < 0 || (q.answer as number) >= opts.length)))
          bad(`${at}.answer`, "must be the index of the right option, from 0");
        if (q.explain !== undefined && (typeof q.explain !== "string" || q.explain.length > 600)) bad(`${at}.explain`, "must be text of at most 600 characters");
        if (q.see !== undefined && (!seconds(q.see) || (durationOk && (q.see as number) > (duration as number))))
          bad(`${at}.see`, "must be seconds within the scene");
      });
  }

  // timing needs a sound structure first
  if (!problems.length) {
    const scene = input as unknown as Scene;
    const { steps, problems: timing } = resolveSteps(scene);
    problems.push(...timing);
    if (!timing.length) checkTiming(steps, scene.duration, bad);
  }

  if (input.variants !== undefined) {
    if (!isObject(input.variants)) bad("variants", "must be an object of named variants");
    else
      for (const [name, variant] of Object.entries(input.variants)) {
        const at = `variants.${name}`;
        if (!ID.test(name)) {
          bad("variants", "variant names must start with a letter and use letters, digits, _ or -");
          continue;
        }
        if (!isObject(variant)) {
          bad(at, "must be { size, actors?, steps? }");
          continue;
        }
        unknownKeys(variant, ["size", "audio", "actors", "steps"], at, bad);
        if (variant.audio !== undefined && !isAudioSrc(variant.audio)) bad(`${at}.audio`, "must be an audio file inside the scene's folder, or an https URL");
        checkSize(variant.size, `${at}.size`, bad);
        if (variant.actors !== undefined) {
          if (!isObject(variant.actors)) bad(`${at}.actors`, "must map actor ids to props");
          else
            for (const [id, start] of Object.entries(variant.actors)) {
              if (!ids.has(id)) bad(`${at}.actors.${id}`, `no actor "${id}"`, hintFor(id, ids));
              props(start, `${at}.actors.${id}`);
            }
        }
        if (variant.steps !== undefined) {
          if (!isObject(variant.steps)) bad(`${at}.steps`, "must map step ids to { at?, dur?, to? }");
          else
            for (const [id, over] of Object.entries(variant.steps)) {
              const p = `${at}.steps.${id}`;
              if (!stepIds.has(id)) bad(p, `no step with id "${id}"`, hintFor(id, stepIds));
              if (!isObject(over)) {
                bad(p, "must be { at?, dur?, to? }");
                continue;
              }
              unknownKeys(over, ["at", "dur", "to"], p, bad);
              if (over.at !== undefined && !seconds(over.at)) bad(`${p}.at`, "must be seconds, 0 or more");
              if (over.dur !== undefined && !seconds(over.dur)) bad(`${p}.dur`, "must be seconds, 0 or more");
              if (over.to !== undefined) props(over.to, `${p}.to`);
            }
        }
        // the cut itself must hold together too
        if (!problems.length) {
          const cut = validateScene(applyVariant(input as unknown as Scene, name), actorTypes);
          if (!cut.ok) for (const p of cut.problems) bad(`${at}: ${p.path}`, p.message, p.hint);
        }
      }
  }

  return problems.length ? { ok: false, problems } : { ok: true, scene: input as unknown as Scene };
}

/** The scene as one of its variants: its size, its start props and its step overrides. */
export function applyVariant(scene: Scene, name: string): Scene {
  const variant = scene.variants?.[name];
  if (!variant) throw new Error(`no variant "${name}"; known: ${Object.keys(scene.variants ?? {}).join(", ") || "none"}`);
  const { variants: _drop, ...rest } = scene;
  return {
    ...rest,
    size: { ...variant.size },
    ...(variant.audio !== undefined && { audio: variant.audio }),
    actors: scene.actors.map((a) => ({ ...a, props: { ...a.props, ...variant.actors?.[a.id] } })),
    steps: scene.steps.map((s) => {
      const over = s.id ? variant.steps?.[s.id] : undefined;
      if (!over) return s;
      return { ...s, ...(over.at !== undefined && { at: over.at }), ...(over.dur !== undefined && { dur: over.dur }), to: { ...s.to, ...over.to } };
    }),
  };
}

/** Works out `after` and `stagger`: one entry per actor a step moves, with its absolute start. */
export function resolveSteps(scene: Scene): { steps: ResolvedStep[]; problems: Problem[] } {
  const problems: Problem[] = [];
  const byId = new Map<string, number>();
  scene.steps.forEach((s, i) => s.id && byId.set(s.id, i));
  const starts = new Map<number, number>();
  const targets = (s: Step) => (typeof s.actor === "string" ? [s.actor] : s.actor);
  const end = (i: number, start: number) => {
    const s = scene.steps[i]!;
    return start + (s.stagger ?? 0) * (targets(s).length - 1) + (s.dur ?? 0);
  };

  const startOf = (i: number, stack: number[]): number => {
    const known = starts.get(i);
    if (known !== undefined) return known;
    const s = scene.steps[i]!;
    let start = s.at ?? 0;
    if (s.after !== undefined) {
      const j = byId.get(s.after);
      if (j === undefined) {
        const hint = hintFor(s.after, byId.keys());
        problems.push({ path: `steps[${i}].after`, message: `no step with id "${s.after}"`, ...(hint && { hint }) });
        return NaN;
      }
      if (stack.includes(j)) {
        problems.push({ path: `steps[${i}].after`, message: "steps wait for each other in a circle" });
        return NaN;
      }
      start += end(j, startOf(j, [...stack, i]));
    }
    starts.set(i, start);
    return start;
  };

  const steps: ResolvedStep[] = [];
  scene.steps.forEach((s, i) => {
    const start = startOf(i, [i]);
    if (Number.isNaN(start)) return;
    targets(s).forEach((actor, k) =>
      steps.push({
        at: start + k * (s.stagger ?? 0), dur: s.dur ?? 0, ease: s.ease ?? DEFAULT_EASE, actor, to: s.to,
        ...(s.when !== undefined && { when: s.when }), ...(s.repeat !== undefined && { repeat: s.repeat }), index: i,
      }),
    );
  });
  steps.sort((a, b) => a.at - b.at || a.index - b.index);
  return { steps, problems };
}

/** Last moment any step is still moving. */
export function lastStepEnd(scene: Scene): number {
  return resolveSteps(scene).steps.reduce((m, s) => Math.max(m, s.at + s.dur), 0);
}

function checkTiming(steps: ResolvedStep[], duration: number, bad: Bad) {
  const busy = new Map<string, ResolvedStep[]>();
  const reported = new Set<string>();
  // a repeating step holds its props from its start until its last restart ends
  const end = (s: ResolvedStep) => (s.repeat ? Math.max(s.at, Math.min(s.repeat.until ?? duration, duration)) : s.at) + s.dur;
  for (const s of steps) {
    if (!s.repeat && s.at + s.dur > duration + EPS && !reported.has(`end${s.index}`)) {
      reported.add(`end${s.index}`);
      bad(`steps[${s.index}]`, `ends at ${round(s.at + s.dur)}s, after the scene's ${duration}s`);
    }
    for (const key of Object.keys(s.to)) {
      const slot = `${s.actor}.${key}`;
      const list = busy.get(slot) ?? [];
      for (const o of list)
        // steps with `when` may be alternatives (hit or miss): an overlap there cannot be proved
        if (s.when === undefined && o.when === undefined && s.at < end(o) - EPS && o.at < end(s) - EPS && !reported.has(`${slot}${o.index}${s.index}`)) {
          reported.add(`${slot}${o.index}${s.index}`);
          bad(`steps[${s.index}]`, `changes ${slot} while steps[${o.index}] is still changing it`);
        }
      list.push(s);
      busy.set(slot, list);
    }
  }
}

function checkTimed(
  list: unknown,
  path: string,
  duration: number,
  bad: Bad,
  each: (item: Record<string, unknown>, at: string) => void,
) {
  if (list === undefined) return;
  if (!Array.isArray(list)) return bad(path, "must be a list");
  list.forEach((item, i) => {
    const at = `${path}[${i}]`;
    if (!isObject(item)) return bad(at, "must be an object");
    if (!seconds(item.at) || (item.at as number) > duration + EPS) bad(`${at}.at`, "must be seconds within the scene");
    each(item, at);
  });
}

function checkSize(size: unknown, path: string, bad: Bad) {
  if (!isObject(size)) return bad(path, "must be { w, h }");
  unknownKeys(size, ["w", "h"], path, bad);
  for (const k of ["w", "h"] as const) {
    const v = size[k];
    if (!Number.isInteger(v) || (v as number) < 2 || (v as number) > 4096 || (v as number) % 2 !== 0)
      bad(`${path}.${k}`, "must be an even whole number from 2 to 4096");
  }
}

function checkProps(props: unknown, path: string, bad: Bad, known: Set<string>): boolean {
  if (!isObject(props)) {
    bad(path, "must be an object of props");
    return false;
  }
  let ok = true;
  for (const [key, value] of Object.entries(props)) {
    if (isComputed(value)) {
      ok = checkExpr(value["="], `${path}.${key}`, known, bad) && ok;
      continue;
    }
    if (!isValue(value)) {
      bad(`${path}.${key}`, 'must be a number, text, true/false, null, a list of numbers or of texts, or { "=": "expression" }');
      ok = false;
    }
  }
  return ok;
}

function unknownKeys(obj: Record<string, unknown>, known: readonly string[], path: string, bad: Bad) {
  for (const key of Object.keys(obj)) if (!known.includes(key)) bad(path ? `${path}.${key}` : key, "unknown key", hintFor(key, known));
}

function isValue(v: unknown): v is Value {
  if (v === null || typeof v === "string" || typeof v === "boolean") return true;
  if (typeof v === "number") return Number.isFinite(v);
  if (!Array.isArray(v)) return false;
  return v.every((x) => typeof x === "number" && Number.isFinite(x)) || v.every((x) => typeof x === "string");
}

function seconds(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 3600;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function round(n: number) {
  return Math.round(n * 1000) / 1000;
}
