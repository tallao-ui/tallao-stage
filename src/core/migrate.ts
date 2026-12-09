// Format versions. A scene says which version it was written for; `version` only goes up together
// with a function that turns a scene of the previous version into the new one, so every scene ever
// written keeps playing. validateScene runs these before it checks anything.
//
// Version 1 is the first, so there is nothing to migrate yet. When version 2 comes:
//   export const CURRENT_VERSION = 2;
//   MIGRATIONS[1] = (s) => ({ ...s, version: 2, /* the change */ });
export const CURRENT_VERSION = 1;

export type Migration = (scene: Record<string, unknown>) => Record<string, unknown>;

/** MIGRATIONS[n] turns a version-n scene into version n + 1. */
export const MIGRATIONS: Record<number, Migration> = {};

/**
 * The scene as the current version, or an error that says why not. Scenes newer than this package
 * are refused with advice to update it, never guessed at.
 */
export function migrateScene(
  input: Record<string, unknown>,
  migrations: Record<number, Migration> = MIGRATIONS,
  current = CURRENT_VERSION,
): { ok: true; scene: Record<string, unknown>; from: number } | { ok: false; message: string } {
  const from = input.version;
  if (!Number.isInteger(from) || (from as number) < 1) return { ok: false, message: `must be a whole number from 1 (this package reads up to ${current})` };
  if ((from as number) > current) return { ok: false, message: `${from} is newer than this tallao-stage reads (${current}); update the package` };
  let scene = input;
  for (let v = from as number; v < current; v++) {
    const step = Object.prototype.hasOwnProperty.call(migrations, v) ? migrations[v] : undefined;
    if (!step) return { ok: false, message: `no migration from version ${v} to ${v + 1}` };
    scene = step(scene);
    if (scene.version !== v + 1) return { ok: false, message: `the migration from version ${v} did not produce version ${v + 1}` };
  }
  return { ok: true, scene, from: from as number };
}
