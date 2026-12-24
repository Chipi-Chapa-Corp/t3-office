import { mix } from "../world/sculptor.ts";
import { smooth } from "../people/form.ts";
import { SOLE } from "./anatomy.ts";
import { POSES } from "./poses.ts";
import type { Pose } from "./rig.ts";

export interface Spot {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
}

export interface Track {
  readonly length: number;
  at(way: number): Spot;
}

interface Gait {
  readonly stride: number;
  readonly duty: number;
  readonly lift: number;
  readonly bob: number;
  readonly crouch: number;
  readonly starts: Readonly<Record<"leftHind" | "leftFore" | "rightHind" | "rightFore", number>>;
  readonly tail: readonly (readonly [climb: number, heading: number])[];
}

export const GAITS = {
  walk: {
    stride: 0.44, duty: 0.62, lift: 0.03, bob: 0.004, crouch: 0.012,
    starts: { leftHind: 0, leftFore: 0.25, rightHind: 0.5, rightFore: 0.75 },
    tail: [[0.45, 0], [0.85, 0.02], [1.15, 0.05], [1.2, 0.08], [0.7, 0.2]],
  },
  trot: {
    stride: 0.62, duty: 0.42, lift: 0.045, bob: 0.009, crouch: 0.02,
    starts: { leftHind: 0, rightFore: 0.03, rightHind: 0.5, leftFore: 0.53 },
    tail: [[0.1, 0], [0.2, 0.02], [0.3, 0.04], [0.35, 0.05], [0.2, 0.08]],
  },
} as const satisfies Readonly<Record<string, Gait>>;
export type Pace = keyof typeof GAITS;

const FEET = [["leftHind", 1], ["rightHind", -1], ["leftFore", 1], ["rightFore", -1]] as const;
const HALF_BODY = 0.14;
const NARROW = 0.72;
const HEEL_RISES = { fore: 0.95, hind: 1 } as const;

const turned = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function stride(track: Track, way: number, pace: Pace, effort: number): Pose {
  const { stride: length, duty, lift, bob, crouch, starts, tail }: Gait = GAITS[pace];
  const here = track.at(way);
  const [sin, cos] = [Math.sin(here.heading), Math.cos(here.heading)];
  const planted = (cycle: number, start: number, aside: number, ahead: number) => {
    const middle = Math.min(track.length, Math.max(0, (cycle + duty / 2 - start) * length));
    const { x, z, heading } = track.at(middle);
    const [dx, dz] = [x + Math.sin(heading) * ahead + Math.cos(heading) * aside - here.x, z + Math.cos(heading) * ahead - Math.sin(heading) * aside - here.z];
    return { x: dx * cos - dz * sin, z: dx * sin + dz * cos, turn: turned(here.heading, heading) };
  };
  const feet = Object.fromEntries(
    FEET.map(([foot, side]) => {
      const isFore = foot.endsWith("Fore");
      const [sole, start] = [SOLE[isFore ? "fore" : "hind"], starts[foot]];
      const phase = way / length + start;
      const cycle = Math.floor(phase);
      const share = phase - cycle;
      const [aside, ahead] = [side * sole[0] * NARROW, sole[2]];
      const from = planted(cycle, start, aside, ahead);
      if (share < duty) {
        const rolls = smooth(duty * 0.45, duty, share) * HEEL_RISES[isFore ? "fore" : "hind"] * effort;
        return [foot, [from.x, 0.002, from.z, rolls * 0.55, from.turn, 0.15, 0.25, 0, 0]];
      }
      const to = planted(cycle + 1, start, aside, ahead);
      const swing = (share - duty) / (1 - duty);
      const moved = smooth(0, 1, swing);
      const folds = Math.sin(Math.PI * Math.min(1, swing * 1.15)) * HEEL_RISES[isFore ? "fore" : "hind"] * effort;
      return [foot, [mix(from.x, to.x, moved), 0.002 + Math.sin(Math.PI * swing ** 0.8) * lift * effort, mix(from.z, to.z, moved), mix(0.52 * effort, 0, moved) + folds, mix(from.turn, to.turn, moved), 0.15, 0.25, 0, 0]];
    }),
  ) as unknown as Pick<Pose, (typeof FEET)[number][0]>;
  const beat = (way / length) * Math.PI * 2;
  const roll = Math.sin(beat - 0.6) * effort;
  const bends = turned(track.at(Math.max(0, way - HALF_BODY)).heading, track.at(Math.min(track.length, way + HALF_BODY)).heading);
  const nod = Math.cos(beat * 2 + 0.7) * effort;
  const { stand } = POSES;
  const [x, y, z] = stand.at as [number, number, number];
  return {
    ...stand,
    ...feet,
    at: [x + roll * 0.004, y - crouch * effort + nod * bob, z],
    pelvis: [0.01 * nod, -bends * 0.5 + roll * 0.05, -roll * 0.05],
    loin: [0, bends * 0.35 - roll * 0.05, roll * 0.03],
    chest: [-0.015 * nod, bends * 0.35 - roll * 0.045, roll * 0.05],
    neck: [0.05 * effort - 0.02 * nod, bends * 0.3 + roll * 0.02, -roll * 0.02],
    head: [-0.03 * effort + 0.02 * nod, bends * 0.35 + roll * 0.02, -roll * 0.012],
    ...Object.fromEntries(tail.map(([climb, heading], i) => [`tail${i + 1}`, [climb + nod * 0.02, heading + bends * 0.4 + Math.sin(beat - 0.9 - i * 0.55) * 0.07 * (i + 1) * effort]])),
  } as Pose;
}
