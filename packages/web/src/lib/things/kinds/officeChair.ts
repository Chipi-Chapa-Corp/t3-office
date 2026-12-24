import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { PAINT_CODE, type Vec } from "../../world/sculptor.ts";
import { clasp } from "../poses.ts";
import { boxBody } from "../spots.ts";
import { AT_REST, type Grip, type ThingMotion, type ThingPiece, type ThingSpec } from "../thing.ts";
import { CASTORS_ROLL, CHAIR_SPINS, CLATTER } from "../thingSounds.ts";

const UP = Math.PI / 2;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const WHITE = 0xffffff;
const STEEL = 0xb9bfc6;
const FRAME = 0x33343b;
const RUBBER = 0x24252b;
const CREAM = 0xf1e6d0;
const PADDED = { code: PAINT_CODE, smooth: 80 } as const;

const CASTOR = 0.032;
const FEET = 5;
const FOOT_REACH = 0.3;
const RECLINE = 0.16;
const BACK = { from: 0.62, forward: -0.235, height: 0.5, halfWidth: 0.225, halfThick: 0.03 } as const;
export const CHAIR_SEAT = 0.488;
const ARM_REST = { side: 0.285, height: 0.69, forward: 0.02 } as const;
export const armRest = (side: -1 | 1): Grip => ({ at: [side * ARM_REST.side, ARM_REST.height, ARM_REST.forward + 0.05], palm: [0, -1, 0], fingers: [0, 0, 1], fold: 0.3 });
export function backRest(side: number): Grip {
  const up = (BACK.height / 2) * (1 + (1 - (Math.abs(side) / BACK.halfWidth) ** 4) ** 0.25) - BACK.halfThick;
  const [rises, falls] = [Math.cos(RECLINE), Math.sin(RECLINE)];
  return clasp([side, BACK.from + up * rises, BACK.forward - up * falls], BACK.halfThick, [0, rises, -falls], [0, falls, rises]);
}

type Point = readonly [forward: number, height: number, side?: number];
const p = ([forward, height, side = 0]: Point): Vec => [side, -forward, height];

const cushion = (halfWidth: number, halfDepth: number, square: number): (readonly [number, number])[] =>
  Array.from({ length: 24 }, (_, i) => {
    const [cos, sin] = [Math.cos((i / 24) * TAU), Math.sin((i / 24) * TAU)];
    return [Math.sign(cos) * Math.abs(cos) ** square * halfWidth, Math.sign(sin) * Math.abs(sin) ** square * halfDepth] as const;
  });

function drawBase(a: Carver): void {
  a.cylinder(0.042, 0.075, [0, 0, 0.075], FRAME, 0.012, 12);
  a.cylinder(0.031, 0.17, [0, 0, 0.14], FRAME, 0.006, 12);
  a.cylinder(0.018, 0.12, [0, 0, 0.3], STEEL, 0.003, 10);
  for (let i = 0; i < FEET; i += 1) {
    a.at([0, 0, 0], [0, 0, (i / FEET) * TAU], () => {
      a.tube([p([0.02, 0.118]), p([0.17, 0.106]), p([FOOT_REACH, 0.08])], 0.019, FRAME, 7, { smooth: 70 });
      a.cylinder(0.009, 0.03, p([FOOT_REACH, CASTOR * 1.6]), STEEL, 0, 6);
      for (const side of SIDES) a.cylinder(CASTOR, 0.018, p([FOOT_REACH - 0.014, CASTOR, side * 0.013]), RUBBER, 0.005, 12, { turn: [0, side * UP, 0] });
    });
  }
}

function drawSeat(a: Carver): void {
  a.box([0.2, 0.22, 0.03], p([0, 0.4]), FRAME, 0.01);
  a.plate(cushion(0.235, 0.225, 0.5), 0.022, [0, 0, 0.405], FRAME, 0.006);
  a.plate(cushion(0.25, 0.24, 0.5), 0.068, [0, 0, 0.42], WHITE, 0.026, PADDED);
  a.tube([p([-0.1, 0.405]), p([-0.27, 0.42]), p([-0.3, 0.52]), p([-0.268, 0.74])], 0.019, FRAME, 8, { smooth: 70 });
  a.at(p([BACK.forward, BACK.from]), [UP - RECLINE, 0, 0], () => {
    a.at([0, BACK.height / 2, 0], [0, 0, 0], () => {
      a.plate(cushion(BACK.halfWidth, BACK.height / 2, 0.5), BACK.halfThick * 2, [0, 0, -BACK.halfThick], WHITE, 0.024, PADDED);
      for (const side of SIDES) a.box([0.034, BACK.height * 0.8, 0.008], [side * 0.036, 0, -0.031], CREAM, 0.003);
    });
  });
  for (const side of SIDES) {
    a.tube([p([-0.04, 0.41, side * 0.16]), p([-0.04, 0.41, side * 0.27]), p([-0.03, 0.45, side * ARM_REST.side]), p([-0.02, ARM_REST.height - 0.02, side * ARM_REST.side])], 0.014, FRAME, 7, { smooth: 70 });
    a.box([0.052, 0.24, 0.028], p([ARM_REST.forward, ARM_REST.height - 0.014, side * ARM_REST.side]), RUBBER, 0.011);
  }
}

const STILL = new THREE.Matrix4();

function pieces({ steer }: ThingMotion): ThingPiece[] {
  return [
    { asset: "office_chair#seat", matrix: STILL },
    { asset: "office_chair#base", matrix: new THREE.Matrix4().makeRotationY(steer) },
  ];
}

export const officeChair: ThingSpec = {
  name: "Office chair",
  model: "office_chair",
  pieces,
  paints: [0xe0733a, 0x2f8f8a, 0xc9475a, 0x4a6fb0],
  halfLength: 0.32,
  isSolid: true,
  afloat: { seconds: 0, motion: (_seconds, end) => end },
  rests: {
    put: { roll: 0, lift: 0, motion: AT_REST },
    fallen: SIDES.map((side) => ({ roll: side * UP, lift: FOOT_REACH, motion: AT_REST })),
  },
  body: boxBody([0, 0.55, -0.04], [0.6, 1.1, 0.62], 0.25, 0.4),
  carry: { type: "beside", offset: [0, 0.78], grip: backRest(0.08) },
  use: {
    type: "ride",
    start: "Sit and roll",
    stop: "Get up",
    on: { type: "chair" },
    signals: { keys: { Space: 0 }, hint: ["Space", "Spin"], sound: (sounds, signal, loudness) => sounds.play(signal > 0 ? CHAIR_SPINS : CASTORS_ROLL, loudness) },
  },
  sound: (sounds, moment, loudness) => {
    if (moment === "knock") sounds.play(CLATTER, loudness * 0.5);
    else sounds.play(CASTORS_ROLL, loudness * 0.6);
  },
};

const carve = (draw: (a: Carver) => void) => () => {
  const a = new Carver(1301, 0);
  draw(a);
  return a;
};

export const carveOfficeChair = () => ({
  "office_chair#seat": carve(drawSeat),
  "office_chair#base": carve(drawBase),
});
