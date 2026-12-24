import type { Posture } from "../world/seatPoses.ts";
import type { Undercarriage } from "../world/vehicles/catalog.ts";
import type { Handling } from "./chassis.ts";

export interface Place {
  readonly ahead: number;
  readonly side: number;
  readonly hip: number;
  readonly door: number;
  readonly posture: Posture;
}

export interface Doors {
  readonly front: number;
  readonly rear: number;
}

export interface Helm {
  readonly ahead: number;
  readonly side: number;
  readonly up: number;
  readonly tilt: number;
  readonly radius: number;
}

export interface Dial {
  readonly ahead: number;
  readonly side: number;
  readonly up: number;
  readonly tilt: number;
  readonly radius: number;
}

export interface Voice {
  readonly idle: number;
  readonly redline: number;
  readonly gears: readonly [number, ...number[]];
  readonly cylinders: number;
  readonly horn: readonly [low: number, high: number];
}

export interface Model {
  readonly wheels: Undercarriage;
  readonly handling: Handling;
  readonly places: readonly Place[];
  readonly doors: Doors;
  readonly helm: Helm;
  readonly dials: readonly [speed: Dial, revs: Dial];
  readonly voice: Voice;
  readonly paints: readonly number[];
}

export const DIAL_FROM = -2.2;
export const DIAL_SWEEP = 4.4;
export const DIAL_TILT = 0.3 - Math.PI / 2;
export const HELM_PER_STEER = 4.2;
const SPARE_SCALE = 1.15;
const LOW_SEAT = { back: -0.3, thigh: -1.72, shin: -0.98, arm: -0.35, elbow: -0.8 } as const;

function wheeled(wheels: Undercarriage, handling: Omit<Handling, "wheelBase" | "track">): Pick<Model, "wheels" | "handling"> {
  return { wheels, handling: { ...handling, wheelBase: wheels.front.at - wheels.rear.at, track: wheels.front.track * 2 } };
}

export const MODELS = {
  spider: {
    ...wheeled(
      { style: "steel", radius: 0.31, width: 0.19, front: { at: 1.2, track: 0.66 }, rear: { at: -1.14, track: 0.67 } },
      { halfWidth: 0.8, halfLength: 1.92, round: 0.24, push: 9.5, power: 105, topSpeed: 24, brakes: 15, grip: 1.5, softness: 1 },
    ),
    places: [
      { ahead: -0.42, side: 0.34, hip: 0.37, door: 1, posture: { verb: "Drive", ...LOW_SEAT } },
      { ahead: -0.42, side: -0.34, hip: 0.37, door: -1, posture: { verb: "Get in", ...LOW_SEAT } },
    ],
    doors: { front: 0.36, rear: -0.5 },
    helm: { ahead: -0.02, side: 0.34, up: 0.75, tilt: -1.2, radius: 0.185 },
    dials: [
      { ahead: 0.3, side: 0.415, up: 0.835, tilt: DIAL_TILT, radius: 0.062 },
      { ahead: 0.3, side: 0.265, up: 0.835, tilt: DIAL_TILT, radius: 0.062 },
    ],
    voice: { idle: 850, redline: 6400, gears: [7.5, 12.5, 18, 26], cylinders: 4, horn: [392, 494] },
    paints: [0xb8322c, 0xf0e4cb, 0x2f5d74, 0x3f6b52],
  },
} as const satisfies Readonly<Record<string, Model>>;

export type ModelName = keyof typeof MODELS;

export interface MotorHome {
  readonly id: string;
  readonly model: ModelName;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly paint: number;
}

export function readDials(speed: number, gain: number, { handling, voice }: Model): readonly [speed: number, revs: number] {
  return [Math.min(1, Math.abs(speed) / (handling.topSpeed * SPARE_SCALE)), revsAt(speed, gain, voice).revs / (voice.redline * SPARE_SCALE)];
}

export function revsAt(speed: number, push: number, { idle, redline, gears }: Voice): { readonly revs: number; readonly gear: number } {
  const pace = Math.abs(speed);
  const eager = push > 1 ? 1 : 0.82;
  const gear = Math.max(0, gears.findIndex((top) => pace < top * eager));
  const chosen = pace >= gears.at(-1)! * eager ? gears.length - 1 : gear;
  const [from, to] = [chosen === 0 ? 0 : gears[chosen - 1]! * 0.5, gears[chosen]!];
  const share = Math.max(0, Math.min(1, (pace - from) / (to - from)));
  return { revs: idle + (redline - idle) * share * 0.94 + (push > 1 ? 250 : 0), gear: chosen };
}
