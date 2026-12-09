// tallao-stage/remotion: a scene inside a Remotion composition, frame-accurate.
//
//   import { TallaoStage, stageMetadata } from "tallao-stage/remotion";
//   <Composition id="rls" component={TallaoStage} defaultProps={{ scene }} fps={30}
//     width={1920} height={1080} durationInFrames={300}
//     calculateMetadata={({ props }) => stageMetadata(props.scene, 30)} />
//
// Remotion renders every frame from useCurrentFrame() in several tabs at once, so the element is
// never played: each frame seeks it to frame / fps and holds the render (delayRender) until that
// frame is final, fonts, images and three.js included. Remotion is not open source: using it needs
// your own Remotion license (remotion.dev/license); this file only calls its public hooks.
import { createElement, useEffect, useLayoutEffect, useRef } from "react";
import * as remotion from "remotion";
import "../dist/element/tallao-stage.js";

/** delayRender from the hook when this Remotion has it (4.0.342+), else the global one. */
function useDelay() {
  if (typeof remotion.useDelayRender === "function") return remotion.useDelayRender();
  return { delayRender: remotion.delayRender, continueRender: remotion.continueRender, cancelRender: remotion.cancelRender };
}

/**
 * A scene at the current frame. Props: `scene` (the JSON object) or `src` (a URL, e.g. from
 * staticFile()), optional `params`, `variant`, `startFrom` (seconds into the scene at frame 0) and
 * `style`.
 */
export function TallaoStage({ scene, src, params, variant, startFrom = 0, style }) {
  const frame = remotion.useCurrentFrame();
  const { fps } = remotion.useVideoConfig();
  const { delayRender, continueRender, cancelRender } = useDelay();
  const ref = useRef(null);
  const loading = useRef(null);

  // load once (and again if the scene changes); the first frame waits for it
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const handle = delayRender("tallao-stage: loading the scene");
    loading.current = handle;
    if (scene !== undefined) el.scene = scene;
    el.ready.then(
      () => continueRender(handle),
      (e) => cancelRender(e),
    );
  }, [scene, src, variant, JSON.stringify(params ?? {})]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const handle = delayRender(`tallao-stage: frame ${frame}`);
    el.seek(startFrom + frame / fps).then(
      () => continueRender(handle),
      (e) => cancelRender(e),
    );
  }, [frame, fps, startFrom, scene, src]);

  useEffect(() => () => void (loading.current = null), []);

  return createElement("tallao-stage", {
    ref,
    src: scene === undefined ? src : undefined,
    variant,
    params: params ? JSON.stringify(params) : undefined,
    controls: "false",
    transcript: "false",
    quiz: "false",
    time: String(startFrom),
    style: { display: "block", width: "100%", ...style },
  });
}

/** For calculateMetadata: the composition's length and size from the scene. */
export function stageMetadata(scene, fps = 30, variant) {
  const size = (variant && scene?.variants?.[variant]?.size) || scene?.size || { w: 1920, h: 1080 };
  return { durationInFrames: Math.max(1, Math.ceil((scene?.duration ?? 1) * fps)), fps, width: size.w, height: size.h };
}
