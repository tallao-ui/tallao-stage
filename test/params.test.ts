// Params, values, computed props and `when`: what a scene with controls can do, and what its
// expressions can never do (reach an object, the page or `eval`).
import assert from "node:assert/strict";
import { test } from "node:test";
import { compile, ExprError, names, run } from "../src/core/expr.ts";
import { paramValue, scopeOf } from "../src/core/params.ts";
import { validateScene, type Scene } from "../src/core/scene.ts";
import { evaluate } from "../src/core/timeline.ts";

const calc = (src: string, scope: Record<string, number | string | boolean> = {}) => run(compile(src), scope);

test("expressions: arithmetic, precedence, text, comparisons and functions", () => {
  assert.equal(calc("2 + 3 * 4"), 14);
  assert.equal(calc("(2 + 3) * 4"), 20);
  assert.equal(calc("-2 * -3"), 6);
  assert.equal(calc("7 % 3"), 1);
  assert.equal(calc("1 / 0"), 0, "a division by zero is 0, not Infinity");
  assert.equal(calc("'latency ' + 80 + ' ms'"), "latency 80 ms");
  assert.equal(calc("0.1 + 0.2 + ''"), "0.3", "numbers joined to text lose float noise");
  assert.equal(calc("traffic > 500 and cache", { traffic: 800, cache: true }), true);
  assert.equal(calc("not cache or traffic < 10", { traffic: 800, cache: true }), false);
  assert.equal(calc("cache ? 0.9 : 0", { cache: false }), 0);
  assert.equal(calc("a ? 1 : b ? 2 : 3", { a: false, b: true }), 2);
  assert.equal(calc("store == 'SQLite'", { store: "SQLite" }), true);
  assert.equal(calc("round(clamp(traffic * 0.4, 0, 100))", { traffic: 1000 }), 100);
  assert.equal(calc("max(1, 5, 3) - min(4, 2)"), 3);
  assert.equal(calc("fixed(2 / 3, 2)"), "0.67");
  assert.equal(calc("missing + 1"), 1, "an unknown name is 0 at run time (the validator reports it)");
  assert.deepEqual(names(compile("round(a * (1 - b)) + c")).sort(), ["a", "b", "c"]);
});

test("expressions cannot reach objects, the page or eval", () => {
  for (const src of [
    "constructor",
    "a.b",
    "a[0]",
    "this",
    "globalThis.process",
    "eval('1')",
    "Function('return 1')()",
    "toString()",
    "`x`",
    "a = 1",
    "a; b",
    "{}",
  ]) {
    let threw = false;
    let value: unknown;
    try {
      value = run(compile(src), {});
    } catch (e) {
      threw = e instanceof ExprError;
    }
    // a bare name is fine but reads nothing outside the scope: "constructor" and "this" are 0
    assert.ok(threw || value === 0, `${src} → ${String(value)}`);
  }
  // own scope keys only: inherited names such as constructor or __proto__ read as 0
  assert.equal(calc("constructor"), 0);
  assert.equal(calc("__proto__"), 0);
  assert.throws(() => compile("1 +"), /ends too soon/);
  assert.throws(() => compile("'open"), /closing quote/);
  assert.throws(() => compile("x".repeat(501)), /longer than/);
  assert.throws(() => compile("(".repeat(50) + "1" + ")".repeat(50)), /nested too deep/);
  assert.throws(() => compile("round(1, 2)"), /takes 1 values/);
});

test("param values are clamped, snapped and fall back to the default", () => {
  const range = { kind: "range" as const, min: 10, max: 1000, step: 10, default: 100 };
  assert.equal(paramValue(range, 2000), 1000);
  assert.equal(paramValue(range, 4), 10);
  assert.equal(paramValue(range, 123), 120);
  assert.equal(paramValue(range, "830"), 830, "a value from a URL or a CLI flag is text");
  assert.equal(paramValue(range, "lots"), 100);
  assert.equal(paramValue({ kind: "toggle", default: false }, "yes"), false);
  assert.equal(paramValue({ kind: "choice", options: ["a", "b"], default: "a" }, "c"), "a");
  const scope = scopeOf({ params: { traffic: range, cache: { kind: "toggle", default: true } }, values: { hit: "cache ? 0.9 : 0", latency: "round(20 + traffic * (1 - hit) * 0.4)" } }, { traffic: 800 });
  assert.equal(scope.hit, 0.9);
  assert.equal(scope.latency, 52);
});

const lesson = {
  version: 1,
  size: { w: 640, h: 360 },
  duration: 4,
  params: {
    traffic: { kind: "range", label: "Requests per second", min: 10, max: 1000, step: 10, default: 100 },
    cache: { kind: "toggle", label: "Cache", default: false },
  },
  values: { latency: "round(20 + traffic * (cache ? 0.05 : 0.4))" },
  actors: [
    { id: "label", type: "text", props: { x: 0, y: 0, text: { "=": "latency + ' ms'" } } },
    { id: "bar", type: "box", props: { x: 0, y: 40, w: { "=": "latency" }, h: 20 } },
    { id: "packet", type: "packet", props: { x: 0, y: 100 } },
  ],
  steps: [
    { at: 1, dur: 1, actor: "packet", when: "cache", to: { x: 200 } },
    { at: 1, dur: 1, actor: "packet", when: "not cache", to: { x: { "=": "400 + traffic * 0.1" } } },
  ],
};

test("a scene with params validates, and its props follow the params", () => {
  const checked = validateScene(lesson);
  assert.ok(checked.ok, JSON.stringify(!checked.ok && checked.problems));
  const scene = lesson as unknown as Scene;
  const slow = evaluate(scene, 4);
  assert.equal(slow.label!.text, "60 ms");
  assert.equal(slow.bar!.w, 60);
  assert.equal(slow.packet!.x, 410, "the miss path, its target from an expression");
  const fast = evaluate(scene, 4, { traffic: 800, cache: true });
  assert.equal(fast.label!.text, "60 ms");
  assert.equal(fast.packet!.x, 200, "the hit path");
  assert.equal(evaluate(scene, 4, { traffic: 1000 }).bar!.w, 420);
  assert.equal(evaluate(scene, 1.5, { cache: true }).packet!.x, 100, "halfway along the hit path");
  // the same settings give the same frame: still a pure function
  assert.deepEqual(evaluate(scene, 2.2, { traffic: 300 }), evaluate(scene, 2.2, { traffic: 300 }));
});

test("the validator reports bad params, unknown names and circles", () => {
  const problems = (scene: unknown) => {
    const c = validateScene(scene);
    return c.ok ? [] : c.problems.map((p) => `${p.path}: ${p.message}`);
  };
  const with_ = (patch: Record<string, unknown>) => ({ ...lesson, ...patch });
  assert.match(problems(with_({ params: { traffic: { kind: "range", min: 5, max: 1, default: 3 } } })).join("\n"), /min < max/);
  assert.match(problems(with_({ params: { round: { kind: "toggle", default: true } }, values: {} })).join("\n"), /already use/);
  assert.match(problems(with_({ params: { x: { kind: "dial", default: 1 } } })).join("\n"), /kind/);
  assert.match(problems(with_({ values: { a: "b + 1", b: "1" } })).join("\n"), /values\.a: unknown name "b"/, "a value reads only what is above it");
  assert.match(problems(with_({ values: { latency: "round(" } })).join("\n"), /ends too soon/);
  assert.match(problems(with_({ actors: [{ id: "t", type: "text", props: { text: { "=": "speed * 2" } } }], steps: [] })).join("\n"), /unknown name "speed"/);
  assert.match(problems(with_({ steps: [{ at: 0, actor: "label", when: "fast", to: { x: 1 } }] })).join("\n"), /when: unknown name "fast"/);
  assert.match(problems(with_({ actors: [{ id: "t", type: "text", props: { text: { "=": "1", extra: 2 } } }], steps: [] })).join("\n"), /expression/);
  // two steps with `when` may overlap (they are alternatives); without it the validator still objects
  assert.deepEqual(problems(lesson), []);
  const both = { ...lesson, steps: lesson.steps.map(({ when: _w, ...s }) => s) };
  assert.match(problems(both).join("\n"), /still changing it/);
});
