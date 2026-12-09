// The JSON Schema is written by hand for editors and agents; these tests keep it in step with the
// validator, which stays the source of truth.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { EASES } from "../src/core/ease.ts";
import { SCENE_KEYS, STEP_KEYS } from "../src/core/scene.ts";
import { ACTOR_TYPES } from "../src/player/actors/names.ts";

const schema = JSON.parse(readFileSync(new URL("../schema/scene.v1.json", import.meta.url), "utf8"));
const sorted = (xs: Iterable<string>) => [...xs].sort();

test("top-level keys match the validator", () => {
  assert.deepEqual(sorted(Object.keys(schema.properties)), sorted(SCENE_KEYS));
});

test("step keys match the validator", () => {
  assert.deepEqual(sorted(Object.keys(schema.$defs.step.properties)), sorted(STEP_KEYS));
});

test("eases match", () => {
  assert.deepEqual(sorted(schema.$defs.step.properties.ease.enum), sorted(Object.keys(EASES)));
});

test("the built-in actor types are listed", () => {
  assert.deepEqual(sorted(schema.$defs.actor.properties.type.examples), sorted(ACTOR_TYPES));
});
