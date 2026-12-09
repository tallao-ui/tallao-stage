import type { CSSProperties, ReactElement } from "react";

export interface TallaoStageProps {
  /** the scene as an object (validated on load) */
  scene?: unknown;
  /** or a URL to the scene's JSON, e.g. staticFile("scenes/rls.json") */
  src?: string;
  /** the scene's controls, e.g. { traffic: 800 } */
  params?: Record<string, unknown>;
  variant?: string;
  /** seconds into the scene shown at frame 0 */
  startFrom?: number;
  style?: CSSProperties;
}

export function TallaoStage(props: TallaoStageProps): ReactElement;

export function stageMetadata(
  scene: unknown,
  fps?: number,
  variant?: string,
): { durationInFrames: number; fps: number; width: number; height: number };
