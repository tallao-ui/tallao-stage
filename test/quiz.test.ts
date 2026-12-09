// The quiz in a scene, and progress kept in the browser.
import assert from "node:assert/strict";
import { test } from "node:test";
import { validateScene } from "../src/core/scene.ts";
import { allProgress, clearProgress, readProgress, writeProgress } from "../src/player/progress.ts";

const base = { version: 1, size: { w: 640, h: 360 }, duration: 4, actors: [], steps: [] };
const q = { question: "Which one?", options: ["a", "b"], answer: 1, explain: "Because b.", see: 2 };

test("a quiz validates, and its mistakes are reported by path", () => {
  assert.ok(validateScene({ ...base, quiz: [q] }).ok);
  const problems = (quiz: unknown) => {
    const c = validateScene({ ...base, quiz });
    return c.ok ? "" : c.problems.map((p) => `${p.path}: ${p.message}`).join("\n");
  };
  assert.match(problems([{ ...q, answer: 2 }]), /quiz\[0\]\.answer/);
  assert.match(problems([{ ...q, options: ["a"] }]), /quiz\[0\]\.options/);
  assert.match(problems([{ ...q, options: ["a", "a"] }]), /same option twice/);
  assert.match(problems([{ ...q, see: 9 }]), /quiz\[0\]\.see/);
  assert.match(problems([{ ...q, hint: "x" }]), /quiz\[0\]\.hint: unknown key/);
  assert.match(problems([{ ...q, question: "" }]), /quiz\[0\]\.question/);
  assert.match(problems({}), /list/);
});

test("progress lives in localStorage under its own prefix and survives a blocked storage", () => {
  const store = new Map<string, string>();
  const fake = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  };
  const g = globalThis as { localStorage?: unknown };
  const before = Object.getOwnPropertyDescriptor(g, "localStorage");
  Object.defineProperty(g, "localStorage", { value: fake, configurable: true });
  try {
    store.set("other-app", "x");
    writeProgress("learn/cache", { answers: { 0: 1 } });
    writeProgress("learn/cache", { watched: 4.2 });
    assert.deepEqual({ ...readProgress("learn/cache"), updated: 0 }, { answers: { 0: 1 }, watched: 4.2, updated: 0 });
    assert.deepEqual(Object.keys(allProgress()), ["learn/cache"]);
    store.set("tallao-stage:bad", "[1,2]");
    assert.deepEqual(readProgress("bad"), {}, "anything but an object reads as no progress");
    clearProgress();
    assert.equal(store.get("other-app"), "x", "clearing never touches other keys");
    assert.equal(store.size, 1);

    Object.defineProperty(g, "localStorage", {
      get() {
        throw new Error("blocked");
      },
      configurable: true,
    });
    assert.deepEqual(readProgress("x"), {});
    assert.doesNotThrow(() => writeProgress("x", { done: true }));
  } finally {
    if (before) Object.defineProperty(g, "localStorage", before);
    else delete g.localStorage;
  }
});
