// The MCP server speaks JSON-RPC over stdio: initialize, list the tools, check a scene with a typo.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { test } from "node:test";

test("the MCP server lists its tools and checks a scene", async () => {
  const server = spawn(process.execPath, ["bin/tallao-stage-mcp.mjs"], { stdio: ["pipe", "pipe", "inherit"] });
  const answers = new Map<number, any>();
  const waiting = new Map<number, (v: any) => void>();
  createInterface({ input: server.stdout! }).on("line", (l) => {
    const m = JSON.parse(l);
    waiting.get(m.id)?.(m);
    answers.set(m.id, m);
  });
  let next = 1;
  const ask = (method: string, params?: unknown) =>
    new Promise<any>((done) => {
      const id = next++;
      waiting.set(id, done);
      server.stdin!.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  try {
    const init = await ask("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } });
    assert.equal(init.result.serverInfo.name, "tallao-stage");
    server.stdin!.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
    const list = await ask("tools/list");
    assert.deepEqual(list.result.tools.map((t: any) => t.name), ["check_scene", "format_reference", "render_frame"]);
    const scene = {
      version: 1, size: { w: 640, h: 360 }, duration: 2,
      actors: [{ id: "server", type: "box", props: {} }],
      steps: [{ at: 0, dur: 1, actor: "sever", to: { x: 10 } }],
    };
    const bad = await ask("tools/call", { name: "check_scene", arguments: { scene } });
    assert.equal(bad.result.isError, true);
    const problems = JSON.parse(bad.result.content[0].text).problems;
    assert.equal(problems[0].hint, 'did you mean "server"?');
    scene.steps[0]!.actor = "server";
    const good = await ask("tools/call", { name: "check_scene", arguments: { scene } });
    assert.equal(JSON.parse(good.result.content[0].text).ok, true);
    const ref = await ask("tools/call", { name: "format_reference", arguments: {} });
    assert.match(ref.result.content[0].text, /Format \(version 1\)/);
    const unknown = await ask("nope/nothing");
    assert.equal(unknown.error.code, -32601);
  } finally {
    server.kill();
  }
});
