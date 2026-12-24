import type { Posture } from "../world/seatPoses.ts";
import type { Undercarriage } from "../world/vehicles/catalog.ts";
import type { Handling } from "./chassis.ts";
import type { Clockwork } from "./mainspring.ts";

export interface Place {
  readonly ahead: number;
  readonly side: number;
  readonly hip: number;
  readonly door: number | null;
  readonly posture: Posture;
}

export interface Door {
  readonly side: 1 | -1;
  readonly front: number;
  readonly rear: number;
}

export interface Gullwing {
  readonly side: number;
  readonly up: number;
}

export interface Helm {
  readonly ahead: number;
  readonly side: number;
  readonly up: number;
  readonly tilt: number;
  readonly radius: number;
  readonly grip: "rim" | "bar";
  readonly hands: number;
  readonly perSteer: number;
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
  readonly doors: readonly Door[];
  readonly helm: Helm;
  readonly dials: readonly [speed: Dial, revs: Dial];
  readonly voice: Voice;
  readonly clockwork: Clockwork | null;
  readonly gullwing: Gullwing | null;
}

export const DIAL_FROM = -2.2;
export const DIAL_SWEEP = 4.4;
export const DIAL_TILT = 0.3 - Math.PI / 2;
const ROUND = { grip: "rim", hands: 1.15, perSteer: 4.2 } as const;
const BAR = { grip: "bar", hands: Math.PI / 2, perSteer: 1 } as const;
const NARROWEST = 0.3;
const SPARE_SCALE = 1.15;
const both = (front: number, rear: number): readonly Door[] => [{ side: 1, front, rear }, { side: -1, front, rear }];
const LOW_SEAT = { feet: "free", back: -0.3, thigh: -1.72, shin: -0.98, toes: 0, arm: 0.12, elbow: -1 } as const;
const HIGH_SEAT = { feet: "free", back: -0.16, thigh: -1.58, shin: -0.72, toes: 0, arm: 0.02, elbow: -1.05 } as const;
const DRIVES: Posture = { verb: "Drive", ...HIGH_SEAT };
const RIDES: Posture = { verb: "Get in", ...HIGH_SEAT };
const ASTRIDE = { back: 0.02, thigh: -1.38, shin: -0.12, arm: 0, elbow: -0.8 } as const;
const PERCHED: Posture = { verb: "Climb on", ...HIGH_SEAT, back: -0.04, shin: -0.5, arm: 0.1 };

function wheeled(wheels: Undercarriage, handling: Omit<Handling, "wheelBase" | "track" | "leansIn">, clockwork: Clockwork | null = null): Pick<Model, "wheels" | "handling" | "clockwork" | "gullwing"> {
  return { wheels, clockwork, gullwing: null, handling: { ...handling, wheelBase: wheels.front.at - wheels.rear.at, track: Math.max(NARROWEST, wheels.front.track * 2), leansIn: wheels.front.track === 0 } };
}

export type ModelName = "spider" | "riviera" | "woody" | "pickup" | "scooter" | "racer" | "delorean";

export const MODELS: Readonly<Record<ModelName, Model>> = {
  spider: {
    ...wheeled(
      { style: "steel", radius: 0.31, width: 0.19, front: { at: 1.2, track: 0.66 }, rear: { at: -1.14, track: 0.67 } },
      { halfWidth: 0.8, halfLength: 1.92, round: 0.24, push: 9.5, power: 105, topSpeed: 24, brakes: 15, grip: 1.5, softness: 1 },
    ),
    places: [
      { ahead: -0.42, side: 0.34, hip: 0.37, door: 0, posture: { verb: "Drive", ...LOW_SEAT } },
      { ahead: -0.42, side: -0.34, hip: 0.37, door: 1, posture: { verb: "Get in", ...LOW_SEAT, thigh: -1.98, shin: -0.72 } },
    ],
    doors: both(0.36, -0.5),
    helm: { ahead: -0.16, side: 0.34, up: 0.71, tilt: -1.2, radius: 0.185, ...ROUND },
    dials: [
      { ahead: 0.3, side: 0.415, up: 0.835, tilt: DIAL_TILT, radius: 0.062 },
      { ahead: 0.3, side: 0.265, up: 0.835, tilt: DIAL_TILT, radius: 0.062 },
    ],
    voice: { idle: 850, redline: 6400, gears: [7.5, 12.5, 18, 26], cylinders: 4, horn: [392, 494] },
  },
  riviera: {
    ...wheeled(
      { style: "dish", radius: 0.265, width: 0.15, front: { at: 0.95, track: 0.565 }, rear: { at: -0.93, track: 0.575 } },
      { halfWidth: 0.7, halfLength: 1.5, round: 0.26, push: 7.4, power: 62, topSpeed: 17, brakes: 12, grip: 1.25, softness: 2.1 },
    ),
    places: [
      { ahead: 0.04, side: 0.29, hip: 0.44, door: null, posture: DRIVES },
      { ahead: 0.04, side: -0.29, hip: 0.44, door: null, posture: RIDES },
      { ahead: -0.82, side: 0.25, hip: 0.5, door: null, posture: RIDES },
      { ahead: -0.82, side: -0.25, hip: 0.5, door: null, posture: RIDES },
    ],
    doors: [],
    helm: { ahead: 0.35, side: 0.29, up: 0.76, tilt: -1.05, radius: 0.175, ...ROUND },
    dials: [
      { ahead: 0.66, side: 0.29, up: 0.86, tilt: DIAL_TILT, radius: 0.066 },
      { ahead: 0.66, side: 0.13, up: 0.85, tilt: DIAL_TILT, radius: 0.034 },
    ],
    voice: { idle: 980, redline: 5600, gears: [5.5, 10, 18.5], cylinders: 2, horn: [523, 659] },
  },
  woody: {
    ...wheeled(
      { style: "steel", radius: 0.33, width: 0.19, front: { at: 1.28, track: 0.69 }, rear: { at: -1.38, track: 0.7 } },
      { halfWidth: 0.85, halfLength: 2.1, round: 0.2, push: 8.2, power: 92, topSpeed: 21, brakes: 13.5, grip: 1.35, softness: 1.5 },
    ),
    places: [
      { ahead: 0.06, side: 0.36, hip: 0.56, door: 0, posture: DRIVES },
      { ahead: 0.06, side: -0.36, hip: 0.56, door: 1, posture: RIDES },
      { ahead: -0.88, side: 0.36, hip: 0.58, door: 2, posture: RIDES },
      { ahead: -0.88, side: -0.36, hip: 0.58, door: 3, posture: RIDES },
    ],
    doors: [...both(0.46, -0.18), ...both(-0.34, -0.98)],
    helm: { ahead: 0.38, side: 0.36, up: 0.92, tilt: -1.1, radius: 0.2, ...ROUND },
    dials: [
      { ahead: 0.78, side: 0.44, up: 1.03, tilt: DIAL_TILT, radius: 0.06 },
      { ahead: 0.78, side: 0.29, up: 1.03, tilt: DIAL_TILT, radius: 0.06 },
    ],
    voice: { idle: 720, redline: 5000, gears: [6.5, 11.5, 16.5, 23], cylinders: 6, horn: [330, 415] },
  },
  pickup: {
    ...wheeled(
      { style: "van", radius: 0.34, width: 0.19, front: { at: 1.66, track: 0.7 }, rear: { at: -1.3, track: 0.71 } },
      { halfWidth: 0.88, halfLength: 2.25, round: 0.2, push: 7.6, power: 80, topSpeed: 19, brakes: 12.5, grip: 1.25, softness: 1.7 },
    ),
    places: [
      { ahead: 0.98, side: 0.38, hip: 0.86, door: 0, posture: DRIVES },
      { ahead: 0.98, side: -0.38, hip: 0.86, door: 1, posture: RIDES },
      { ahead: -0.42, side: 0.4, hip: 1.12, door: null, posture: PERCHED },
      { ahead: -0.42, side: -0.4, hip: 1.12, door: null, posture: PERCHED },
      { ahead: -1.5, side: 0.4, hip: 1.12, door: null, posture: PERCHED },
      { ahead: -1.5, side: -0.4, hip: 1.12, door: null, posture: PERCHED },
    ],
    doors: both(1.24, 0.64),
    helm: { ahead: 1.27, side: 0.38, up: 1.16, tilt: -0.75, radius: 0.21, ...ROUND },
    dials: [
      { ahead: 1.72, side: 0.38, up: 1.29, tilt: DIAL_TILT, radius: 0.07 },
      { ahead: 1.72, side: 0.21, up: 1.28, tilt: DIAL_TILT, radius: 0.036 },
    ],
    voice: { idle: 800, redline: 4800, gears: [5.5, 10, 15, 21], cylinders: 4, horn: [294, 370] },
  },
  scooter: {
    ...wheeled(
      { style: "dish", radius: 0.22, width: 0.12, front: { at: 0.64, track: 0 }, rear: { at: -0.6, track: 0 } },
      { halfWidth: 0.34, halfLength: 0.94, round: 0.3, push: 6.8, power: 44, topSpeed: 16, brakes: 11, grip: 1.3, softness: 0.7 },
    ),
    places: [
      { ahead: -0.17, side: 0.01, hip: 0.8, door: null, posture: { ...DRIVES, verb: "Ride", ...ASTRIDE, back: 0.34 } },
      { ahead: -0.56, side: -0.01, hip: 0.84, door: null, posture: { ...RIDES, verb: "Get on", ...ASTRIDE, arm: -0.55, elbow: -0.75 } },
    ],
    doors: [],
    helm: { ahead: 0.36, side: 0, up: 1, tilt: -0.28, radius: 0.31, ...BAR },
    dials: [
      { ahead: 0.335, side: 0.04, up: 0.9, tilt: DIAL_TILT, radius: 0.045 },
      { ahead: 0.335, side: -0.06, up: 0.9, tilt: DIAL_TILT, radius: 0.028 },
    ],
    voice: { idle: 1200, redline: 6800, gears: [4.5, 8.5, 12.5, 17.5], cylinders: 1, horn: [622, 740] },
  },
  racer: {
    ...wheeled(
      { style: "dish", radius: 0.32, width: 0.17, front: { at: 0.96, track: 0.56 }, rear: { at: -0.92, track: 0.57 } },
      { halfWidth: 0.68, halfLength: 1.5, round: 0.24, push: 11, power: 88, topSpeed: 15, brakes: 13, grip: 1.15, softness: 0.4 },
      { turns: 8, metresPerTurn: 22, key: { ahead: -1.06, up: 0.76, lean: 0.42 } },
    ),
    places: [{ ahead: -0.42, side: 0.01, hip: 0.37, door: null, posture: { verb: "Drive", ...LOW_SEAT } }],
    doors: [],
    helm: { ahead: -0.16, side: 0, up: 0.71, tilt: -1.2, radius: 0.185, ...ROUND },
    dials: [
      { ahead: 0.2, side: 0.1, up: 0.84, tilt: DIAL_TILT, radius: 0.055 },
      { ahead: 0.2, side: -0.1, up: 0.84, tilt: DIAL_TILT, radius: 0.055 },
    ],
    voice: { idle: 700, redline: 5200, gears: [16], cylinders: 8, horn: [880, 1109] },
  },
  delorean: {
    ...wheeled(
      { style: "steel", radius: 0.32, width: 0.22, front: { at: 1.26, track: 0.75 }, rear: { at: -1.18, track: 0.75 } },
      { halfWidth: 0.88, halfLength: 2.08, round: 0.16, push: 11, power: 145, topSpeed: 26, brakes: 15, grip: 1.5, softness: 0.9 },
    ),
    gullwing: { side: 0.42, up: 1.46 },
    places: [
      { ahead: -0.1, side: 0.36, hip: 0.34, door: 0, posture: { verb: "Drive", ...LOW_SEAT } },
      { ahead: -0.1, side: -0.36, hip: 0.34, door: 1, posture: { verb: "Get in", ...LOW_SEAT, thigh: -1.98, shin: -0.72 } },
    ],
    doors: both(0.62, -0.42),
    helm: { ahead: 0.16, side: 0.36, up: 0.68, tilt: -1.2, radius: 0.18, ...ROUND },
    dials: [
      { ahead: 0.6, side: 0.435, up: 0.815, tilt: DIAL_TILT, radius: 0.058 },
      { ahead: 0.6, side: 0.29, up: 0.815, tilt: DIAL_TILT, radius: 0.058 },
    ],
    voice: { idle: 780, redline: 6200, gears: [8, 13.5, 19.5, 28], cylinders: 6, horn: [349, 440] },
  },
};

export interface MotorHome {
  readonly id: string;
  readonly model: ModelName;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly paint: number;
  readonly key: string | null;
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
