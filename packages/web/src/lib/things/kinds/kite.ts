import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { clasp, gripped } from "../poses.ts";
import { boxBody } from "../spots.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";
import { PAPER } from "../thingSounds.ts";

const NOSE = 0.44;
const TAIL = -0.56;
const RIBBON = 0.25;
const WING = 0.42;
const CROSS = 0.12;
const BELLY = 0.05;
const STILL = new THREE.Matrix4();
const SPINE: Vec = [0, 0.02, 0.02];
const ON_ITS_EDGE = Math.PI / 2;
const onTheReel = (side: number) => clasp([side * 0.07, 0, 0], 0.011, [0, 1, -0.3], [0, -0.1, 1]);
const rest = { roll: 0, lift: BELLY, motion: AT_REST };

export const KITE_TAIL: Vec = [0, 0, TAIL];
export const isAloft = (used: number): boolean => used > 0.04;

export const kite: ThingSpec = {
  name: "Kite",
  model: "kite",
  afloat: CALM,
  isSolid: false,
  pieces: ({ used }) => [
    { asset: "kite", matrix: isAloft(used) ? null : STILL },
    { asset: "kite#reel", matrix: isAloft(used) ? STILL : null },
  ],
  paints: [0xe2483d, 0xf2843b, 0xe8569a, 0x8c5fd0],
  halfLength: 0.4,
  rests: { put: rest, fallen: [rest] },
  body: { ...boxBody([0, 0, 0], [WING * 1.6, 0.06, 0.8], 0.1, 0.8), corners: [[0, 0, NOSE], [0, 0, TAIL - RIBBON], [WING, -BELLY, CROSS], [-WING, -BELLY, CROSS]] },
  carry: { type: "held", ...gripped([-0.36, 0.86, 0.14], [0.2, 0, ON_ITS_EDGE], SPINE), hands: [{ at: [0, 0.007, 0.02], palm: [0, -1, 0], fingers: [-1, 0, 0], fold: 0.2 }, null], gaze: 0, view: gripped([-0.42, -0.42, 0.72], [0.1, 0.2, ON_ITS_EDGE - 0.4], SPINE) },
  use: {
    type: "raise",
    start: "Fly it",
    again: null,
    stop: "Reel it in",
    seconds: 1,
    burnsOut: false,
    hold: () => ({ at: [-0.1, 1.28, 0.36], turn: [-0.5, 0, 0], hands: [onTheReel(-1), onTheReel(1)], gaze: -0.42, view: { at: [0, -0.36, 0.55], turn: [-0.3, 0, 0] } }),
  },
  sound: (sounds, _moment, loudness) => sounds.play(PAPER, loudness),
};

function drawSail(a: Carver): void {
  const [nose, tail, right, left]: Vec[] = [[0, -NOSE, 0], [0, -TAIL, 0], [WING, -CROSS, -BELLY], [-WING, -CROSS, -BELLY]] as Vec[] as [Vec, Vec, Vec, Vec];
  const heart: Vec = [0, -CROSS, 0];
  const panels: readonly (readonly [Vec, Vec, boolean])[] = [[nose!, right!, true], [right!, tail!, false], [tail!, left!, true], [left!, nose!, false]];
  for (const [from, to, isPainted] of panels) a.skin([heart, heart], [from, to], [0, 0, -1], isPainted ? 0xffffff : 0xffd23f, { paint: isPainted });
  a.tube([nose!, heart, tail!], 0.006, 0x9c6b3f, 5);
  a.tube([left!, heart, right!], 0.006, 0x9c6b3f, 5, { smooth: 50 });
  a.ball(0.016, heart, 0xfff3da, 1);
}

function drawBow(a: Carver, y: number): void {
  for (const side of [-1, 1]) a.lathe([[0, 0], [0.028, 0.05], [0.034, 0.075], [0, 0.08]], [0, y, 0], 0xffffff, 7, { turn: [0, (side * Math.PI) / 2, 0], stretch: [1, 0.35, 1], paint: true });
}

export const carveKite = () => ({
  kite: () => {
    const a = new Carver(1121, 0);
    drawSail(a);
    a.tube([[0, -TAIL, 0], [0.05, -TAIL + 0.08, -0.02], [-0.04, -TAIL + 0.17, -0.02], [0.03, -TAIL + RIBBON, -0.03]], 0.005, 0xfff3da, 4, { smooth: 60 });
    for (const y of [0.09, 0.18]) drawBow(a, -TAIL + y);
    return a;
  },
  "kite#sail": () => {
    const a = new Carver(1121, 0);
    drawSail(a);
    return a;
  },
  "kite#bow": () => {
    const a = new Carver(1122, 0);
    drawBow(a, 0);
    return a;
  },
  "kite#line": () => {
    const a = new Carver(1123, 0);
    a.tube([[0, 0, 0], [0, -1, 0]], 0.0055, 0xfffaf0, 4);
    return a;
  },
  "kite#reel": () => {
    const a = new Carver(1124, 0);
    const across: Vec = [0, Math.PI / 2, 0];
    a.cylinder(0.011, 0.19, [-0.095, 0, 0], 0x9c6b3f, 0.003, 9, { turn: across });
    a.cylinder(0.03, 0.05, [-0.025, 0, 0], 0xfffaf0, 0.004, 14, { turn: across });
    for (const x of [-0.033, 0.025]) a.cylinder(0.042, 0.008, [x, 0, 0], 0xffffff, 0.002, 16, { turn: across, paint: true });
    return a;
  },
});
