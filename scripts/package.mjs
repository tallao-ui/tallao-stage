// pnpm package: the compiled package in dist/lib (JavaScript + .d.ts, .svelte without TypeScript),
// for consumers whose build does not compile .ts inside node_modules. Sources import each other
// with .ts extensions (Node runs them as they are); here those become .js.
import { execFileSync } from "node:child_process";
import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

const out = "dist/lib";
await rm(out, { recursive: true, force: true });
execFileSync(process.execPath, ["node_modules/@sveltejs/package/svelte-package.js", "-i", "src", "-o", out], { stdio: "inherit" });

// the playground, the project site and the recorder's page are not part of the package
for (const dir of ["demo", "render", "site"]) await rm(join(out, dir), { recursive: true, force: true });

const RELATIVE_TS = /((?:from|import)\s*\(?\s*["'])(\.\.?\/[^"']+?)\.ts(["'])/g;
let files = 0;
for (const entry of await readdir(out, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !/\.(js|d\.ts|svelte)$/.test(entry.name)) continue;
  const p = join(entry.parentPath, entry.name);
  const src = await readFile(p, "utf8");
  const next = src.replace(RELATIVE_TS, "$1$2.js$3");
  if (next !== src) {
    await writeFile(p, next);
    files++;
  }
}
const left = [];
for (const entry of await readdir(out, { recursive: true, withFileTypes: true }))
  if (entry.isFile() && /\.(js|svelte)$/.test(entry.name) && /from\s*["']\.\.?\/[^"']+\.ts["']/.test(await readFile(join(entry.parentPath, entry.name), "utf8")))
    left.push(join(entry.parentPath, entry.name));
if (left.length) throw new Error(`.ts imports left in: ${left.join(", ")}`);
console.log(`dist/lib: rewrote .ts imports in ${files} files`);
