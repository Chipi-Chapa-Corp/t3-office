import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { boxCorners } from "../spots.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";

const LENGTH = 0.26;
const RADIUS = 0.055;
const SIZE = [LENGTH, RADIUS * 1.6, RADIUS * 2] as const;
const CRUMBS = 8;
const CRUST = 0xc98a45;
const DOUGH = 0xf6e3b8;
const rest = { roll: 0, lift: RADIUS * 0.8, motion: AT_REST };
const palm = [0, -0.03, -0.02] as const;
const leftAfter = Array.from({ length: CRUMBS + 1 }, (_, step) => (step === CRUMBS ? null : new THREE.Matrix4().makeScale(1 - (step / CRUMBS) * 0.75, 1, 1)));

export const bread: ThingSpec = {
  name: "Bread",
  model: "bread",
  isSolid: false,
  afloat: CALM,
  pieces: ({ step }) => [{ asset: "bread", matrix: leftAfter[step]! }],
  paints: [0xffffff],
  halfLength: LENGTH / 2,
  rests: { put: rest, fallen: [rest] },
  body: { type: "rigid", centre: [0, 0, 0], size: SIZE, corners: boxCorners([0, 0, 0], SIZE), bounce: 0.15, friction: 0.7, sparks: false },
  carry: { type: "held", at: [-0.2, 1.02, 0.34], turn: [0, 0.3, 0], hands: [palm, null], gaze: 0, view: { at: [-0.17, -0.22, 0.46], turn: [0, 0.3, 0] } },
  use: {
    type: "feed",
    start: "Feed the ducks",
    bites: CRUMBS,
    seconds: 0.6,
    hold: { at: [-0.12, 1.2, 0.56], turn: [0, 0.3, 0], hands: [palm, null], gaze: 0.2, view: { at: [-0.06, -0.12, 0.62], turn: [0, 0.3, 0] } },
  },
  sound: (sounds, moment, loudness) => sounds.playBite(moment === "step" ? loudness * 0.35 : loudness * 0.12),
};

export const carveBread = () => ({
  bread: () => {
    const a = new Carver(981, 0.08);
    a.ball(RADIUS, [0, 0, 0], CRUST, 2, { stretch: [LENGTH / 2 / RADIUS, 1, 0.8] });
    for (const x of [-0.07, 0, 0.07]) a.box([0.018, 0.06, 0.008], [x, 0, RADIUS * 0.78], DOUGH, 0.003, { turn: [0, 0, 0.5] });
    return a;
  },
  crumb: () => {
    const a = new Carver(982, 0.03);
    a.ball(0.024, [0, 0, 0], DOUGH, 1, { stretch: [1.2, 0.9, 0.7], rough: 0.25 });
    return a;
  },
});
