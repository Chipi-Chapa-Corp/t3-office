import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { gripped } from "../poses.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";

const RADIUS = 0.14;
const EDGE: Vec = [0.03, 0.012, -RADIUS * 0.9];
const STILL = new THREE.Matrix4();
const rest = { roll: 0, lift: 0, motion: AT_REST };

export const frisbee: ThingSpec = {
  name: "Frisbee",
  model: "frisbee",
  afloat: CALM,
  isSolid: false,
  pieces: () => [{ asset: "frisbee", matrix: STILL }],
  paints: [0xf2603c, 0x2f9fc4, 0x9ccc3c, 0xf4c02f],
  halfLength: RADIUS,
  rests: { put: rest, fallen: [rest] },
  body: { type: "disc", radius: RADIUS },
  carry: { type: "held", ...gripped([-0.24, 0.98, 0.24], [0.15, 0, 0.5], EDGE), hands: [{ at: [0.03, -0.004, EDGE[2]], palm: [0, 1, 0], fingers: null, fold: 0.1 }, null], gaze: 0, view: gripped([-0.22, -0.27, 0.38], [-0.25, 0.25, 0.2], EDGE) },
  use: { type: "throw", start: "Throw", speed: 12, loft: 0.2, aims: "people", windUp: null },
  sound: (sounds, moment, loudness) => sounds.cue("ballKnock", loudness * (moment === "knock" ? 0.45 : 0.14)),
};

export const carveFrisbee = () => ({
  frisbee: () => {
    const a = new Carver(991, 0.08);
    a.lathe([[0.122, 0], [0.134, 0.002], [RADIUS, 0.012], [0.136, 0.022], [0.118, 0.029], [0.06, 0.033], [0, 0.034]], [0, 0, 0], 0xffffff, 26, { smooth: 45, paint: true });
    a.ring(0.092, 0.0035, [0, 0, 0.0305], 0xfff7e6, 26, 4);
    a.ring(0.074, 0.002, [0, 0, 0.0315], 0xfff7e6, 22, 4);
    for (let i = 0; i < 7; i += 1) a.cylinder(i === 0 ? 0.019 : 0.0095, 0.002, [i === 0 ? 0 : Math.cos(i * 1.047) * 0.044, i === 0 ? 0 : Math.sin(i * 1.047) * 0.044, 0.033], 0xfff7e6, 0, 10);
    return a;
  },
});
