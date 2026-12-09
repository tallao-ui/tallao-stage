import assert from "node:assert/strict";
import { test } from "node:test";
import { captionAt, evaluate, mix } from "../src/core/timeline.ts";
import type { Scene } from "../src/core/scene.ts";

const scene: Scene = {
  version: 1,
  size: { w: 100, h: 100 },
  duration: 10,
  actors: [
    { id: "a", type: "box", props: { x: 0, label: "one", tone: "#000000", from: [0, 0] } },
    { id: "b", type: "box", props: { x: 50 } },
  ],
  steps: [
    { at: 4, dur: 2, ease: "linear", actor: "a", to: { x: 200 } },
    { at: 0, dur: 2, ease: "linear", actor: ["a", "b"], to: { x: 100 } },
    { at: 1, actor: "a", to: { label: "two" } },
    { at: 0, dur: 2, ease: "linear", actor: "a", to: { tone: "#ffffff", from: [10, 20] } },
  ],
  captions: [{ at: 1, until: 3, text: "hello" }],
};

test("numbers move along their step and hold between steps", () => {
  assert.equal(evaluate(scene, 0).a!.x, 0);
  assert.equal(evaluate(scene, 1).a!.x, 50);
  assert.equal(evaluate(scene, 3).a!.x, 100);
  assert.equal(evaluate(scene, 5).a!.x, 150);
  assert.equal(evaluate(scene, 9).a!.x, 200);
});

test("a later step starts from where the earlier one left the prop", () => {
  assert.equal(evaluate(scene, 1).b!.x, 75);
});

test("text switches when its step starts", () => {
  assert.equal(evaluate(scene, 0.99).a!.label, "one");
  assert.equal(evaluate(scene, 1).a!.label, "two");
});

test("colours and number lists are interpolated", () => {
  const mid = evaluate(scene, 1).a!;
  assert.equal(mid.tone, "#808080");
  assert.deepEqual(mid.from, [5, 10]);
});

test("time is clamped to the scene", () => {
  assert.deepEqual(evaluate(scene, -5), evaluate(scene, 0));
  assert.deepEqual(evaluate(scene, 50), evaluate(scene, 10));
});

test("evaluate does not change the scene", () => {
  evaluate(scene, 9);
  assert.equal(scene.actors[0]!.props.x, 0);
});

test("the same time always gives the same state", () => {
  assert.deepEqual(evaluate(scene, 4.321), evaluate(scene, 4.321));
});

test("captions show from at until until", () => {
  assert.equal(captionAt(scene, 0.5), null);
  assert.equal(captionAt(scene, 1), "hello");
  assert.equal(captionAt(scene, 3), null);
});

test("mix switches values it cannot interpolate", () => {
  assert.equal(mix(true, false, 0.1), false);
  assert.deepEqual(mix([1, 2], [1, 2, 3], 0.5), [1, 2, 3]);
  assert.equal(mix(undefined, 4, 0.5), 4);
  assert.equal(mix("#fff", "red", 0.5), "red");
});
