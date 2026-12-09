// The voice-over: where a scene may take it from, and how a variant swaps it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { applyVariant, isAudioSrc, validateScene, type Scene } from "../src/core/scene.ts";

const base = { version: 1, size: { w: 640, h: 360 }, duration: 4, actors: [], steps: [] };

test("audio: a file inside the scene's folder or https, nothing else", () => {
  for (const ok of ["voice.wav", "audio/es.mp3", "v.m4a?v=2", "https://cdn.example.com/a.ogg", "x.opus"]) assert.ok(isAudioSrc(ok), ok);
  for (const bad of ["../voice.wav", "a/../../b.mp3", "/voice.wav", "\\\\host\\a.wav", "http://x.com/a.mp3", "file:///c/a.wav", "javascript:alert(1)//.mp3", "voice.txt", "voice", "data:audio/wav;base64,AA", 3])
    assert.ok(!isAudioSrc(bad), String(bad));
});

test("the validator reports a bad audio path, also in a variant", () => {
  const c = validateScene({ ...base, audio: "../x.wav", variants: { p: { size: { w: 360, h: 640 }, audio: "/y.mp3" } } });
  assert.ok(!c.ok);
  const paths = c.problems.map((p) => p.path);
  assert.ok(paths.includes("audio"));
  assert.ok(paths.includes("variants.p.audio"));
});

test("a variant may bring its own voice-over", () => {
  const scene = { ...base, audio: "en.wav", variants: { es: { size: { w: 640, h: 360 }, audio: "es.wav" }, cut: { size: { w: 360, h: 640 } } } };
  assert.ok(validateScene(scene).ok);
  assert.equal(applyVariant(scene as Scene, "es").audio, "es.wav");
  assert.equal(applyVariant(scene as Scene, "cut").audio, "en.wav");
});
