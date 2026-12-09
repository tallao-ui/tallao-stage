// Params: the controls a scene offers (a traffic slider, a cache switch) and the values worked out
// from them. A prop written as { "=": "expression" } takes its value from them, and a step with
// `when` plays only when its expression is true. All of it stays a pure function of the scene,
// the time and the chosen params, so the recorder can film any setting.
//
//   "params": {
//     "traffic": { "kind": "range", "label": "Requests per second", "min": 10, "max": 1000, "step": 10, "default": 100 },
//     "cache":   { "kind": "toggle", "label": "Cache", "default": false },
//     "store":   { "kind": "choice", "label": "Database", "options": ["Postgres", "SQLite"], "default": "Postgres" }
//   },
//   "values": { "hit": "cache ? 0.9 : 0", "latency": "round(20 + traffic * (1 - hit) * 0.4)" }
import { hintFor } from "./hint.ts";
import { compile, names, run, ExprError, FUNCTIONS, type Expr, type Scalar } from "./expr.ts";

export type { Scalar } from "./expr.ts";

export interface RangeParam {
  kind: "range";
  label?: string;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  default: number;
}
export interface ToggleParam {
  kind: "toggle";
  label?: string;
  default: boolean;
}
export interface ChoiceParam {
  kind: "choice";
  label?: string;
  options: string[];
  default: string;
}
export type Param = RangeParam | ToggleParam | ChoiceParam;

/** A prop whose value comes from an expression. */
export interface Computed {
  "=": string;
}

export const isComputed = (v: unknown): v is Computed =>
  typeof v === "object" && v !== null && !Array.isArray(v) && Object.keys(v).length === 1 && typeof (v as Computed)["="] === "string";

const cache = new Map<string, Expr>();
/** Compiles once per source text; throws ExprError. */
export function expr(source: string): Expr {
  let e = cache.get(source);
  if (!e) {
    e = compile(source);
    if (cache.size > 2000) cache.clear();
    cache.set(source, e);
  }
  return e;
}

/** Names a param or value may not take: they mean something else in an expression. */
export const RESERVED = new Set(["true", "false", "and", "or", "not", ...Object.keys(FUNCTIONS)]);

interface WithParams {
  params?: Record<string, Param>;
  values?: Record<string, string>;
}

/** A param's value as the scene can use it: a range is clamped and snapped, a bad value is the default. */
export function paramValue(p: Param, given: unknown): Scalar {
  if (p.kind === "toggle") return typeof given === "boolean" ? given : p.default;
  if (p.kind === "choice") return typeof given === "string" && p.options.includes(given) ? given : p.default;
  let n = typeof given === "number" && Number.isFinite(given) ? given : typeof given === "string" && given.trim() !== "" && Number.isFinite(Number(given)) ? Number(given) : p.default;
  n = Math.min(p.max, Math.max(p.min, n));
  if (p.step && p.step > 0) n = Math.round((n - p.min) / p.step) * p.step + p.min;
  return Math.round(n * 1e9) / 1e9;
}

/** Every param (given or default) and every value, in the order the scene declares them. */
export function scopeOf(scene: WithParams, given: Record<string, unknown> = {}): Record<string, Scalar> {
  const scope: Record<string, Scalar> = Object.create(null);
  for (const [name, p] of Object.entries(scene.params ?? {})) scope[name] = paramValue(p, Object.prototype.hasOwnProperty.call(given, name) ? given[name] : undefined);
  for (const [name, source] of Object.entries(scene.values ?? {})) {
    try {
      scope[name] = run(expr(source), scope);
    } catch {
      scope[name] = 0;
    }
  }
  return scope;
}

/** The value of one prop: an expression is run, anything else is kept. */
export function resolveValue<V>(v: V | Computed, scope: Record<string, Scalar>): V | Scalar {
  if (!isComputed(v)) return v;
  try {
    return run(expr(v["="]), scope);
  } catch {
    return 0;
  }
}

/** Is a step's `when` true? A step without one always plays. */
export function plays(when: string | undefined, scope: Record<string, Scalar>): boolean {
  if (when === undefined) return true;
  try {
    const v = run(expr(when), scope);
    return typeof v === "string" ? v !== "" : typeof v === "number" ? v !== 0 : v;
  } catch {
    return false;
  }
}

type Bad = (path: string, message: string, hint?: string) => void;

/** Checks `params` and `values`; returns the names expressions may read. */
export function checkParams(params: unknown, values: unknown, bad: Bad): Set<string> {
  const known = new Set<string>();
  const NAME = /^[A-Za-z][A-Za-z0-9_]*$/;
  const nameOk = (name: string, at: string) => {
    if (!NAME.test(name)) return bad(at, "names start with a letter and use letters, digits or _"), false;
    if (RESERVED.has(name)) return bad(at, `"${name}" is a word expressions already use`), false;
    if (known.has(name)) return bad(at, `"${name}" is already a param`), false;
    return true;
  };
  const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

  if (params !== undefined) {
    if (!isObj(params)) bad("params", "must map names to { kind, label, default, … }");
    else
      for (const [name, p] of Object.entries(params)) {
        const at = `params.${name}`;
        if (!nameOk(name, at)) continue;
        if (!isObj(p)) {
          bad(at, "must be { kind, label, default, … }");
          continue;
        }
        if (p.label !== undefined && (typeof p.label !== "string" || p.label.length > 80)) bad(`${at}.label`, "must be text of at most 80 characters");
        const keys = (list: string[]) => {
          for (const k of Object.keys(p)) if (!list.includes(k)) bad(`${at}.${k}`, "unknown key", hintFor(k, list));
        };
        if (p.kind === "range") {
          keys(["kind", "label", "min", "max", "step", "unit", "default"]);
          const fin = (v: unknown) => typeof v === "number" && Number.isFinite(v);
          if (!fin(p.min) || !fin(p.max) || (p.min as number) >= (p.max as number)) bad(at, "a range needs numbers min < max");
          else if (!fin(p.default) || (p.default as number) < (p.min as number) || (p.default as number) > (p.max as number)) bad(`${at}.default`, "must be a number from min to max");
          if (p.step !== undefined && (!fin(p.step) || (p.step as number) <= 0)) bad(`${at}.step`, "must be a number above 0");
          if (p.unit !== undefined && (typeof p.unit !== "string" || p.unit.length > 12)) bad(`${at}.unit`, "must be text of at most 12 characters");
        } else if (p.kind === "toggle") {
          keys(["kind", "label", "default"]);
          if (typeof p.default !== "boolean") bad(`${at}.default`, "must be true or false");
        } else if (p.kind === "choice") {
          keys(["kind", "label", "options", "default"]);
          const opts = p.options;
          if (!Array.isArray(opts) || opts.length < 2 || opts.length > 12 || !opts.every((o) => typeof o === "string" && o.length > 0 && o.length <= 40))
            bad(`${at}.options`, "must be 2 to 12 texts of at most 40 characters");
          else if (typeof p.default !== "string" || !opts.includes(p.default)) bad(`${at}.default`, "must be one of the options");
        } else bad(`${at}.kind`, 'must be "range", "toggle" or "choice"');
        known.add(name);
      }
  }

  if (values !== undefined) {
    if (!isObj(values)) bad("values", "must map names to expressions");
    else
      for (const [name, source] of Object.entries(values)) {
        const at = `values.${name}`;
        if (!nameOk(name, at)) continue;
        if (typeof source !== "string") bad(at, "must be an expression (text)");
        // a value reads params and the values above it, so there are no circles
        else checkExpr(source, at, known, bad);
        known.add(name);
      }
  }
  return known;
}

/** Compiles an expression and checks that it reads only known names. */
export function checkExpr(source: string, at: string, known: Set<string>, bad: Bad): boolean {
  try {
    const e = expr(source);
    const unknown = names(e).filter((n) => !known.has(n));
    if (unknown.length) {
      bad(
        at,
        `unknown name${unknown.length > 1 ? "s" : ""} ${unknown.map((n) => `"${n}"`).join(", ")}${known.size ? `; known: ${[...known].join(", ")}` : "; declare it in params or values"}`,
        hintFor(unknown[0], known),
      );
      return false;
    }
    return true;
  } catch (e) {
    bad(at, e instanceof ExprError ? `${e.message} (at character ${e.at + 1})` : "not an expression");
    return false;
  }
}
