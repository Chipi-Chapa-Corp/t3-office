import * as THREE from "three";
import { HAT_HEIGHT } from "../../people/hat.ts";
import { Carver } from "../../world/carver.ts";
import { boxCorners } from "../spots.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";

const BRIM = 0.215;
const STRAW = 0xe3c580;
const CENTRE = new THREE.Matrix4();
const rest = { roll: 0, lift: 0.004, motion: AT_REST };

export const strawHat: ThingSpec = {
  name: "Straw hat",
  model: "straw_hat",
  isSolid: false,
  afloat: CALM,
  pieces: () => [{ asset: "straw_hat", matrix: CENTRE }],
  paints: [0x2b3a67, 0xb8443f, 0x3f6f5a],
  halfLength: BRIM,
  rests: { put: rest, fallen: [rest] },
  body: { type: "rigid", centre: [0, 0.03, 0], size: [BRIM * 2, 0.1, BRIM * 2], corners: [...boxCorners([0, 0, 0], [BRIM * 1.5, 0, BRIM * 1.5]), [0, 0.108, 0]], bounce: 0.25, friction: 0.5, sparks: false },
  carry: { type: "held", at: [-0.31, 0.64, 0.08], turn: [0, 0, Math.PI / 2], hands: [{ at: [0.2, 0.008, 0], palm: [0, -1, 0], fingers: [-1, 0, 0], fold: 0.1 }, null], gaze: 0, view: { at: [-0.24, -0.34, 0.6], turn: [0.45, 0, 0.1] } },
  use: { type: "wear", start: "Put on", stop: "Take off", coversHair: true, on: { at: [0, HAT_HEIGHT, -0.005], turn: [-0.08, 0, 0] } },
  sound: (sounds, _moment, loudness) => sounds.cue("ballKnock", loudness * 0.08),
};

export const carveStrawHat = () => ({
  straw_hat: () => {
    const a = new Carver(941, 0.12);
    a.lathe(
      [[BRIM, -0.006], [BRIM + 0.003, 0.002], [0.17, 0.004], [0.128, 0.012], [0.124, 0.05], [0.112, 0.09], [0.08, 0.108], [0.03, 0.104], [0, 0.1]],
      [0, 0, 0], STRAW, 24, { smooth: 55, stretch: [0.94, 1.06, 1] },
    );
    a.lathe([[0.1295, 0.014], [0.1275, 0.044], [0.12, 0.045]], [0, 0, 0], 0xffffff, 24, { smooth: 55, stretch: [0.945, 1.065, 1], paint: true });
    return a;
  },
});
