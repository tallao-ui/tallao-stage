import assert from "node:assert/strict";
import { test } from "node:test";
import { toSrt, toVtt } from "../src/core/captions.ts";
import { applyVariant, resolveSteps, validateScene, type Scene } from "../src/core/scene.ts";
import { evaluate } from "../src/core/timeline.ts";
import { ACTOR_TYPES } from "../src/player/actors/names.ts";

const scene = (): Scene => ({
  version: 1,
  size: { w: 1920, h: 1080 },
  duration: 10,
  actors: [
    { id: "a", type: "box", props: { x: 0, opacity: 0 } },
    { id: "b", type: "box", props: { x: 0, opacity: 0 } },
    { id: "c", type: "box", props: { x: 0, opacity: 0 } },
  ],
  steps: [
    { id: "show", at: 1, dur: 1, ease: "linear", actor: ["a", "b", "c"], stagger: 0.5, to: { opacity: 1 } },
    { id: "move", after: "show", at: 0.5, dur: 2, ease: "linear", actor: "a", to: { x: 100 } },
  ],
  captions: [
    { at: 0, until: 2.5, text: "First" },
    { at: 2.5, until: 10, text: "Second" },
  ],
  variants: {
    portrait: { size: { w: 1080, h: 1920 }, actors: { b: { x: 500 } }, steps: { move: { to: { x: 300 } } } },
  },
});

const problems = (s: unknown) => {
  const r = validateScene(s, ACTOR_TYPES);
  return r.ok ? [] : r.problems.map((p) => `${p.path}: ${p.message}`);
};

test("the fixture is valid", () => assert.deepEqual(problems(scene()), []));

test("stagger starts each actor later", () => {
  const starts = resolveSteps(scene()).steps.filter((s) => s.index === 0).map((s) => [s.actor, s.at]);
  assert.deepEqual(starts, [["a", 1], ["b", 1.5], ["c", 2]]);
  assert.equal(evaluate(scene(), 1.75).b!.opacity, 0.25);
});

test("after waits for the whole staggered step, then the offset", () => {
  const move = resolveSteps(scene()).steps.find((s) => s.index === 1)!;
  assert.equal(move.at, 3.5); // show ends at 2 + 1 = 3, plus 0.5
  assert.equal(evaluate(scene(), 4.5).a!.x, 50);
});

test("after a missing step or in a circle is reported", () => {
  const s = scene();
  s.steps[1]!.after = "nope";
  assert.match(problems(s).join(), /no step with id "nope"/);
  const c = scene();
  c.steps[0] = { ...c.steps[0]!, after: "move" };
  assert.match(problems(c).join(), /circle/);
});

test("a variant changes size, start props and step targets", () => {
  const p = applyVariant(scene(), "portrait");
  assert.deepEqual(p.size, { w: 1080, h: 1920 });
  assert.equal(p.actors[1]!.props.x, 500);
  assert.equal(evaluate(p, 10).a!.x, 300);
  assert.equal(p.variants, undefined);
});

test("variants are checked, including the cut itself", () => {
  const s = scene();
  s.variants!.portrait!.actors = { ghost: { x: 1 } };
  assert.match(problems(s).join(), /variants\.portrait\.actors\.ghost: no actor/);
  const t = scene();
  t.variants!.portrait!.steps = { move: { at: 9 } }; // 3 + 9 + 2 > 10
  assert.match(problems(t).join(), /variants\.portrait: steps\[1\]: ends at 14s/);
});

test("an unknown variant throws with the known names", () => {
  assert.throws(() => applyVariant(scene(), "square"), /known: portrait/);
});

test("one camera at most", () => {
  const s = scene();
  s.actors.push({ id: "cam1", type: "camera", props: {} }, { id: "cam2", type: "camera", props: {} });
  assert.match(problems(s).join(), /at most one camera/);
});

test("chapters need a title within the scene", () => {
  const s = { ...scene(), chapters: [{ at: 11, title: "" }] };
  const found = problems(s).join("\n");
  assert.match(found, /chapters\[0\]\.at/);
  assert.match(found, /chapters\[0\]\.title/);
});

test("captions export as SRT and VTT, cut to a range", () => {
  assert.equal(toSrt(scene()), "1\n00:00:00,000 --> 00:00:02,500\nFirst\n\n2\n00:00:02,500 --> 00:00:10,000\nSecond\n");
  assert.equal(toVtt(scene(), 2, 4), "WEBVTT\n\n00:00:00.000 --> 00:00:00.500\nFirst\n\n00:00:00.500 --> 00:00:02.000\nSecond\n");
});
