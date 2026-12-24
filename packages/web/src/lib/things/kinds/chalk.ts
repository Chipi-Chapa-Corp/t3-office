import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { clasp, gripped } from "../poses.ts";
import { boxBody } from "../spots.ts";
import { AT_REST, CALM, type Hold, type ThingSpec } from "../thing.ts";

const TIP = 0.62;
const GAP = 0.058;
const THICK = 0.019;
const LEANS = 0.98;
const GRIP: Vec = [0, 0, -0.44];
const LOWER: Vec = [0, 0, -0.12];
const STILL = new THREE.Matrix4();
const rest = { roll: 0, lift: THICK, motion: AT_REST };

export const RAINBOW = [0xff6b5e, 0xffb13d, 0xffe45c, 0x6fd68a, 0x6bb7ff].map((tone, i) => ({ tone, aside: (i - 2) * GAP }));
export const CHALK_TIP: Vec = [0, 0, TIP];
export const CHALK_WIDTH = GAP * 0.86;

const drawing: Hold = { ...gripped([-0.15, 0.96, 0.24], [LEANS, 0, 0], GRIP), hands: [clasp(GRIP, 0.0165, [-1, 0, 0]), null], gaze: 0.3, view: gripped([-0.2, -0.3, 0.3], [0.2, 0.12, 0], GRIP) };

export const chalk: ThingSpec = {
  name: "Rainbow chalk",
  model: "chalk",
  afloat: CALM,
  isSolid: false,
  pieces: () => [{ asset: "chalk", matrix: STILL }],
  paints: [0xf2603c, 0x3aa7a0, 0x6d8fe0],
  halfLength: TIP,
  rests: { put: rest, fallen: [rest] },
  body: boxBody([0, 0, 0.05], [GAP * 5, THICK * 2, 1.14], 0.15, 0.6),
  carry: { type: "held", ...gripped([-0.27, 0.92, 0.12], [-1.05, 0, 0], LOWER), hands: [clasp(LOWER, 0.012, [-1, 0, 0], [0, -1, 0]), null], gaze: 0, view: gripped([-0.25, -0.4, 0.42], [-0.9, 0.1, 0], LOWER) },
  use: { type: "raise", start: "Draw a rainbow", again: null, stop: "Stop drawing", seconds: 0.3, burnsOut: false, hold: () => drawing },
  sound: (sounds, _moment, loudness) => sounds.playBallKnock(loudness * 0.12),
};

export const carveChalk = () => ({
  chalk: () => {
    const a = new Carver(1051, 0.1);
    a.at([0, 0, 0], [Math.PI / 2, 0, 0], () => {
      a.tube([[0, 0, -0.52], [0, 0, TIP - 0.1]], 0.012, 0xc99a63, 8);
      a.tube([[0, 0, -0.52], [0, 0, -0.34]], 0.0165, 0xffffff, 8, { paint: true });
      a.box([GAP * 5, 0.036, 0.05], [0, 0, TIP - 0.115], 0xffffff, 0.008, { paint: true });
      for (const { tone, aside } of RAINBOW) a.lathe([[0.0165, -0.1], [THICK, -0.095], [THICK, -0.008], [0.014, 0], [0, 0]], [aside, 0, TIP], tone, 9, { smooth: 40 });
    });
    return a;
  },
});
