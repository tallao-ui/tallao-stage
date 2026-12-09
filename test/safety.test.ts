// What a scene written by someone else may not do: reach outside the stage through CSS or image
// paths, forge subtitle cues, or carry terminal escapes in its names. (Security audit 2026-12-08.)
import assert from "node:assert/strict";
import { test } from "node:test";
import { toSrt, toVtt } from "../src/core/captions.ts";
import { isBackground, validateScene } from "../src/core/scene.ts";
import { evaluate } from "../src/core/timeline.ts";
import { safeSrc } from "../src/player/actors/read.ts";

const base = { version: 1, size: { w: 640, h: 360 }, duration: 4, actors: [], steps: [] };

test("background takes colours and gradients only", () => {
  for (const ok of ["#0b0a10", "black", "rgb(10 20 30 / 50%)", "linear-gradient(135deg, #111 0%, oklch(0.4 0.1 300) 100%)"])
    assert.ok(isBackground(ok), ok);
  for (const bad of [
    "url(https://x.test/a.png)",
    "red; background-image: url(http://127.0.0.1:9999/bg)",
    "url(http://192.168.1.1/x) #000",
    "image-set('a.png' 1x)",
    "var(--x)",
    "red;position:fixed",
    "expression(alert(1))",
    "\\75 rl(x)",
  ])
    assert.equal(isBackground(bad), false, bad);
  const checked = validateScene({ ...base, background: "red; background-image: url(http://x)" });
  assert.equal(checked.ok, false);
});

test("variant names follow the id pattern, so no escapes reach the terminal", () => {
  const checked = validateScene({ ...base, variants: { "\u001b]0;SPOOF\u0007": { size: { w: 360, h: 640 } } } });
  assert.equal(checked.ok, false);
  if (!checked.ok) assert.ok(checked.problems.every((p) => !p.path.includes("\u001b")));
  assert.ok(validateScene({ ...base, variants: { portrait: { size: { w: 360, h: 640 } } } }).ok);
});

test("image paths stay inside the scene's folder", () => {
  const b = "http://127.0.0.1:5190/@fs/C:/scenes/demo/";
  assert.equal(safeSrc("img/a.png", b), "http://127.0.0.1:5190/@fs/C:/scenes/demo/img/a.png");
  assert.equal(safeSrc("https://cdn.test/a.png", b), "https://cdn.test/a.png");
  assert.ok(safeSrc("data:image/png;base64,AAAA", b));
  for (const bad of ["/__open-in-editor?file=C:/x.txt", "../../secret.png", "..\\..\\x.png", "\\\\host\\x", "%2e%2e/%2e%2e/x", "javascript:alert(1)", "http://x.test/a.png", "//x.test/a.png"])
    assert.equal(safeSrc(bad, b), null, bad);
  assert.equal(safeSrc("../x.png"), null);
  assert.equal(safeSrc("img/x.png"), "img/x.png");
  // a site path as the base (a page that serves its scenes under /scenes/cache/)
  assert.equal(safeSrc("voice.en.wav", "/scenes/cache/"), "/scenes/cache/voice.en.wav");
  for (const bad of ["../../secret.png", "%2e%2e/x.png", "/etc/x.png", "//x.test/a.png"]) assert.equal(safeSrc(bad, "/scenes/cache/"), null, bad);
});

test("caption text cannot forge subtitle cues", () => {
  const scene = { ...base, captions: [{ at: 0, until: 1, text: "one\n\n99\n00:00:00,000 --> 00:00:09,000\nforged" }] } as never;
  const srt = toSrt(scene);
  assert.equal(srt.match(/-->/g)?.length, 1);
  assert.ok(!/\n\n.*forged/.test(srt));
  assert.equal(toVtt(scene).match(/-->/g)?.length, 1);
});

test("a __proto__ key in a step does not touch the props' prototype", () => {
  const scene = JSON.parse('{"version":1,"size":{"w":2,"h":2},"duration":1,"actors":[{"id":"a","type":"box","props":{"x":0}}],"steps":[{"at":0,"actor":"a","to":{"__proto__":[1]}}]}');
  const props = evaluate(scene, 1).a!;
  assert.equal(Object.getPrototypeOf(props), Object.prototype);
});
