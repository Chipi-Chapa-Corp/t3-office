import * as THREE from "three";
import type { Posture } from "../seatPoses.ts";

const RIDES: Posture = { verb: "Get in", feet: "free", back: -0.16, thigh: -1.6, shin: -0.12, toes: 0, arm: -0.24, elbow: -0.7 };
const SIDE = 0.36;
const SHEET = { ahead: -0.52, up: 0.8, tilt: 0.36 } as const;

export interface CabPlace {
  readonly side: number;
  readonly ahead: number;
  readonly height: number;
  readonly posture: Posture;
}

export const CAB_PLACES: readonly CabPlace[] = [SIDE, -SIDE].map((side) => ({ side, ahead: -0.96, height: 0.38, posture: RIDES }));

function hang(side: number): THREE.Matrix4 {
  const [sin, cos] = [Math.sin(SHEET.tilt), Math.cos(SHEET.tilt)];
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, cos, sin), new THREE.Vector3(0, sin, -cos)).setPosition(side, SHEET.up, SHEET.ahead);
}

export const SHEET_HANGS: readonly THREE.Matrix4[] = CAB_PLACES.map(({ side }) => hang(side));
