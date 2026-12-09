#!/usr/bin/env node
// tallao-stage-mcp: an MCP server over stdio, so an agent can write a scene, check it and look at a
// frame without a shell. Optional: the CLI does the same work.
//
//   claude mcp add tallao-stage -- npx tallao-stage-mcp
//
// Tools: check_scene (problems with hints), format_reference (the format, short), render_frame (a
// PNG of one moment; needs Edge or Chrome, like the CLI). Messages are JSON-RPC 2.0, one per line.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
// the compiled core when the package is installed (Node strips no types inside node_modules); the
// sources in a checkout, so the server never runs a stale build
const installed = /[\\/]node_modules[\\/]/.test(root);
const lib = installed && existsSync(join(root, "dist/lib/core/index.js")) ? "dist/lib" : "src";
const ext = lib === "src" ? "ts" : "js";
const core = await import(pathToFileURL(join(root, lib, `core/index.${ext}`)).href);
const { ACTOR_TYPES } = await import(pathToFileURL(join(root, lib, `player/actors/names.${ext}`)).href);

const TOOLS = [
  {
    name: "check_scene",
    description:
      "Validate a tallao-stage scene (JSON). Returns ok, or the problems with their path and, when a name is one typo away, a hint. Give either `scene` (the JSON object) or `path` (a .json file).",
    inputSchema: {
      type: "object",
      properties: { scene: { type: "object", description: "the scene itself" }, path: { type: "string", description: "a scene file" } },
    },
  },
  {
    name: "format_reference",
    description: "The scene format, actors, params, expressions and embedding, in short (llms.txt). Read it before writing a scene.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "render_frame",
    description:
      "Render one moment of a scene file to PNG and return the image, to see what the scene looks like. Uses the local Edge or Chrome.",
    inputSchema: {
      type: "object",
      required: ["path", "at"],
      properties: {
        path: { type: "string", description: "a scene file" },
        at: { anyOf: [{ type: "number" }, { const: "end" }], description: "second of the scene, or \"end\"" },
        variant: { type: "string" },
        params: { type: "object", description: "the scene's controls, e.g. { \"traffic\": 800 }" },
      },
    },
  },
];

async function call(name, args = {}) {
  if (name === "format_reference") return text(await readFile(join(root, "llms.txt"), "utf8"));
  if (name === "check_scene") {
    let scene = args.scene;
    if (scene === undefined) {
      if (typeof args.path !== "string") return error("give `scene` or `path`");
      try {
        scene = JSON.parse(await readFile(resolve(args.path), "utf8"));
      } catch (e) {
        return error(`cannot read ${args.path}: ${e.message}`);
      }
    }
    const checked = core.validateScene(scene, ACTOR_TYPES);
    if (checked.ok) {
      const s = checked.scene;
      return text(JSON.stringify({ ok: true, actors: s.actors.length, steps: s.steps.length, duration: s.duration, params: Object.keys(s.params ?? {}) }));
    }
    return text(JSON.stringify({ ok: false, problems: checked.problems }), true);
  }
  if (name === "render_frame") {
    if (typeof args.path !== "string") return error("`path` is needed");
    if (args.at !== "end" && !(typeof args.at === "number" && Number.isFinite(args.at))) return error("`at` must be seconds or \"end\"");
    const dir = await mkdtemp(join(tmpdir(), "tallao-stage-mcp-"));
    try {
      const out = join(dir, "frame.png");
      const cli = [join(root, "bin/tallao-stage.mjs"), "frame", resolve(args.path), "--at", String(args.at), "--out", out, "--json"];
      if (typeof args.variant === "string") cli.push("--variant", args.variant);
      for (const [k, v] of Object.entries(args.params ?? {})) cli.push("--param", `${k}=${v}`);
      const result = await new Promise((done) =>
        execFile(process.execPath, cli, { timeout: 120_000 }, (e, stdout) => done({ e, stdout: String(stdout) })),
      );
      const line = result.stdout.trim().split("\n").pop() ?? "";
      let report;
      try {
        report = JSON.parse(line);
      } catch {
        return error(result.e?.message ?? "the renderer gave no answer");
      }
      if (!report.ok) return error(report.error ?? JSON.stringify(report.problems ?? report));
      const png = await readFile(out);
      return { content: [{ type: "image", data: png.toString("base64"), mimeType: "image/png" }, { type: "text", text: `${report.size} at ${report.at}s` }] };
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
  return error(`unknown tool "${name}"`);
}

const text = (t, isError = false) => ({ content: [{ type: "text", text: t }], ...(isError && { isError: true }) });
const error = (message) => text(message, true);

async function handle(msg) {
  const { id, method, params } = msg;
  switch (method) {
    case "initialize":
      return {
        protocolVersion: typeof params?.protocolVersion === "string" ? params.protocolVersion : "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "tallao-stage", version: pkg.version },
      };
    case "ping":
      return {};
    case "tools/list":
      return { tools: TOOLS };
    case "tools/call":
      return call(params?.name, params?.arguments);
    default:
      if (id === undefined) return undefined; // a notification (initialized, cancelled…)
      throw Object.assign(new Error(`method not found: ${method}`), { code: -32601 });
  }
}

const send = (m) => process.stdout.write(JSON.stringify(m) + "\n");
createInterface({ input: process.stdin }).on("line", async (line) => {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "parse error" } });
  }
  try {
    const result = await handle(msg);
    if (msg.id !== undefined && result !== undefined) send({ jsonrpc: "2.0", id: msg.id, result });
  } catch (e) {
    if (msg.id !== undefined) send({ jsonrpc: "2.0", id: msg.id, error: { code: e.code ?? -32603, message: e.message } });
  }
});
