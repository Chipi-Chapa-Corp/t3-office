export const FRAME_SECONDS = 1 / 60;
export const ACTIVITIES = ["typing", "waiting", "failed", "resting"] as const;

export const JOINTS = [
  "root",
  "BodyPivot",
  "HeadPivot",
  "LeftLegPivot",
  "RightLegPivot",
  "LeftKneePivot",
  "RightKneePivot",
  "LeftArmPivot",
  "LeftElbowPivot",
  "LeftHandPivot",
  "LeftIndexPivot",
  "LeftFingersPivot",
  "RightArmPivot",
  "RightElbowPivot",
  "RightHandPivot",
  "RightIndexPivot",
  "RightFingersPivot",
  "EmblemPivot",
] as const;

export const OBJECT_UNIFORM = { modelMatrix: 0, modelViewMatrix: 1, normalMatrix: 2 } as const;
export const FRAME_UNIFORM = { viewMatrix: 0, projectionMatrix: 1, cameraPosition: 2, fogNear: 3, fogFar: 4, direction: 5, position: 6 } as const;

export interface CameraPath {
  readonly x: number;
  readonly z: number;
  readonly zoom: number;
  readonly swing: number;
}

export function cameraAt(index: number, { x, z, zoom, swing }: CameraPath) {
  const yaw = Math.atan2(12.2, 14.8) + Math.sin(index * 0.02) * swing;
  const level = Math.hypot(12.2, 14.8) * zoom;
  return {
    eye: [x + Math.sin(yaw) * level, 15.8 * zoom, z + Math.cos(yaw) * level] as const,
    target: [x, 0, z] as const,
    fogNear: Math.hypot(12.2, 15.8, 14.8) * zoom + 6,
    fogFar: Math.hypot(12.2, 15.8, 14.8) * zoom + 78,
  };
}
