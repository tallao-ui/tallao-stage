#!/usr/bin/env node
// tallao-stage: check, record and inspect scenes. Run with --help for the commands.
//
// The browser is the Chromium you already have (Edge on Windows, Chrome elsewhere, through
// Playwright's channels), so nothing is downloaded; TALLAO_STAGE_BROWSER=<path> picks another.
// The Vite server it starts listens on 127.0.0.1 only, answers only the pages this run opens (a
// per-run token) and serves the package, the scene's folder and the audio file's folder, nothing else.
import { randomUUID } from "node:crypto";
import { realpathSync } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HELP = `tallao-stage <command> <scene.json> [options]

  check   <scene.json>                  validate; problems are printed with their path
  render  <scene.json>                  record an MP4 (or PNG frames)
  frame   <scene.json> --at <seconds>   one PNG, to look at a moment (--at end: the poster)
  captions <scene.json>                 write the captions as .srt and .vtt

options
  --variant <name>   use one of the scene's variants (e.g. a 9:16 cut)
  --param <name=value>  set one of the scene's controls (repeat for more): --param traffic=800
  --out <file>       output file (default out/<scene>[-<variant>].mp4|.png)
  --fps <n>          frames per second, 1-120 (default 30)
  --from <s> --to <s>  record only part of the scene
  --audio <file>     voice-over (wav, mp3, m4a, ogg) muxed into the MP4, cut to the same range
                     (default: the scene's own "audio", when it is a file next to the scene)
  --no-audio         record without the scene's audio
  --captions         also write .srt and .vtt next to the video
  --frames <dir>     write numbered PNGs instead of a video
  --workers <n>      pages capturing frames in parallel, 1-8 (default 2)
  --actors <module>  a module whose default export maps extra actor types to Svelte components
  --css <file>       a stylesheet for the stage (colours and fonts through --stage-*), e.g. themes/kitsuden.css
  --browser <name>   msedge | chrome | chromium
  --json             print the result (or the problems) as one JSON line`;

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const [command, file, ...rest] = process.argv.slice(2);
const COMMANDS = ["check", "render", "frame", "captions"];

if (!command || command === "--help" || command === "-h") {
  console.log(HELP);
  process.exit(0);
}
const options = parseOptions(rest);
const json = options.json === true;
if (!COMMANDS.includes(command) || !file) fail(`usage: ${HELP.split("\n")[0]} (see --help)`, 2);

// real paths: Vite compares them with its allow list, and Windows short names (VANTIN~1) would not match
const real = (p) => {
  try {
    return realpathSync.native(resolve(p));
  } catch {
    fail(`cannot read ${p}`);
  }
};
const scenePath = real(file);
let raw;
try {
  const info = await stat(scenePath);
  if (info.size > 5_000_000) fail("the scene file is larger than 5 MB");
  raw = JSON.parse(await readFile(scenePath, "utf8"));
} catch (e) {
  fail(`cannot read ${file}: ${e.message}`);
}

const audioPath = typeof options.audio === "string" ? real(options.audio) : null;
const actorsPath = typeof options.actors === "string" ? real(options.actors) : null;
const cssPath = typeof options.css === "string" ? real(options.css) : null;
if (cssPath && extname(cssPath).toLowerCase() !== ".css") fail("--css takes a .css file");
const allow = [root, dirname(scenePath), audioPath && dirname(audioPath), actorsPath && dirname(actorsPath), cssPath && dirname(cssPath)].filter(Boolean);

const { createServer } = await import("vite");
const { svelte } = await import("@sveltejs/vite-plugin-svelte");

// The server exists only for the pages this run opens. Each of their requests carries a token
// (added by Playwright, below), so another web page or local program that finds the port gets a
// 403; and Vite's /__open-in-editor route, which a scene image could aim at, is closed outright.
const token = randomUUID();
const TOKEN_HEADER = "x-tallao-stage";
const guard = {
  name: "tallao-stage:guard",
  configureServer(s) {
    s.middlewares.use((req, res, next) => {
      if (req.url?.startsWith("/__open-in-editor") || req.headers[TOKEN_HEADER] !== token) {
        res.statusCode = 403;
        res.end();
      } else next();
    });
  },
};

const server = await createServer({
  root,
  // CSS stays inside the compiled components: the CLI also loads your actor modules on the server
  // to read their names, and Vite's SSR CSS step fails on .svelte styles there
  configFile: false,
  plugins: [guard, svelte({ emitCss: false })],
  logLevel: "error",
  clearScreen: false,
  server: { host: "127.0.0.1", port: 5190, strictPort: false, cors: false, hmr: false, ws: false, fs: { strict: true, allow } },
});

try {
  const core = await server.ssrLoadModule("/src/core/index.ts");
  const { ACTOR_TYPES } = await server.ssrLoadModule("/src/player/actors/names.ts");
  let types = [...ACTOR_TYPES];
  if (actorsPath) {
    const mod = await server.ssrLoadModule(actorsPath);
    const custom = mod.default ?? mod.actors;
    if (!custom || typeof custom !== "object") fail(`${options.actors} must export default { type: Component }`);
    types = types.concat(Object.keys(custom));
  }

  const checked = core.validateScene(raw, types);
  if (!checked.ok) {
    if (json) console.log(JSON.stringify({ ok: false, problems: checked.problems }));
    else for (const p of checked.problems) console.error(plain(`${p.path || "scene"}: ${p.message}${p.hint ? ` (${p.hint})` : ""}`));
    process.exitCode = 1;
  } else {
    let scene = checked.scene;
    const variant = typeof options.variant === "string" ? options.variant : null;
    if (variant) {
      if (!scene.variants?.[variant]) fail(`no variant "${variant}"; known: ${Object.keys(scene.variants ?? {}).join(", ") || "none"}`);
      scene = core.applyVariant(scene, variant);
    }
    const name = basename(scenePath).replace(/\.json$/i, "") + (variant ? `-${variant}` : "");
    const range = rangeOf(scene);
    const params = paramsOf(scene);

    if (command === "check") {
      const result = { ok: true, actors: scene.actors.length, steps: scene.steps.length, duration: scene.duration, variants: Object.keys(checked.scene.variants ?? {}), params: Object.keys(scene.params ?? {}) };
      if (json) console.log(JSON.stringify(result));
      else console.log(plain(`ok: ${result.actors} actors, ${result.steps} steps, ${result.duration}s${result.variants.length ? `, variants: ${result.variants.join(", ")}` : ""}${result.params.length ? `, params: ${result.params.join(", ")}` : ""}`));
    } else if (command === "captions") {
      const out = resolve(typeof options.out === "string" ? options.out.replace(/\.(srt|vtt)$/i, "") : join("out", name));
      const files = await writeCaptions(core, scene, out, range);
      report({ ok: true, files }, `wrote ${files.join(", ")}`);
    } else {
      await record(command, scene, name, range, core, params).catch((e) =>
        fail(String(e?.message ?? e).split("\n")[0].replace(/^page\.evaluate: (Error: )?/, "")),
      );
    }
  }
} finally {
  await server.close();
}

function rangeOf(scene) {
  const from = options.from === undefined ? 0 : Number(options.from);
  const to = options.to === undefined ? scene.duration : Number(options.to);
  if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to > scene.duration + 1e-9 || to <= from)
    fail(`--from and --to must satisfy 0 <= from < to <= ${scene.duration}`);
  return { from, to };
}

async function writeCaptions(core, scene, base, range) {
  if (!scene.captions?.length) fail("the scene has no captions");
  await mkdir(dirname(base), { recursive: true });
  await writeFile(`${base}.srt`, core.toSrt(scene, range.from, range.to));
  await writeFile(`${base}.vtt`, core.toVtt(scene, range.from, range.to));
  return [`${base}.srt`, `${base}.vtt`];
}

async function record(command, scene, name, range, core, params) {
  const fps = Number(options.fps ?? 30);
  if (!Number.isInteger(fps) || fps < 1 || fps > 120) fail("--fps must be a whole number from 1 to 120");
  const workers = Number(options.workers ?? 2);
  if (!Number.isInteger(workers) || workers < 1 || workers > 8) fail("--workers must be a whole number from 1 to 8");
  const { w, h } = scene.size;
  const framesDir = typeof options.frames === "string" ? resolve(options.frames) : null;
  const single = command === "frame";
  if (single && options.at === "end") options.at = String(scene.duration);
  if (single && (options.at === undefined || !Number.isFinite(Number(options.at)))) fail("frame needs --at <seconds> or --at end");
  const out = resolve(typeof options.out === "string" ? options.out : join("out", `${name}${single ? `-${options.at}s.png` : ".mp4"}`));
  if (audioPath && (single || framesDir)) fail("--audio needs a video output");
  const voicePath = single || framesDir || options["no-audio"] === true ? null : (audioPath ?? sceneAudio(scene));

  await server.listen();
  const origin = server.resolvedUrls.local[0];
  const fsUrl = (p) => new URL(`/@fs/${p.replaceAll("\\", "/").replace(/^\/+/, "")}`, origin).href;
  const base = fsUrl(dirname(scenePath)) + "/";
  const actorsUrl = actorsPath ? fsUrl(actorsPath) : undefined;
  const cssUrl = cssPath ? fsUrl(cssPath) : undefined;

  const { chromium } = await import("playwright-core");
  const executablePath = process.env.TALLAO_STAGE_BROWSER || undefined;
  const wanted = options.browser ?? (process.platform === "win32" ? "msedge" : "chrome");
  if (!["msedge", "chrome", "chromium"].includes(wanted)) fail("--browser must be msedge, chrome or chromium");
  const launch = () =>
    chromium
      .launch({
        channel: executablePath || wanted === "chromium" ? undefined : wanted,
        executablePath,
        headless: true,
        // software raster and a fixed colour profile: the same scene gives the same pixels on every run
        // (WebGL for the three actor then runs on SwiftShader, which newer Chrome only allows when asked)
        args: ["--disable-gpu", "--enable-unsafe-swiftshader", "--force-color-profile=srgb", "--font-render-hinting=none", "--disable-lcd-text"],
      })
      .catch((e) => fail(`could not start ${executablePath ?? wanted}: ${e.message.split("\n")[0]}`));
  const browser = await launch();
  // screenshots queue up inside one browser, so parallel capture needs separate browsers
  const browsers = [browser];
  const started = Date.now();

  try {
    const open = async (b = browser) => {
      const page = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
      // the token goes only to our own server, never to the hosts a scene's images live on
      await page.route(`${origin.replace(/\/$/, "")}/**`, (route) =>
        route.continue({ headers: { ...route.request().headers(), [TOKEN_HEADER]: token } }),
      );
      page.on("pageerror", (e) => console.error(`page error: ${plain(e.message)}`));
      // kept for the message below: why the recorder page never became ready
      const trouble = [];
      page.on("requestfailed", (r) => trouble.push(`failed ${r.url()}: ${r.failure()?.errorText}`));
      page.on("response", (r) => r.status() >= 400 && trouble.push(`${r.status()} ${r.url()}`));
      page.on("console", (m) => m.type() === "error" && trouble.push(`console: ${m.text()}`));
      await page.goto(new URL("render.html", origin).href);
      // a cold start compiles the player first; slow CI machines need more than the default 30 s
      await page.waitForFunction(() => window.__tallaoStage, null, { timeout: 120_000 }).catch((e) => {
        const why = trouble.slice(0, 8).map(plain);
        throw new Error([`the recorder page did not start (${e.message.split("\n")[0]})`, ...why].join("\n"));
      });
      const problems = await page.evaluate(([s, b, a, p, c]) => window.__tallaoStage.load(s, b, a, p, c), [scene, base, actorsUrl, params, cssUrl]);
      if (problems.length) fail(problems.map((p) => `${p.path}: ${p.message}${p.hint ? ` (${p.hint})` : ""}`).join("\n"));
      // screenshots straight from DevTools: the PNG comes back as base64, which is what the encoder
      // page takes, so a frame is never turned into a Buffer and back
      cdp.set(page, await page.context().newCDPSession(page));
      return page;
    };
    const cdp = new Map();
    /** One frame at second t, as base64 PNG. */
    const shot = async (page, t) => {
      await page.evaluate((t) => window.__tallaoStage.seek(t), t);
      const { data } = await cdp.get(page).send("Page.captureScreenshot", {
        format: "png",
        clip: { x: 0, y: 0, width: w, height: h, scale: 1 },
        optimizeForSpeed: true,
      });
      return data;
    };

    if (single) {
      const page = await open();
      const t = Math.min(Math.max(Number(options.at), 0), scene.duration);
      await mkdir(dirname(out), { recursive: true });
      await writeFile(out, Buffer.from(await shot(page, t), "base64"));
      return report({ ok: true, file: out, at: t, size: `${w}x${h}` }, `wrote ${out} · ${t}s · ${w}x${h}`);
    }

    const first = Math.round(range.from * fps);
    const total = Math.max(1, Math.round((range.to - range.from) * fps));
    const n = Math.min(workers, total);
    browsers.push(...(await Promise.all(Array.from({ length: n - 1 }, launch))));
    const pages = await Promise.all(browsers.map((b) => open(b)));
    // the encoder gets a page of its own, so it works while the next frames are captured
    const lead = framesDir ? null : await open(browser);

    let info = { codec: "png", audio: null };
    if (framesDir) await mkdir(framesDir, { recursive: true });
    else {
      const audio = voicePath ? { url: fsUrl(voicePath), from: range.from, length: range.to - range.from } : undefined;
      info = await lead.evaluate(([w, h, fps, a]) => window.__tallaoStage.startEncoder(w, h, fps, a), [w, h, fps, audio]);
    }

    // capture: worker k takes frames k, k+n, k+2n…; frames are handed over strictly in order
    const held = new Map();
    const waiting = new Map();
    let used = 0;
    const deliver = (i, png) => (waiting.has(i) ? (waiting.get(i)(png), waiting.delete(i)) : held.set(i, png));
    const take = (i) => (held.has(i) ? Promise.resolve(held.get(i)).finally(() => held.delete(i)) : new Promise((r) => waiting.set(i, r)));
    const capture = Promise.all(
      pages.map(async (page, k) => {
        for (let i = k; i < total; i += n) {
          while (i - used > n * 4) await new Promise((r) => setTimeout(r, 5)); // keep memory flat
          deliver(i, await shot(page, (first + i) / fps));
        }
      }),
    );
    capture.catch(() => {}); // a failure surfaces through the await below

    let shown = -1;
    for (let i = 0; i < total; i++) {
      const png = await Promise.race([take(i), capture.then(() => take(i))]);
      used = i + 1;
      if (framesDir) await writeFile(join(framesDir, `frame-${String(i + 1).padStart(5, "0")}.png`), Buffer.from(png, "base64"));
      else await lead.evaluate(([b64, idx]) => window.__tallaoStage.addFrame(b64, idx), [png, i]);
      const pct = Math.floor(((i + 1) / total) * 10) * 10;
      if (!json && pct !== shown) {
        process.stderr.write(`\r${name}: ${pct}% (${i + 1}/${total} frames)`);
        shown = pct;
      }
    }
    await capture;
    if (!json) process.stderr.write("\n");

    let bytes = 0;
    const files = [];
    if (!framesDir) {
      const buffer = Buffer.from(await lead.evaluate(() => window.__tallaoStage.finish()), "base64");
      await mkdir(dirname(out), { recursive: true });
      await writeFile(out, buffer);
      bytes = buffer.length;
      files.push(out);
      if (options.captions === true && scene.captions?.length)
        files.push(...(await writeCaptions(core, scene, out.slice(0, -extname(out).length), range)));
    }
    const seconds = (Date.now() - started) / 1000;
    report(
      { ok: true, file: framesDir ?? out, files, frames: total, fps, size: `${w}x${h}`, codec: info.codec, audio: info.audio, bytes, seconds },
      `wrote ${framesDir ?? files.join(", ")} · ${total} frames at ${fps} fps · ${w}x${h} · ${info.codec}${info.audio ? ` + ${info.audio}` : ""}${bytes ? ` · ${(bytes / 1e6).toFixed(1)} MB` : ""} · ${seconds.toFixed(1)} s`,
    );
  } finally {
    await Promise.all(browsers.map((b) => b.close()));
  }
}

// the scene's own voice-over, resolved against its folder (validateScene keeps it inside)
function sceneAudio(scene) {
  if (!scene.audio) return null;
  if (/^https:/i.test(scene.audio)) fail(`the scene's audio is a URL; download it and pass --audio <file> (or --no-audio)`);
  const p = resolve(dirname(scenePath), decodeURI(scene.audio.split("?")[0]));
  try {
    return realpathSync.native(p);
  } catch {
    fail(`the scene's audio ${scene.audio} is not next to the scene (or pass --no-audio)`);
  }
}

function report(result, text) {
  console.log(json ? JSON.stringify(result) : plain(text));
}

// --param name=value, typed by the scene's own declaration; an unknown name or a value the control
// cannot take stops the run instead of quietly filming the default
function paramsOf(scene) {
  const out = {};
  for (const pair of options.param ?? []) {
    const at = pair.indexOf("=");
    const name = pair.slice(0, at);
    const text = pair.slice(at + 1);
    const p = Object.prototype.hasOwnProperty.call(scene.params ?? {}, name) ? scene.params[name] : undefined;
    if (!p) fail(`no param "${name}"; known: ${Object.keys(scene.params ?? {}).join(", ") || "none"}`);
    if (p.kind === "toggle") {
      if (text !== "true" && text !== "false") fail(`--param ${name} takes true or false`);
      out[name] = text === "true";
    } else if (p.kind === "choice") {
      if (!p.options.includes(text)) fail(`--param ${name} takes one of: ${p.options.join(", ")}`);
      out[name] = text;
    } else {
      const n = Number(text);
      if (text.trim() === "" || !Number.isFinite(n) || n < p.min || n > p.max) fail(`--param ${name} takes a number from ${p.min} to ${p.max}`);
      out[name] = n;
    }
  }
  return out;
}

function parseOptions(args) {
  const o = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith("--")) fail(`unexpected argument ${a}`);
    const key = a.slice(2);
    const next = args[i + 1];
    if (key === "param") {
      if (next === undefined || next.startsWith("--") || !next.includes("=")) fail("--param needs name=value");
      (o.param ??= []).push(next);
      i++;
    } else if (next === undefined || next.startsWith("--")) o[key] = true;
    else {
      o[key] = next;
      i++;
    }
  }
  return o;
}

// A scene is someone else's text: before it reaches the terminal, control characters (escape
// sequences that could recolour, retitle or rewrite the screen) are shown as \u codes instead.
function plain(text) {
  return String(text).replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
}

function fail(message, code = 1) {
  if (process.argv.includes("--json")) console.log(JSON.stringify({ ok: false, error: message }));
  else console.error(plain(message));
  process.exit(code);
}
