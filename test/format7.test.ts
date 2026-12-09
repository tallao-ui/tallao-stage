// Groups, the path/table/icon actors, repeating steps and format migrations.
import assert from "node:assert/strict";
import { test } from "node:test";
import { migrateScene } from "../src/core/migrate.ts";
import { validateScene, type Scene } from "../src/core/scene.ts";
import { evaluate } from "../src/core/timeline.ts";
import { pathData } from "../src/player/actors/read.ts";
import { ACTOR_TYPES } from "../src/player/actors/names.ts";

const base = (): any => ({
  version: 1,
  size: { w: 1920, h: 1080 },
  duration: 10,
  actors: [
    { id: "g", type: "group", props: { x: 100, y: 50 } },
    { id: "a", type: "box", parent: "g", props: { x: 0, y: 0 } },
    { id: "pk", type: "packet", props: { x: 0, opacity: 0 } },
  ],
  steps: [],
});
const problems = (s: unknown) => {
  const r = validateScene(s, ACTOR_TYPES);
  return r.ok ? [] : r.problems.map((p) => `${p.path}: ${p.message}`);
};

test("a group holds actors declared after it", () => {
  assert.deepEqual(problems(base()), []);
  const later = base();
  later.actors.unshift(later.actors.splice(1, 1)[0]);
  assert.match(problems(later).join(), /group declared earlier/);
  const notGroup = base();
  notGroup.actors[2].parent = "a";
  assert.match(problems(notGroup).join(), /"a" is not a group/);
  const cam = base();
  cam.actors.push({ id: "cam", type: "camera", parent: "g", props: {} });
  assert.match(problems(cam).join(), /camera/);
});

test("a repeating step starts again from the same place", () => {
  const s = base();
  s.steps.push({ at: 1, dur: 0.5, actor: "pk", to: { x: 100, opacity: 1 }, repeat: { every: 2, until: 7 } });
  assert.deepEqual(problems(s), []);
  const x = (t: number) => evaluate(s as Scene, t).pk!.x;
  assert.equal(x(0.5), 0);
  assert.equal(x(1.25), 50);
  assert.equal(x(2), 100);
  assert.equal(x(3.25), 50); // restarted at 3
  assert.equal(x(7.25), 50); // last restart at 7
  assert.equal(x(9.5), 100); // ...which finishes and stays
});

test("a repeat's rate can come from a param, never below the floor", () => {
  const s = base();
  s.params = { rate: { kind: "range", label: "Rate", min: 0, max: 10, default: 2 } };
  s.steps.push({ at: 0, dur: 0.2, actor: "pk", to: { x: 100 }, repeat: { every: { "=": "rate == 0 ? 0 : 1 / rate" } } });
  assert.deepEqual(problems(s), []);
  assert.ok(Math.abs(evaluate(s as Scene, 0.6, { rate: 2 }).pk!.x as number - 50) < 1e-6); // every 0.5 s: restarted at 0.5
  assert.ok(Math.abs(evaluate(s as Scene, 0.6, { rate: 0 }).pk!.x as number) < 1e-6); // 1 / 0 is 0: every 0.05 s, restarted right at 0.6
});

test("repeat is checked, and its whole window counts for overlaps", () => {
  const s = base();
  s.steps.push({ at: 1, dur: 0.5, actor: "pk", to: { x: 100 }, repeat: { every: 0.01 } });
  assert.match(problems(s).join(), /at least 0.05/);
  const o = base();
  o.steps.push({ at: 1, dur: 0.5, actor: "pk", to: { x: 100 }, repeat: { every: 2, until: 6 } }, { at: 4, dur: 1, actor: "pk", to: { x: 5 } });
  assert.match(problems(o).join(), /still changing it/);
  o.steps[1].at = 7;
  assert.deepEqual(problems(o), []);
});

test("path data lets through only path commands and numbers", () => {
  assert.equal(pathData("M 10 10 C 20 20, 40 20, 50 10"), "M 10 10 C 20 20, 40 20, 50 10");
  for (const bad of ["<script>", "M0 0 url(x)", "L 1 1", "M0 0\"/><a"]) assert.equal(pathData(bad), "", bad);
});

test("versions: the current one passes, newer ones are refused, older ones migrate", () => {
  const v2 = { ...base(), version: 2 };
  assert.match(problems(v2).join(), /newer than this tallao-stage/);
  assert.match(problems({ ...base(), version: 0 }).join(), /whole number from 1/);
  const up = migrateScene({ version: 1, old: true }, { 1: (s) => ({ version: 2, renamed: s.old }) }, 2);
  assert.deepEqual(up, { ok: true, scene: { version: 2, renamed: true }, from: 1 });
  assert.equal(migrateScene({ version: 1 }, {}, 2).ok, false);
  assert.equal(migrateScene({ version: 1 }, { 1: (s) => s }, 2).ok, false); // forgot to bump
});

test("problems carry a hint when a name is one typo away", () => {
  const s = base();
  s.steps.push({ at: 1, dur: 1, actor: "pak", to: { x: 1 }, ease: "inOutCubc", repat: true });
  s.actors[2].typ = "x";
  const r = validateScene(s, ACTOR_TYPES);
  assert.equal(r.ok, false);
  const hints = r.ok ? [] : r.problems.map((p) => `${p.path} ${p.hint ?? "-"}`);
  assert.ok(hints.includes('steps[0].actor did you mean "pk"?'), hints.join("\n"));
  assert.ok(hints.includes('steps[0].ease did you mean "inOutCubic"?'), hints.join("\n"));
  assert.ok(hints.includes('steps[0].repat did you mean "repeat"?'), hints.join("\n"));
  assert.ok(hints.includes('actors[2].typ did you mean "type"?'), hints.join("\n"));
  const far = base();
  far.steps.push({ at: 1, dur: 1, actor: "database", to: { x: 1 } });
  const f = validateScene(far, ACTOR_TYPES);
  assert.equal(f.ok ? "" : f.problems[0]!.hint, undefined); // nothing close: no guess
});
