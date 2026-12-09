// pnpm test:render: the recorder end to end, in a real browser.
//  1. Pixel tests: a few frames rendered now are compared with the reference PNGs in
//     test/pixels/<platform> (win32, linux, darwin: browsers smooth fonts differently per system),
//     with a tolerance. `--update` rewrites them after an intended visual change; look at them
//     before committing. TALLAO_STAGE_PIXELS_OUT=<dir> keeps every frame and diff there (CI uploads
//     it, which is how a new platform gets its first references).
//  2. A one-second MP4 with the scene's voice, read back with Mediabunny: track codecs and length.
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ALL_FORMATS, BufferSource, Input } from "mediabunny";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

const CASES = [
  { name: "request-rls-6", scene: "scenes/request-rls.json", at: 6 },
  { name: "cache-params-busy", scene: "scenes/cache-params.json", at: 9, params: ["traffic=900"] },
  { name: "request-rls-portrait", scene: "scenes/request-rls.json", at: 6, variant: "portrait" },
  { name: "stream-table", scene: "scenes/stream-table.json", at: 5.9, params: ["rate=3"] },
  { name: "layers-3d", scene: "scenes/layers-3d.json", at: 6 },
  { name: "story-portrait", scene: "scenes/story.json", at: 7.5, variant: "portrait" },
];
const REFS = join("test/pixels", process.platform);
const keep = process.env.TALLAO_STAGE_PIXELS_OUT;
// share of pixels allowed to differ (after pixelmatch's own per-pixel threshold)
const TOLERANCE = 0.002;

const update = process.argv.includes("--update");
const cli = (args) => execFileSync(process.execPath, ["bin/tallao-stage.mjs", ...args, "--json"], { encoding: "utf8" });
const dir = await mkdtemp(join(tmpdir(), "tallao-stage-render-"));
let failed = 0;

for (const c of CASES) {
  const scene = JSON.parse(await readFile(c.scene, "utf8"));
  if (c.variant && !scene.variants?.[c.variant]) {
    console.log(`skip ${c.name}: no variant "${c.variant}"`);
    continue;
  }
  const out = join(dir, `${c.name}.png`);
  cli(["frame", c.scene, "--at", String(c.at), "--out", out, ...(c.variant ? ["--variant", c.variant] : []), ...(c.params ?? []).flatMap((p) => ["--param", p])]);
  if (keep) {
    await mkdir(keep, { recursive: true });
    await copyFile(out, join(keep, `${c.name}.png`));
  }
  const ref = join(REFS, `${c.name}.png`);
  if (update) {
    await mkdir(REFS, { recursive: true });
    await copyFile(out, ref);
    console.log(`updated ${ref}`);
    continue;
  }
  let expected;
  try {
    expected = PNG.sync.read(await readFile(ref));
  } catch {
    // a platform with no references yet (the first CI run on Linux): say so, keep the frame, don't
    // pretend it passed. TALLAO_STAGE_PIXELS_NEW=allow lets CI go on so its frames can be reviewed.
    if (process.env.TALLAO_STAGE_PIXELS_NEW === "allow" && keep) {
      console.log(`NEW  ${c.name}: no reference for ${process.platform} yet; frame kept in ${keep} for review`);
      continue;
    }
    console.log(`FAIL ${c.name}: no reference for ${process.platform} (run pnpm test:render --update and look at ${ref})`);
    failed++;
    continue;
  }
  const actual = PNG.sync.read(await readFile(out));
  if (actual.width !== expected.width || actual.height !== expected.height) {
    console.log(`FAIL ${c.name}: ${actual.width}x${actual.height}, expected ${expected.width}x${expected.height}`);
    failed++;
    continue;
  }
  const diff = new PNG({ width: actual.width, height: actual.height });
  const n = pixelmatch(actual.data, expected.data, diff.data, actual.width, actual.height, { threshold: 0.1 });
  const share = n / (actual.width * actual.height);
  if (share > TOLERANCE) {
    const at = join(dir, `${c.name}.diff.png`);
    await writeFile(at, PNG.sync.write(diff));
    if (keep) await copyFile(at, join(keep, `${c.name}.diff.png`));
    console.log(`FAIL ${c.name}: ${(share * 100).toFixed(2)}% of pixels differ (diff: ${at}, frame: ${out})`);
    failed++;
  } else console.log(`ok   ${c.name}: ${(share * 100).toFixed(3)}% differ`);
}

if (!update) {
  const mp4 = join(dir, "voice.mp4");
  cli(["render", "scenes/cache-params.json", "--from", "0", "--to", "1", "--out", mp4]);
  const input = new Input({ source: new BufferSource(await readFile(mp4)), formats: ALL_FORMATS });
  const [video] = await input.getVideoTracks();
  const [audio] = await input.getAudioTracks();
  const seconds = await input.computeDuration();
  const problems = [];
  if (!video || !["avc", "vp9"].includes(video.codec)) problems.push(`video codec ${video?.codec}`);
  if (!audio || !["aac", "opus"].includes(audio.codec)) problems.push(`audio codec ${audio?.codec}`);
  if (Math.abs(seconds - 1) > 0.1) problems.push(`lasts ${seconds.toFixed(3)} s, not 1`);
  if (video && (video.displayWidth !== 1920 || video.displayHeight !== 1080)) problems.push(`size ${video.displayWidth}x${video.displayHeight}`);
  if (problems.length) {
    console.log(`FAIL mp4: ${problems.join(", ")} (${mp4})`);
    failed++;
  } else console.log(`ok   mp4: ${video.codec} + ${audio.codec}, ${seconds.toFixed(3)} s, 1920x1080`);
}

if (failed) {
  console.log(`${failed} failed; files kept in ${dir}`);
  process.exit(1);
}
await rm(dir, { recursive: true, force: true });
