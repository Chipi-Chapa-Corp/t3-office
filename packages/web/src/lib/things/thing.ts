import type * as THREE from "three";

export interface ThingHome {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotY: number;
}

export interface ThingMotion {
  readonly travel: number;
  readonly pedalling: number;
  readonly steer: number;
  readonly stands: boolean;
}

export const AT_REST: ThingMotion = { travel: 0, pedalling: 0, steer: 0, stands: false };

export interface ThingPiece {
  readonly asset: string;
  readonly matrix: THREE.Matrix4;
}

export interface ThingRest {
  readonly roll: number;
  readonly lift: number;
  readonly motion: ThingMotion;
}

export interface Seat {
  readonly hip: readonly [number, number];
  readonly grips: readonly [number, number, number];
  readonly crank: readonly [number, number];
  readonly crankLength: number;
  readonly pedalSpread: number;
  readonly wheelBase: number;
  readonly metresPerPedalTurn: number;
}

export interface ThingUse {
  readonly type: "ride";
  readonly start: string;
  readonly stop: string;
  readonly seat: Seat;
}

export interface ThingSpec {
  readonly name: string;
  readonly model: string;
  readonly pieces: (motion: ThingMotion) => readonly ThingPiece[];
  readonly paints: readonly number[];
  readonly halfLength: number;
  readonly rests: Readonly<{ readonly put: ThingRest; readonly dropped: ThingRest }>;
  readonly beside: readonly [number, number];
  readonly use: ThingUse;
}
