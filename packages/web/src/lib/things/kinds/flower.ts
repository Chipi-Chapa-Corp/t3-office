import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { boxCorners } from "../spots.ts";
import { clasp } from "../poses.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";

const STEM = 0.34;
const MIDDLE = [0, STEM / 2, 0] as const;
const SIZE = [0.08, STEM, 0.08] as const;
const CENTRE = new THREE.Matrix4();
const TUCKED = 0.05;

export const flower: ThingSpec = {
  name: "Flower",
  model: "flower",
  isSolid: false,
  afloat: CALM,
  pieces: ({ used }) => [{ asset: "flower", matrix: used === 0 ? CENTRE : null }, { asset: "flower#blossom", matrix: used === 0 ? null : CENTRE }],
  paints: [0xe85d75, 0xf2b8c6, 0xf4c542, 0xfaf3e6, 0x9d7fd1],
  halfLength: 0.06,
  rests: { put: { roll: 0, lift: 0, motion: AT_REST }, fallen: [-1, 1].map((side) => ({ roll: (side * Math.PI) / 2, lift: 0.055, motion: AT_REST })) },
  body: { type: "rigid", centre: MIDDLE, size: SIZE, corners: boxCorners(MIDDLE, SIZE), bounce: 0.1, friction: 0.7, sparks: false },
  carry: { type: "held", at: [-0.19, 0.98, 0.34], turn: [0.25, 0, 0.08], hands: [clasp([0, 0.1, 0], 0.006, [-0.8, 0, -0.6], [-0.6, 0, 0.8]), null], gaze: 0.1, view: { at: [-0.14, -0.34, 0.42], turn: [0.1, 0, 0.1] } },
  use: { type: "wear", start: "Put in your hair", stop: "Take the flower out", coversHair: false, on: { at: [0.106, 0.15, 0.008], turn: [0.45, 0, -1] } },
  sound: (sounds, moment, loudness) => sounds.cue("bite", moment === "take" ? loudness * 0.35 : loudness * 0.12),
};

function bloom(a: Carver, height: number): Carver {
  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * Math.PI * 2;
    a.ball(0.026, [Math.cos(angle) * 0.034, Math.sin(angle) * 0.034, height + 0.004], 0xffffff, 1, { stretch: [1.15, 0.62, 0.3], turn: [0, 0, angle], paint: true });
  }
  a.ball(0.02, [0, 0, height + 0.006], 0xe8a92e, 2, { stretch: [1, 1, 0.6] });
  return a;
}

export const carveFlower = () => ({
  flower: () => {
    const a = new Carver(971, 0.12);
    a.tube([[0, 0, 0], [0.008, 0, STEM * 0.5], [0, 0, STEM]], 0.006, 0x5f8f3c, 5);
    for (const [z, turn] of [[0.09, 0.4], [0.16, 3.4]] as const) a.leaf(0.13, 0.035, [0, 0, z], [0.7, 0, turn], 0x74a848, 0x4f7f36, 0);
    return bloom(a, STEM);
  },
  "flower#blossom": () => bloom(new Carver(972, 0.12), TUCKED),
});
