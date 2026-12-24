import type { Skeleton } from "../../people/skeleton.ts";
import { mix } from "../../world/sculptor.ts";
import type { SeatPose } from "../../world/seatPoses.ts";
import { type Clay, LUMP_OF_CLAY, RINGS } from "./clay.ts";
import type { WheelWork } from "./wheelWork.ts";

const SECONDS = { centring: 5, throwing: 26, admiring: 7 } as const;
export const ONE_POT = SECONDS.centring + SECONDS.throwing + SECONDS.admiring;
const STROKES = 5;

export const AT_THE_WHEEL: SeatPose = { at: [0, 0.68, -0.6], posture: { verb: "Throw a pot", feet: "free", back: 0.1, thigh: -1.3, shin: -0.12, toes: 0, arm: -0.6, elbow: -0.8 } };

const FORMS: readonly (readonly [number, number][])[] = [
  [[0, 0.052], [0.32, 0.108], [0.62, 0.085], [0.82, 0.034], [1, 0.05]],
  [[0, 0.045], [0.3, 0.075], [0.65, 0.112], [0.88, 0.07], [1, 0.078]],
  [[0, 0.06], [0.2, 0.095], [0.45, 0.06], [0.75, 0.045], [1, 0.07]],
  [[0, 0.042], [0.4, 0.09], [0.8, 0.125], [1, 0.14]],
  [[0, 0.05], [0.5, 0.058], [0.78, 0.075], [0.9, 0.04], [1, 0.044]],
  [[0, 0.055], [0.25, 0.118], [0.5, 0.122], [0.75, 0.07], [1, 0.066]],
];

export function formOf(seed: number): Clay {
  const form = FORMS[seed % FORMS.length]!;
  const wide = 0.92 + ((seed * 7) % 5) * 0.04;
  const radii = Array.from({ length: RINGS }, (_, ring) => {
    const level = ring / (RINGS - 1);
    const next = Math.max(1, form.findIndex(([at]) => at >= level));
    const [[from, low], [to, high]] = [form[next - 1]!, form[next]!];
    const share = (level - from) / (to - from);
    return mix(low, high, share * share * (3 - 2 * share)) * wide;
  });
  return { radii, raised: 1 };
}

export interface Throwing extends WheelWork {
  readonly isWorking: boolean;
}

export function throwPot(clock: number, seed: number): Throwing {
  const nth = Math.floor(clock / ONE_POT);
  const age = clock - nth * ONE_POT;
  const goal = formOf(nth + seed);
  if (age < SECONDS.centring) return { clay: LUMP_OF_CLAY, level: 0.55 + 0.15 * Math.sin(age * 1.4), pressure: 0.7, isWorking: true };
  const share = Math.min(1, (age - SECONDS.centring) / SECONDS.throwing);
  const stroke = (share * STROKES) % 1;
  const done = Math.min(1, (Math.floor(share * STROKES) + stroke) / STROKES);
  const clay = { radii: goal.radii.map((radius, ring) => mix(LUMP_OF_CLAY.radii[ring]!, radius, done * done * (3 - 2 * done))), raised: Math.min(1, done * 1.35) };
  return { clay, level: share === 1 ? 1 : stroke, pressure: share === 1 ? 0 : 0.6, isWorking: share < 1 };
}

export function leanOverWheel({ body, spine, head, leftLeg, rightLeg, leftKnee, rightKnee }: Skeleton, isWorking: boolean, seconds: number, glance: number): void {
  const kick = isWorking ? Math.max(0, Math.sin(seconds * 2.6)) : 0;
  body.rotation.x = 0.1;
  spine.rotation.set(0.24, 0, Math.sin(seconds * 0.7) * 0.02);
  head.rotation.set(glance === 0 ? 0.42 : 0, glance + Math.sin(seconds * 0.5) * 0.05, 0);
  leftLeg.rotation.set(-1.36, 0, -0.34);
  rightLeg.rotation.set(-1.36 - kick * 0.1, 0, 0.34);
  leftKnee.rotation.set(1.2, 0, 0);
  rightKnee.rotation.set(1.2 - kick * 0.26, 0, 0);
}

export function standStraight({ body, spine, leftLeg, rightLeg, leftKnee, rightKnee, root }: Skeleton): void {
  body.position.set(0, 0, 0);
  body.rotation.x = 0;
  for (const joint of [spine, leftLeg, rightLeg, leftKnee, rightKnee]) joint.rotation.set(0, 0, 0);
  root.updateMatrixWorld(true);
}
