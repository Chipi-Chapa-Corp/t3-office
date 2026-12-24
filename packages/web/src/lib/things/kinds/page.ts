import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { gripped } from "../poses.ts";
import { boxBody } from "../spots.ts";
import { AT_REST, CALM, type Grip, type ThingSpec } from "../thing.ts";
import { PAPER } from "../thingSounds.ts";

const WIDTH = 0.21;
const HEIGHT = 0.297;
const THICK = 0.003;
const LINES = 6;
const STILL = new THREE.Matrix4();
const rest = { roll: 0, lift: THICK / 2, motion: AT_REST };
const edge: Grip = { at: [0, -THICK / 2, 0.05 - HEIGHT / 2], palm: [0, 1, 0], fingers: null, fold: 0.1 };

export const page: ThingSpec = {
  name: "Printed page",
  model: "page",
  afloat: CALM,
  isSolid: false,
  isPaper: true,
  pieces: () => [{ asset: "page", matrix: STILL }],
  paints: [0x3f7f74, 0xc9553f, 0x33507f, 0xb07a4a],
  halfLength: HEIGHT / 2,
  rests: { put: rest, fallen: [rest] },
  body: boxBody([0, 0, 0], [WIDTH, THICK, HEIGHT], 0.05, 0.8),
  carry: { type: "held", ...gripped([-0.24, 0.98, 0.24], [0.15, 0, 0.3], edge.at), hands: [edge, null], gaze: 0.2, view: { at: [-0.16, -0.24, 0.46], turn: [-0.8, 0.12, 0] } },
  use: { type: "throw", start: "Throw", speed: 3.2, loft: 0.6, aims: null, windUp: null },
  sound: (sounds, _moment, loudness) => sounds.play(PAPER, loudness),
};

export const carvePage = () => ({
  page: () => {
    const a = new Carver(1451, 0);
    a.box([WIDTH, HEIGHT, THICK], [0, 0, 0], 0xffffff);
    a.box([WIDTH * 0.5, 0.014, THICK], [WIDTH * 0.13, -HEIGHT * 0.38, THICK * 0.7], 0xffffff, 0, { paint: true });
    for (let i = 0; i < LINES; i += 1) a.box([WIDTH * (i === 3 ? 0.45 : 0.76), 0.005, THICK], [i === 3 ? WIDTH * 0.155 : 0, -HEIGHT * 0.28 + i * 0.035, THICK * 0.7], 0x6f675c);
    return a;
  },
});
