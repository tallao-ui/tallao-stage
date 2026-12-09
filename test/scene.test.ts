import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { validateScene } from "../src/core/scene.ts";
import { ACTOR_TYPES } from "../src/player/actors/names.ts";

interface Raw {
  version: number;
  size: { w: number; h: number };
  duration: number;
  actors: { id: string; type: string; props: Record<string, unknown> }[];
  steps: { at: number; dur?: number; actor: string; to: Record<string, unknown> }[];
}

const base = (): Raw => ({
  version: 1,
  size: { w: 1920, h: 1080 },
  duration: 4,
  actors: [{ id: "box", type: "box", props: { x: 0 } }],
  steps: [{ at: 0, dur: 1, actor: "box", to: { x: 10 } }],
});

const problems = (scene: unknown) => {
  const r = validateScene(scene, ACTOR_TYPES);
  return r.ok ? [] : r.problems.map((p) => `${p.path}: ${p.message}`);
};

test("a well-formed scene passes", () => {
  assert.deepEqual(problems(base()), []);
});

test("every scene in scenes/ passes", () => {
  const dir = new URL("../scenes/", import.meta.url);
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const scene = JSON.parse(readFileSync(new URL(file, dir), "utf8"));
    assert.deepEqual(problems(scene), [], file);
  }
});

test("odd sizes are refused: encoders need even ones", () => {
  assert.match(problems({ ...base(), size: { w: 1921, h: 1080 } }).join(), /size\.w/);
});

test("unknown keys, types and actors are reported with their path", () => {
  const s = { ...base(), fps: 30 };
  s.actors.push({ id: "x", type: "sprite", props: {} });
  s.steps.push({ at: 1, actor: "ghost", to: { x: 1 } });
  const found = problems(s).join("\n");
  assert.match(found, /^fps: unknown key/m);
  assert.match(found, /actors\[1\]\.type: unknown type "sprite"/);
  assert.match(found, /steps\[1\]\.actor: no actor "ghost"/);
});

test("two steps changing the same prop at once are refused", () => {
  const s = base();
  s.steps.push({ at: 0.5, dur: 1, actor: "box", to: { x: 20 } });
  assert.match(problems(s).join(), /changes box\.x while steps\[0\]/);
});

test("steps that touch end to end are fine", () => {
  const s = base();
  s.steps.push({ at: 1, dur: 1, actor: "box", to: { x: 20 } });
  assert.deepEqual(problems(s), []);
});

test("a step may not run past the end of the scene", () => {
  const s = base();
  s.steps.push({ at: 3.5, dur: 1, actor: "box", to: { y: 1 } });
  assert.match(problems(s).join(), /after the scene's 4s/);
});

test("values must be JSON the timeline understands", () => {
  const s = base();
  s.actors[0]!.props.nested = { a: 1 };
  s.actors[0]!.props.mixed = [1, "a"];
  assert.equal(problems(s).length, 2);
});

test("duplicate ids and bad captions are reported", () => {
  const s = { ...base(), captions: [{ at: 3, until: 2, text: "x" }] };
  s.actors.push({ id: "box", type: "box", props: {} });
  const found = problems(s).join("\n");
  assert.match(found, /"box" is used twice/);
  assert.match(found, /captions\[0\]/);
});
