import type { CameraPath } from "../web/format.ts";

export interface SceneView {
  readonly world: "live" | "crowd";
  readonly path: CameraPath;
}

export const VIEWS = {
  small: { world: "live", path: { x: 20.8, z: 83, zoom: 1, swing: 0 } },
  crowd: { world: "crowd", path: { x: 20.8, z: 83, zoom: 1, swing: 0 } },
  everyone: { world: "crowd", path: { x: 88, z: 83, zoom: 8.5, swing: 0 } },
  everyoneMoving: { world: "crowd", path: { x: 88, z: 83, zoom: 8.5, swing: 0.5 } },
} satisfies Record<string, SceneView>;

export type ViewName = keyof typeof VIEWS;
export const PARITY_FRAMES = [1, 120, 400];
