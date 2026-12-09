// The actor types the player can draw. Kept apart from the Svelte registry so the CLI and the
// tests can validate scenes without compiling components.
export const ACTOR_TYPES = [
  "box", "text", "arrow", "packet", "code", "terminal", "image", "path", "table", "icon", "three", "group", "camera",
] as const;
export type ActorType = (typeof ACTOR_TYPES)[number];
