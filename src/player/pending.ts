// Work an actor still has to finish before a frame is final: loading three.js, a model, a texture.
// The recorder, the Remotion wrapper and the HyperFrames adapter wait on `settled()` before they
// capture, so an async actor never shows up half-drawn in a video.
const pending = new Set<Promise<unknown>>();

/** Holds `work` until it settles; returns it unchanged. */
export function hold<T>(work: Promise<T>): Promise<T> {
  pending.add(work);
  void work.finally(() => pending.delete(work)).catch(() => {});
  return work;
}

/** Resolves when no actor has work in flight (including work started while waiting). */
export async function settled(): Promise<void> {
  while (pending.size) await Promise.allSettled([...pending]);
}
