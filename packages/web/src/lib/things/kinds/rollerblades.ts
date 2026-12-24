import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { PAINT_CODE, type Vec } from "../../world/sculptor.ts";
import { boxBody } from "../spots.ts";
import { AT_REST, type ThingMotion, type ThingPiece, type ThingSpec } from "../thing.ts";

const UP = Math.PI / 2;
const SIDES = [-1, 1] as const;
const WHITE = 0xffffff;
const SHELL = 0x33343b;
const STEEL = 0xb9bfc6;
const CREAM = 0xf1e6d0;
const WHEEL = 0.034;
const WHEELS = [-0.1, -0.033, 0.033, 0.1] as const;
export const SOLE = 0.088;
const APART = 0.085;
const RING = 14;

const rings: readonly (readonly [height: number, back: number, front: number, half: number])[] = [
  [SOLE, -0.118, 0.142, 0.043],
  [SOLE + 0.03, -0.124, 0.15, 0.048],
  [SOLE + 0.062, -0.122, 0.128, 0.047],
  [SOLE + 0.092, -0.116, 0.068, 0.045],
  [SOLE + 0.13, -0.11, 0.03, 0.045],
  [SOLE + 0.2, -0.116, 0.018, 0.051],
  [SOLE + 0.235, -0.12, 0.018, 0.054],
];

function hoop([height, back, front, half]: (typeof rings)[number], swell = 0): Vec[] {
  const [middle, length] = [(back + front) / 2, (front - back) / 2 + swell];
  return Array.from({ length: RING + 1 }, (_, i): Vec => {
    const angle = ((i % RING) / RING) * Math.PI * 2;
    const [side, forward] = [Math.sin(angle), Math.cos(angle)];
    return [Math.sign(side) * Math.abs(side) ** 0.8 * (half + swell), -(middle + Math.sign(forward) * Math.abs(forward) ** 0.8 * length), height];
  });
}

function drawBoot(a: Carver): void {
  const paint = { color: WHITE, code: PAINT_CODE };
  const shell = { color: SHELL };
  a.sheet(rings.map((ring) => hoop(ring)), [0, 0.03, SOLE + 0.1], (row, column) => (row < 1 || (row > 3 && Math.abs(column - RING / 2) < 3) ? shell : paint), 60);
  a.plate(hoop([0, -0.112, 0.012, 0.047]).slice(0, RING).map(([side, back]) => [side, back] as const), 0.012, [0, 0, SOLE + 0.222], SHELL);
  for (const [height, forward, tilt] of [[SOLE + 0.082, 0.082, 0.5], [SOLE + 0.17, 0.022, 0.05]] as const) {
    a.at([0, -forward, height], [tilt, 0, 0], () => {
      a.box([0.098, 0.016, 0.026], [0, -0.006, 0], CREAM, 0.005);
      a.box([0.012, 0.03, 0.02], [0.05, 0.012, 0], STEEL, 0.004);
    });
  }
  for (const side of SIDES) {
    a.box([0.006, 0.236, 0.03], [side * 0.017, 0, SOLE - 0.03], STEEL, 0.002);
    a.box([0.012, 0.06, 0.016], [side * 0.014, 0.075, SOLE - 0.008], STEEL, 0.002);
    a.box([0.012, 0.06, 0.016], [side * 0.014, -0.075, SOLE - 0.008], STEEL, 0.002);
  }
  a.box([0.04, 0.25, 0.012], [0, 0, SOLE - 0.004], SHELL, 0.003);
  for (const forward of WHEELS) {
    a.cylinder(WHEEL, 0.022, [0.011, -forward, WHEEL], CREAM, 0.008, 14, { turn: [0, -UP, 0], smooth: 60 });
    a.cylinder(0.011, 0.044, [0.022, -forward, WHEEL], STEEL, 0.002, 7, { turn: [0, -UP, 0] });
  }
  a.box([0.03, 0.022, 0.03], [0, 0.146, WHEEL + 0.008], SHELL, 0.006);
}

const PAIR = SIDES.map((side) => new THREE.Matrix4().makeTranslation(side * APART, 0, 0));
const pieces = ({ feet }: ThingMotion): ThingPiece[] => (feet ?? PAIR).map((matrix) => ({ asset: "rollerblades#boot", matrix }));

export const rollerblades: ThingSpec = {
  name: "Rollerblades",
  model: "rollerblades",
  pieces,
  paints: [0xe0a63a, 0x4a6fb0, 0xc9475a, 0x2f8f8a],
  halfLength: 0.16,
  isSolid: false,
  afloat: { seconds: 0, motion: (_seconds, end) => end },
  rests: { put: { roll: 0, lift: 0, motion: AT_REST }, fallen: [{ roll: 0, lift: 0, motion: AT_REST }] },
  body: boxBody([0, 0.17, 0], [0.27, 0.33, 0.28], 0.2, 0.5),
  carry: { type: "held", at: [-0.24, 0.62, 0.22], turn: [0, 0, 0], hands: [[0, 0.32, -0.05], null], gaze: 0, view: { at: [-0.3, -0.62, 0.55], turn: [0, 0.2, 0] } },
  use: { type: "ride", start: "Put on", stop: "Take off", on: { type: "blades" }, signals: { keys: { Space: 0 }, hint: ["Space", "Jump"], sound: (sounds, _signal, loudness) => sounds.playSkateboardPop(loudness * 0.6) } },
  sound: (sounds, moment, loudness) => sounds.playSkateboardPop(loudness * (moment === "knock" ? 0.7 : 0.35)),
};

const carve = (draw: (a: Carver) => void) => () => {
  const a = new Carver(1301, 0);
  draw(a);
  return a;
};

export const carveRollerblades = () => ({
  rollerblades: carve((a) => {
    for (const side of SIDES) a.at([side * APART, 0, 0], [0, 0, 0], () => drawBoot(a));
  }),
  "rollerblades#boot": carve(drawBoot),
});
