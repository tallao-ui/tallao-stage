// HyperFrames (heygen-com/hyperframes, Apache-2.0) renders an HTML page frame by frame. Third-party
// animation follows two of its hooks:
//   - window.__hf.buildReady[key]: a promise the renderer waits on before the first frame;
//   - the "hf-seek" window event, { detail: { time, waitUntil } }: draw second `time` now, and hand
//     any async work to waitUntil (synchronously, inside the listener).
// <tallao-stage hyperframes> binds itself; `bindHyperFrames(el)` does it by hand.
//
// `time` is the composition's time. When the element sits in a clip (data-start on it or on an
// ancestor), that start is taken off, so the scene's second 0 is the clip's first frame.

interface Seekable extends HTMLElement {
  ready: Promise<void>;
  seek(t: number): Promise<void>;
}
type HfSeek = CustomEvent<{ time?: unknown; waitUntil?: (p: Promise<unknown>) => void }>;

let keys = 0;

/** Starts of the clips this element sits in, added up (HyperFrames nests compositions). */
function clipStart(el: Element): number {
  let start = 0;
  for (let node: Element | null = el; node; node = node.parentElement) {
    if (node.hasAttribute("data-composition-id")) break; // the root's own start is the timeline's 0
    const s = Number(node.getAttribute("data-start"));
    if (Number.isFinite(s)) start += s;
  }
  return start;
}

/** Lets HyperFrames drive this element. Returns a function that unbinds it. */
export function bindHyperFrames(el: Seekable): () => void {
  const w = window as unknown as { __hf?: { buildReady?: Record<string, Promise<unknown>> } };
  w.__hf ??= {};
  w.__hf.buildReady ??= {};
  const key = `tallao-stage-${++keys}`;
  w.__hf.buildReady[key] = el.ready;

  const onSeek = (event: Event) => {
    const { time, waitUntil } = (event as HfSeek).detail ?? {};
    if (typeof time !== "number" || !Number.isFinite(time)) return;
    const work = el.seek(Math.max(0, time - clipStart(el)));
    if (typeof waitUntil === "function") waitUntil(work);
  };
  window.addEventListener("hf-seek", onSeek);
  return () => {
    window.removeEventListener("hf-seek", onSeek);
    delete w.__hf?.buildReady?.[key];
  };
}
