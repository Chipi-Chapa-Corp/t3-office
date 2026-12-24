import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { boxCorners } from "../spots.ts";
import { clasp } from "../poses.ts";
import { AT_REST, CALM, type ThingPiece, type ThingSpec } from "../thing.ts";

const TILT = 0.82;
const SPOUT = [0, 0.25, 0.31] as const;
const DROPS = 14;
const FALL_SECONDS = 0.42;
const GRAVITY = 12;
const PUSH = 0.7;
const FLOWS_FROM = 0.75;
const MIDDLE = [0, 0.12, 0] as const;
const SIZE = [0.23, 0.24, 0.3] as const;
const STILL = new THREE.Matrix4();
const rest = { roll: 0, lift: 0, motion: AT_REST };

function fall(i: number, beat: number, used: number): THREE.Matrix4 {
  const time = ((i + beat) / DROPS) * FALL_SECONDS;
  const spread = (((i * 7) % 5) - 2) * 0.05 * time;
  return new THREE.Matrix4()
    .makeTranslation(...SPOUT)
    .multiply(new THREE.Matrix4().makeRotationX(-TILT * used))
    .multiply(new THREE.Matrix4().makeTranslation(spread, -0.5 * GRAVITY * time * time, PUSH * time));
}

export const wateringCan: ThingSpec = {
  name: "Watering can",
  model: "watering_can",
  isSolid: false,
  afloat: CALM,
  pieces: ({ used, beat }): ThingPiece[] => [
    { asset: "watering_can", matrix: STILL },
    ...Array.from({ length: DROPS }, (_, i) => ({ asset: "water_drop", matrix: used > FLOWS_FROM ? fall(i, beat, used) : null })),
  ],
  paints: [0x4d8a5f, 0x2b6c8f, 0xd98663],
  halfLength: 0.2,
  rests: { put: rest, fallen: [rest, ...[-1, 1].map((side) => ({ roll: (side * Math.PI) / 2, lift: SIZE[0] / 2, motion: AT_REST }))] },
  body: { type: "rigid", centre: MIDDLE, size: SIZE, corners: [...boxCorners(MIDDLE, SIZE), SPOUT], bounce: 0.25, friction: 0.5, sparks: false },
  carry: { type: "held", at: [-0.36, 0.52, 0.12], turn: [0, 0, 0], hands: [clasp([0, 0.33, 0], 0.011, [-1, 0.3, 0]), null], gaze: 0, view: { at: [-0.24, -0.62, 0.5], turn: [0, 0.1, 0] } },
  use: {
    type: "pour",
    start: "Water",
    stop: "Stop",
    seconds: 0.4,
    hold: { at: [-0.16, 0.8, 0.26], turn: [TILT, 0, 0], hands: [clasp([0, 0.2, -0.155], 0.013, [-1, 0.2, -0.8]), { at: [0.119, 0.1, 0], palm: [-1, 0, 0], fingers: [0, 0, 1], fold: 0.1 }], gaze: 0.34, view: { at: [-0.1, -0.44, 0.56], turn: [TILT, 0, 0] } },
  },
  sound: (sounds, _moment, loudness) => sounds.cue("ballKnock", loudness * 0.3),
};

export const carveWateringCan = () => ({
  watering_can: () => {
    const a = new Carver(991, 0.15);
    a.lathe([[0.115, 0], [0.12, 0.01], [0.112, 0.2], [0.09, 0.225], [0.05, 0.228]], [0, 0, 0], 0xffffff, 16, { smooth: 50, paint: true });
    a.ring(0.118, 0.006, [0, 0, 0.03], 0xd9dee2, 16, 4);
    a.tube([[0, -0.1, 0.05], [0, -0.2, 0.13], [0, -0.29, 0.24]], 0.016, 0xffffff, 8, { paint: true });
    a.lathe([[0.016, 0], [0.042, 0.035], [0.042, 0.045], [0, 0.05]], [0, -0.28, 0.23], 0xd9dee2, 12, { turn: [0.75, 0, 0], smooth: 40 });
    a.tube([[0, 0.1, 0.06], [0, 0.17, 0.13], [0, 0.13, 0.26], [0, 0, 0.33], [0, -0.07, 0.23]], 0.011, 0xd9dee2, 7);
    return a;
  },
  water_drop: () => {
    const a = new Carver(992, 0.02);
    a.ball(0.011, [0, 0, 0], 0x9fdcf0, 1, { stretch: [0.7, 0.7, 1.7] });
    return a;
  },
});
