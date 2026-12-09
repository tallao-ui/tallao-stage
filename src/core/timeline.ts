// What the stage looks like at second t. A pure function of (scene, t, params): no clock, no DOM.
// The player calls it every animation frame; the recorder calls it once per video frame, so the
// same scene and params give the same pixels however fast the machine is.
import { EASES } from "./ease.ts";
import { plays, resolveValue, scopeOf, type Scalar } from "./params.ts";
import { MIN_REPEAT, resolveSteps, type Props, type ResolvedStep, type Scene, type Value } from "./scene.ts";

const resolved = new WeakMap<Scene, ResolvedStep[]>();
const scopes = new WeakMap<Scene, { key: string; scope: Record<string, Scalar> }>();

/**
 * The props of every actor at second `t`. `params` are the reader's settings (missing ones take
 * their default); expressions in props and `when` on steps are worked out with them.
 */
export function evaluate(scene: Scene, t: number, params?: Record<string, unknown>): Record<string, Props> {
  const time = Math.min(Math.max(t, 0), scene.duration);
  const scope = scopeFor(scene, params);
  const state: Record<string, Props> = {};
  for (const actor of scene.actors) {
    const props: Props = {};
    for (const [key, v] of Object.entries(actor.props)) if (key !== "__proto__") props[key] = resolveValue(v, scope) as Value;
    state[actor.id] = props;
  }

  for (const step of stepsOf(scene)) {
    if (step.at > time) break;
    if (!plays(step.when, scope)) continue;
    const start = step.repeat ? lastStart(step, time, scene.duration, scope) : step.at;
    const p = step.dur === 0 ? 1 : Math.min(1, (time - start) / step.dur);
    const k = EASES[step.ease](p);
    const props = state[step.actor];
    if (!props) continue;
    for (const [key, to] of Object.entries(step.to)) if (key !== "__proto__") props[key] = mix(props[key], resolveValue(to, scope) as Value, k);
  }
  return state;
}

/** The params and values of a scene for these settings; the last one is kept, since it rarely changes. */
export function scopeFor(scene: Scene, params?: Record<string, unknown>): Record<string, Scalar> {
  if (!scene.params && !scene.values) return {};
  const key = JSON.stringify(params ?? {});
  const hit = scopes.get(scene);
  if (hit && hit.key === key) return hit.scope;
  const scope = scopeOf(scene, params);
  scopes.set(scene, { key, scope });
  return scope;
}

export function captionAt(scene: Scene, t: number): string | null {
  for (const c of scene.captions ?? []) if (t >= c.at && t < c.until) return c.text;
  return null;
}

/** Interpolates numbers, same-length number lists and #rgb/#rrggbb colours; anything else switches. */
export function mix(from: Value | undefined, to: Value, k: number): Value {
  if (typeof from === "number" && typeof to === "number") return from + (to - from) * k;
  if (isNumbers(from) && isNumbers(to) && from.length === to.length) return from.map((f, i) => f + (to[i]! - f) * k);
  if (typeof from === "string" && typeof to === "string") {
    const a = hex(from);
    const b = hex(to);
    if (a && b) return toHex(a.map((x, i) => x + (b[i]! - x) * k));
  }
  return to;
}

/**
 * The latest restart of a repeating step at or before `time`: only that one is applied, from the
 * props the actor had before the step, so each restart begins from the same place.
 */
function lastStart(step: ResolvedStep, time: number, duration: number, scope: Record<string, Scalar>): number {
  const raw = Number(resolveValue(step.repeat!.every, scope));
  const every = Number.isFinite(raw) ? Math.max(MIN_REPEAT, raw) : MIN_REPEAT;
  const until = Math.min(step.repeat!.until ?? duration, duration);
  const last = Math.max(step.at, Math.min(time, until));
  return step.at + Math.floor((last - step.at) / every + 1e-9) * every;
}

function stepsOf(scene: Scene): ResolvedStep[] {
  let steps = resolved.get(scene);
  if (!steps) {
    steps = resolveSteps(scene).steps;
    resolved.set(scene, steps);
  }
  return steps;
}

function isNumbers(v: Value | undefined): v is number[] {
  return Array.isArray(v) && v.every((x) => typeof x === "number");
}

function hex(s: string): number[] | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if (!m) return null;
  const h = m[1]!.length === 3 ? [...m[1]!].map((c) => c + c).join("") : m[1]!;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

function toHex(rgb: number[]): string {
  return "#" + rgb.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, "0")).join("");
}
