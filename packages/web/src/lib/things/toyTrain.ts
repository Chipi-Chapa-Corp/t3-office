import * as THREE from "three";
import * as heard from "./shopSounds.ts";
import type { Moment, Motion, MovingPart, Use } from "./uses.ts";

const TAU = Math.PI * 2;
const TRACK = { radius: 0.38, height: 0.65 } as const;
const STANDS_AT = -0.6;
const WHISTLES = 0.9;
const LASTS = 9;
const LAPS = [0, 3, 5] as const;
const JUMPS_AT = Math.PI;
const WILD = { round: JUMPS_AT - STANDS_AT + 2 * TAU, seconds: 3.4, faster: 1.8 } as const;
const PUT_BACK = 0.8;
const FALLS = 0.75;
const BEHIND_THE_ENGINE = 0.62;
const CARRIES_ON = 4;
const BRAKES = 0.3;

interface Pose {
  readonly x: number;
  readonly z: number;
  readonly up: number;
  readonly yaw: number;
  readonly roll: number;
}

interface Car {
  readonly asset: string;
  readonly behind: number;
  readonly lies: (Pose & { readonly after: number }) | null;
}

const CARS: readonly Car[] = [
  { asset: "window_train#engine", behind: 0, lies: { x: -0.52, z: 0.2, up: 0.038, yaw: -2.5, roll: -1.52, after: 0 } },
  { asset: "window_train#coal", behind: BEHIND_THE_ENGINE, lies: { x: -0.585, z: -0.06, up: -0.026, yaw: -0.75, roll: 0, after: BEHIND_THE_ENGINE / CARRIES_ON } },
  { asset: "window_train#logs", behind: 1.2, lies: null },
];

const ease = (share: number): number => {
  const part = Math.min(1, Math.max(0, share));
  return part * part * (3 - 2 * part);
};
const spin = new THREE.Matrix4();
const tip = new THREE.Matrix4();
const angles = new THREE.Euler();

function standing({ x, z, up, yaw, roll }: Pose): Motion {
  const { x: a, y: b, z: c } = angles.setFromRotationMatrix(spin.makeRotationY(yaw).multiply(tip.makeRotationX(roll)));
  return { shift: [x, up, z], turn: [a, b, c] };
}

const onRails = (round: number): Pose => ({ x: Math.cos(round) * TRACK.radius, z: -Math.sin(round) * TRACK.radius, up: 0, yaw: round + Math.PI / 2, roll: 0 });
const mixed = (from: Pose, to: Pose, share: number, hop: number): Pose => ({
  x: from.x + (to.x - from.x) * share,
  z: from.z + (to.z - from.z) * share,
  up: from.up + (to.up - from.up) * share + Math.sin(share * Math.PI) * hop,
  yaw: from.yaw + (to.yaw - from.yaw) * share,
  roll: from.roll + (to.roll - from.roll) * share,
});

const wildly = (seconds: number): number => WILD.round * Math.min(1, Math.max(0, seconds - WHISTLES / 2) / WILD.seconds) ** WILD.faster;
const leavesAfter = WHISTLES / 2 + WILD.seconds;

function runWild({ behind, lies }: Car, seconds: number): Pose {
  const start = STANDS_AT - behind;
  const after = Math.max(0, seconds - leavesAfter);
  if (!lies) return onRails(start + wildly(seconds) + BRAKES * ease(after / 0.5));
  const flown = after - lies.after;
  if (flown <= 0) return onRails(start + wildly(seconds) + after * CARRIES_ON);
  const share = Math.min(1, flown / FALLS);
  return mixed(onRails(JUMPS_AT + 2 * TAU), { ...lies, yaw: lies.yaw + 3 * TAU }, 1 - (1 - share) ** 2, 0.09);
}

const poseOf = (car: Car) => ({ state, seconds }: Moment): Motion => {
  const rest = STANDS_AT - car.behind;
  if (state === 3) return standing(runWild(car, seconds));
  if (state === 0) {
    const fallen = runWild(car, LASTS);
    const home = onRails(rest);
    return standing(mixed(fallen, { ...home, yaw: home.yaw + TAU * Math.round((fallen.yaw - home.yaw) / TAU) }, ease(seconds / PUT_BACK), 0.12));
  }
  return standing(onRails(rest + TAU * LAPS[state]! * ease((seconds - WHISTLES) / (LASTS - WHISTLES))));
};

const RUNS = [heard.PUT_ON_RAILS, heard.trainOf(LAPS[1] * 11, 0.22), heard.trainOf(LAPS[2] * 11, 0.135), heard.derailedAfter(leavesAfter)] as const;

export const TOY_TRAIN: Use = {
  title: "Train",
  centre: [0, 0.74, 0],
  size: [1.1, 0.3, 1],
  states: [{ action: "Send it round" }, { action: "Once more, faster" }, { action: "Full steam" }, { action: "Put it back on the rails" }],
  sound: (sounds, state, loudness) => sounds.play(RUNS[state]!, loudness),
  moves: { lasts: LASTS, parts: CARS.map((car): MovingPart => ({ asset: car.asset, at: [0, TRACK.height, 0], pose: poseOf(car) })) },
};
