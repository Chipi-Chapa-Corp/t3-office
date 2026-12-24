import type * as THREE from "three";
import { turnAbout } from "../bodySway3d.ts";
import type { BearerBody } from "./bearerBody.ts";
import type { ThingMotion } from "./thing.ts";

export interface Signalled {
  readonly signal: number;
  readonly seconds: number;
}

export interface RideStep {
  readonly distance: number;
  readonly yaw: number;
  readonly slope: number;
  readonly isAloft: boolean;
  readonly signal: Signalled | null;
  readonly dt: number;
}

export interface Rider {
  readonly matrix: THREE.Matrix4;
  readonly motion: ThingMotion;
  readonly hasLanded: boolean;
  step(step: RideStep): void;
  pose(): void;
}

export function standUp({ gait: { bodyPivot, spine, neck }, legs }: BearerBody, yaw: number): void {
  bodyPivot.rotation.set(0, yaw, 0);
  bodyPivot.position.set(0, 0, 0);
  for (const part of [spine, neck]) turnAbout(part, 0, 0, 0, 0);
  for (const { ankle, hip, knee } of legs) for (const joint of [ankle, hip, knee]) joint.rotation.set(0, 0, 0);
}
